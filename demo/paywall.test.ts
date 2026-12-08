// Mandate, payment and receipts, end to end over HTTP, against an in-memory registry and facilitator.
import { createHash } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ed25519Signer, liveryFetch, type AgentSigner } from "@manuelofthenorth/livery-client";
import { createAnchorer, createPaywall, createReceiptStore, verifyProof, type Mandate, type ReceiptStore } from "@manuelofthenorth/livery-gate";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import express from "express";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUDIENCE, createDatadesk } from "./datadesk.ts";
import { fakeFacilitator, fakePayer } from "./test/fake-payments.ts";
import { fakeRegistry, type FakeAgent } from "./test/fake-registry.ts";

const MANDATE: Mandate = { maxPerCall: "0.50", maxPerDay: "5.00", allow: [AUDIENCE], expires: "2027-12-31", paused: false };
const newSigner = () => ed25519Signer(nacl.sign.keyPair().secretKey, "solana:test");

describe("paid routes", () => {
  let chain: ReturnType<typeof fakeRegistry>;
  let money: ReturnType<typeof fakeFacilitator>;
  let receipts: ReceiptStore;
  let scout: AgentSigner;
  let agent: FakeAgent;
  let server: Server;
  let base: string;
  let now: number;
  let anchored: { root: string; count: number }[];

  beforeEach(async () => {
    chain = fakeRegistry();
    money = fakeFacilitator();
    receipts = createReceiptStore();
    scout = newSigner();
    chain.bind(scout.key, "alice");
    agent = chain.addAgent({
      tokenId: 1,
      badge: "badge-scout",
      owner: "alice",
      key: scout.key,
      active: true,
      cardMatches: true,
      wallet: "scout-wallet",
      mandate: { ...MANDATE },
    });
    now = 1_800_000_000;
    anchored = [];
    const anchorer = createAnchorer({
      receipts,
      now: () => now,
      submit: async (root, count) => (anchored.push({ root, count }), `anchor-${anchored.length}`),
    });
    server = createDatadesk({
      registry: chain.registry,
      facilitator: money.client,
      payTo: "datadesk-account",
      receipts,
      anchorer,
      now: () => now,
    }).listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(() => void server.close());

  const buy = (path = "/v1/market-brief", wallet = "scout-wallet") =>
    liveryFetch({ badge: agent.badge, signer: scout, audience: AUDIENCE, now: () => now, pay: fakePayer(wallet) })(base + path);
  const outcome = async (response: Response) => [response.status, ((await response.json()) as { error?: string }).error];
  const verdicts = () => receipts.pending().map((r) => r.verdict);

  it("asks for payment and a handshake in the same 402", async () => {
    const response = await fetch(`${base}/v1/market-brief`);
    expect(response.status).toBe(402);
    const required = decodePaymentRequiredHeader(response.headers.get("payment-required")!);
    expect(required.accepts[0]).toMatchObject({ asset: "CCD", amount: "100000", payTo: "datadesk-account", extra: { feePayer: "sponsor-account" } });
    expect(await response.json()).toMatchObject({ livery: { audience: AUDIENCE, path: "/v1/market-brief" } });
    expect(receipts.pending()).toEqual([]);
  });

  it("settles a call inside the mandate and writes a receipt for it", async () => {
    const response = await buy();
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(money.state.settled).toEqual(["100000"]);
    expect(receipts.pending()).toMatchObject([
      {
        badge: "badge-scout",
        owner: "alice",
        route: "GET /v1/market-brief",
        amount: "100000",
        verdict: "ALLOW",
        tx: "tx-1",
        responseHash: createHash("sha256").update(body).digest("hex"),
      },
    ]);
  });

  it("refuses the 2 CCD report against the 0.50 per-call cap without touching the payment", async () => {
    expect(await outcome(await buy("/v1/full-report"))).toEqual([403, "MANDATE_EXCEEDED"]);
    expect(money.state).toMatchObject({ verified: 0, settled: [] });
    expect(verdicts()).toEqual(["MANDATE_EXCEEDED"]);
  });

  it("stops at the daily cap and starts again the next day", async () => {
    agent.mandate!.maxPerDay = "0.25";
    expect((await buy()).status).toBe(200);
    expect((await buy()).status).toBe(200);
    expect(await outcome(await buy())).toEqual([403, "MANDATE_EXCEEDED"]);
    now += 86_400;
    expect((await buy()).status).toBe(200);
  });

  it("cannot pass the daily cap with concurrent calls", async () => {
    agent.mandate!.maxPerDay = "0.30";
    const statuses = (await Promise.all(Array.from({ length: 8 }, () => buy()))).map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(3);
    expect(money.state.settled).toHaveLength(3);
  });

  it.each<[string, Partial<Mandate> | null, string]>([
    ["a paused agent", { paused: true }, "PAUSED"],
    ["an expired mandate", { expires: "2026-01-01" }, "MANDATE_EXCEEDED"],
    ["a seller that is not allowed", { allow: ["api.other.dev"] }, "MANDATE_EXCEEDED"],
    ["an agent with no mandate", null, "MANDATE_EXCEEDED"],
  ])("refuses %s", async (_name, change, code) => {
    agent.mandate = change && { ...MANDATE, ...change };
    expect(await outcome(await buy())).toEqual([403, code]);
    expect(money.state.settled).toEqual([]);
  });

  it("refuses payment from any wallet but the registered one", async () => {
    expect(await outcome(await buy("/v1/market-brief", "someone-else"))).toEqual([403, "PAYER_MISMATCH"]);
    agent.wallet = null;
    expect(await outcome(await buy())).toEqual([403, "PAYER_MISMATCH"]);
    expect(money.state.verified).toBe(0);
  });

  it("asks for payment when a handshake arrives without one", async () => {
    const unpaying = liveryFetch({ badge: agent.badge, signer: scout, audience: AUDIENCE, now: () => now });
    expect(await outcome(await unpaying(`${base}/v1/market-brief`))).toEqual([402, "PAYMENT_REQUIRED"]);
  });

  it("gives the daily allowance back when nothing was settled", async () => {
    agent.mandate!.maxPerDay = "0.10";
    money.state.failSettlement = { transaction: "" };
    expect((await buy()).status).toBe(402);
    money.state.failSettlement = null;
    expect((await buy()).status).toBe(200);
    expect(verdicts()).toEqual(["PAYMENT_FAILED", "ALLOW"]);
  });

  it("keeps the amount counted when a failed settlement may have moved money", async () => {
    agent.mandate!.maxPerDay = "0.10";
    money.state.failSettlement = { transaction: "tx-unknown" };
    expect((await buy()).status).toBe(402);
    money.state.failSettlement = null;
    expect(await outcome(await buy())).toEqual([403, "MANDATE_EXCEEDED"]);
  });

  it("records refused handshakes too", async () => {
    const impostor = newSigner();
    chain.bind(impostor.key, "mallory-account");
    const mallory = liveryFetch({ badge: agent.badge, signer: impostor, audience: AUDIENCE, now: () => now });
    expect(await outcome(await mallory(`${base}/v1/market-brief`))).toEqual([403, "BADGE_MISMATCH"]);
    expect(receipts.pending()).toMatchObject([{ verdict: "BADGE_MISMATCH", owner: null, tx: "" }]);
  });

  it("anchors new receipts once and proves each of them against the root", async () => {
    await buy();
    await buy("/v1/full-report");
    await buy();
    const anchor = () => fetch(`${base}/admin/anchor`, { method: "POST" }).then((r) => r.json());
    expect(await anchor()).toMatchObject({ batch: { id: 1, count: 3, tx: "anchor-1" } });
    expect(await anchor()).toEqual({ batch: null });
    expect(anchored).toHaveLength(1);
    for (const id of [1, 2, 3]) {
      const proof = receipts.proof(id)!;
      expect(verifyProof(proof.leaf, proof.proof, anchored[0]!.root)).toBe(true);
    }
  });

  it("answers operator routes only to direct local callers", async () => {
    const proxied = await fetch(`${base}/admin/receipts`, { headers: { "x-forwarded-for": "203.0.113.9" } });
    expect(proxied.status).toBe(403);
    expect((await fetch(`${base}/admin/receipts`)).status).toBe(200);
  });

  it("never lets an OPTIONS request through to a paid handler, signed or not", async () => {
    const gate = createPaywall({ audience: AUDIENCE, payTo: "datadesk-account", facilitator: money.client, registry: chain.registry, receipts, now: () => now });
    const app = express();
    let served = 0;
    app.all("/any", gate.paid({ price: "0.10" }), (_req, res) => void res.json({ served: ++served }));
    const open = app.listen(0, "127.0.0.1");
    await new Promise((done) => open.once("listening", done));
    const url = `http://127.0.0.1:${(open.address() as AddressInfo).port}/any`;
    const signed = { badge: agent.badge, signer: scout, audience: AUDIENCE, now: () => now, pay: fakePayer("scout-wallet") };
    expect((await fetch(url, { method: "OPTIONS" })).status).toBe(405);
    expect((await fetch(url, { method: "OPTIONS", headers: { "x-agent-nonce": "a", "x-agent-signature": "b" } })).status).toBe(405);
    expect((await liveryFetch(signed)(url, { method: "OPTIONS" })).status).toBe(405);
    expect((await liveryFetch(signed)(url, { method: "POST" })).status).toBe(200);
    open.close();
    expect(served).toBe(1);
    expect(money.state.settled).toEqual(["100000"]);
  });

  it("settles nothing when the seller's handler fails", async () => {
    const gate = createPaywall({ audience: AUDIENCE, payTo: "datadesk-account", facilitator: money.client, registry: chain.registry, receipts, now: () => now });
    const app = express();
    app.get("/broken", gate.paid({ price: "0.10" }), (_req, res) => void res.status(500).json({ error: "BOOM" }));
    const broken = app.listen(0, "127.0.0.1");
    await new Promise((done) => broken.once("listening", done));
    const call = liveryFetch({ badge: agent.badge, signer: scout, audience: AUDIENCE, now: () => now, pay: fakePayer("scout-wallet") });
    const response = await call(`http://127.0.0.1:${(broken.address() as AddressInfo).port}/broken`);
    broken.close();
    expect(response.status).toBe(500);
    expect(money.state.settled).toEqual([]);
    expect(gate.spending.spentOn(agent.badge, now)).toBe(0n);
    expect(verdicts()).toEqual(["PAYMENT_FAILED"]);
  });
});
