// Handshake integration test: a real datadesk server and real client, against an in-memory registry.
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { ed25519Signer, HandshakeRefused, liveryFetch, type AgentSigner } from "@manuelofthenorth/livery-client";
import { HEADERS, verifySignature, type Impersonation } from "@manuelofthenorth/livery-gate";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUDIENCE, createDatadesk } from "./datadesk.ts";
import { fakeFacilitator, fakePayer } from "./test/fake-payments.ts";
import { fakeRegistry, type FakeAgent } from "./test/fake-registry.ts";

const newSigner = () => ed25519Signer(nacl.sign.keyPair().secretKey, "solana:test");

describe("handshake", () => {
  let chain: ReturnType<typeof fakeRegistry>;
  let scout: AgentSigner;
  let mallory: AgentSigner;
  let scoutAgent: FakeAgent;
  let server: Server;
  let url: string;
  let now: number;
  let verdicts: string[];
  let evidence: Impersonation[];

  beforeEach(async () => {
    chain = fakeRegistry();
    scout = newSigner();
    mallory = newSigner();
    chain.bind(scout.key, "alice");
    chain.bind(mallory.key, "mallory-account");
    scoutAgent = chain.addAgent({
      tokenId: 1,
      badge: "badge-scout",
      owner: "alice",
      key: scout.key,
      active: true,
      cardMatches: true,
      wallet: "scout-wallet",
      mandate: { maxPerCall: "0.50", maxPerDay: "5.00", allow: [AUDIENCE], expires: "2027-12-31", paused: false },
    });
    now = 1_800_000_000;
    verdicts = [];
    evidence = [];
    server = createDatadesk({
      registry: chain.registry,
      now: () => now,
      payTo: "datadesk-account",
      facilitator: fakeFacilitator().client,
      onReceipt: (r) => verdicts.push(r.verdict),
      onImpersonation: (e) => evidence.push(e),
    }).listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/market-brief`;
  });

  afterEach(() => void server.close());

  const as = (signer: AgentSigner, badge = scoutAgent.badge, fetchImpl?: typeof fetch) =>
    liveryFetch({ badge, signer, audience: AUDIENCE, now: () => now, fetch: fetchImpl, pay: fakePayer("scout-wallet") });
  const outcome = async (response: Response) => [response.status, ((await response.json()) as { error?: string }).error];

  it("challenges an unsigned request", async () => {
    const response = await fetch(url);
    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ livery: { audience: AUDIENCE, method: "GET", path: "/v1/market-brief", expiry: now + 60 } });
  });

  it("serves scout", async () => {
    const response = await as(scout)(url);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ servedTo: "badge-scout" });
    expect(verdicts).toEqual(["ALLOW"]);
  });

  it("rejects mallory replaying scout's badge with a bound key of its own", async () => {
    expect(await outcome(await as(mallory)(url))).toEqual([403, "BADGE_MISMATCH"]);
    expect(verdicts).toEqual(["BADGE_MISMATCH"]);
  });

  it("rejects an impostor whose key is bound to nothing", async () => {
    expect(await outcome(await as(newSigner())(url))).toEqual([403, "NOT_BOUND"]);
  });

  it("rejects a caller that presents scout's key but cannot sign with it", async () => {
    const forger: AgentSigner = { key: scout.key, sign: mallory.sign };
    expect(await outcome(await as(forger)(url))).toEqual([403, "BAD_SIGNATURE"]);
  });

  it("rejects a replayed signature", async () => {
    let signed: RequestInit | undefined;
    const recording: typeof fetch = (input, init) => {
      if (new Headers(init?.headers).has(HEADERS.signature)) signed = { headers: new Headers(init?.headers) };
      return fetch(input, init);
    };
    expect((await as(scout, scoutAgent.badge, recording)(url)).status).toBe(200);
    expect(await outcome(await fetch(url, signed))).toEqual([403, "NONCE_REUSED"]);
  });

  it("rejects a signature that arrives after the challenge expired", async () => {
    const slow: AgentSigner = { key: scout.key, sign: async (m) => ((now += 61), scout.sign(m)) };
    expect(await outcome(await as(slow)(url))).toEqual([403, "NONCE_REUSED"]);
  });

  it("answers REVOKED after revocation, although the key lookup no longer finds the agent", async () => {
    chain.revoke(scoutAgent);
    expect(await outcome(await as(scout)(url))).toEqual([403, "REVOKED"]);
  });

  it("rejects a tampered or unverifiable Agent Card", async () => {
    for (const match of [false, null]) {
      scoutAgent.cardMatches = match;
      expect(await outcome(await as(scout)(url))).toEqual([403, "CARD_TAMPERED"]);
    }
  });

  it("rejects a badge that is not an agent", async () => {
    expect(await outcome(await as(scout, "nonsense")(url))).toEqual([403, "BADGE_MISMATCH"]);
  });

  it("fails closed when the registry is unreachable", async () => {
    chain.registry.call = async () => {
      throw new Error("offline");
    };
    expect(await outcome(await as(scout)(url))).toEqual([503, "REGISTRY_UNAVAILABLE"]);
  });

  it("keeps what the impostor signed, which names the badge it claimed", async () => {
    await as(mallory)(url);
    expect(evidence).toHaveLength(1);
    const [proof] = evidence as [Impersonation];
    expect(proof).toMatchObject({ agent: scoutAgent.tokenId, offender: "mallory-account", key: mallory.key });
    expect(new TextDecoder().decode(proof.message)).toMatch(/^livery-handshake\/v2\|badge-scout\|/);
    expect(await verifySignature(proof.key, proof.message, proof.signature)).toBe(true);
  });

  it("accuses nobody when the badge is nonsense or the buyer is genuine", async () => {
    await as(scout, "nonsense")(url);
    await as(scout)(url);
    expect(evidence).toEqual([]);
  });

  it("will not sign a challenge meant for another seller", async () => {
    const wrong = liveryFetch({ badge: scoutAgent.badge, signer: scout, audience: "api.other.dev", now: () => now });
    await expect(wrong(url)).rejects.toThrow(HandshakeRefused);
  });
});
