// The leash end to end: a two-signature wallet, the real guard and the real gate. Only the chain is faked.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { AccountAddress, CcdAmount, SequenceNumber, Transaction, TransactionExpiry, type AccountInfo } from "@concordium/web-sdk";
import { ed25519Signer, httpGuard, leashedPayer, liveryFetch, PaymentRefused } from "@manuelofthenorth/livery-client";
import type { Mandate } from "@manuelofthenorth/livery-gate";
import { fromWire, LEASH_KEYS, signatureFor, toWire } from "@manuelofthenorth/livery-gate/wire";
import { createGuard, guardApp, type Guard } from "@manuelofthenorth/livery-guard";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUDIENCE, createDatadesk } from "./datadesk.ts";
import { fakeFacilitator } from "./test/fake-payments.ts";
import { fakeRegistry, type FakeAgent } from "./test/fake-registry.ts";

const WALLET = "3QZJ9TAV53p5ZG9jVYnxwoXCBQC6ArEff2zvTSQDXUbRtxadK9";
const SELLER = "4TfdTgBCV7C2EqnNLjdSrymYqGGJiFULupRNxbrLncE64T65Bx";
const SPONSOR = "37KkaqvppzH3ZwJ39sh19zAfPFGUGUSqEPYm2XeTfaEMuP23zH";
const STRANGER = "2xHBMRDBaB4smU2iRZGc5suztTYo2Go4n25q2VwMtJRPjb7mK3";
const MANDATE: Mandate = { maxPerCall: "0.50", maxPerDay: "0.30", allow: [AUDIENCE], payTo: [SELLER], expires: "2027-12-31", paused: false };

const key = () => {
  const pair = nacl.sign.keyPair();
  return { signKey: Buffer.from(pair.secretKey.slice(0, 32)).toString("hex"), verifyKey: Buffer.from(pair.publicKey).toString("hex") };
};

const listen = async (app: { listen: (port: number, host: string) => Server }) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};

describe("leashed wallet", () => {
  const agent = key();
  const guardKey = key();
  const owner = key();
  const keys = Object.fromEntries([agent, guardKey, owner].map((k, i) => [i, { schemeId: "Ed25519", verifyKey: k.verifyKey }]));
  const account = {
    accountAddress: AccountAddress.fromBase58(WALLET),
    accountThreshold: 1,
    accountCredentials: { 0: { value: { contents: { credentialPublicKeys: { keys, threshold: 2 } } } } },
  } as unknown as AccountInfo;

  let chain: ReturnType<typeof fakeRegistry>;
  let scoutAgent: FakeAgent;
  let guard: Guard;
  let facilitator: ReturnType<typeof fakeFacilitator>;
  let servers: Server[];
  let guardUrl: string;
  let datadesk: string;
  let now: number;
  let nonce: bigint;
  const signer = ed25519Signer(nacl.sign.keyPair().secretKey, "solana:test");

  beforeEach(async () => {
    now = Math.floor(Date.now() / 1000);
    nonce = 5n;
    chain = fakeRegistry();
    chain.bind(signer.key, "alice");
    scoutAgent = chain.addAgent({ tokenId: 1, badge: "badge-scout", owner: "alice", key: signer.key, active: true, cardMatches: true, wallet: WALLET, mandate: { ...MANDATE } });
    guard = createGuard({
      registry: chain.registry,
      wallets: { [WALLET]: { tokenId: 1, guardKey: guardKey.signKey } },
      accountInfo: async () => account,
      nextNonce: async () => nonce,
      now: () => now,
    });
    facilitator = fakeFacilitator(SPONSOR);
    const g = await listen(guardApp(guard));
    const d = await listen(createDatadesk({ registry: chain.registry, now: () => now, payTo: SELLER, facilitator: facilitator.client }));
    servers = [g.server, d.server];
    guardUrl = g.url;
    datadesk = d.url;
  });

  afterEach(() => servers.forEach((s) => s.close()));

  const buy = () =>
    liveryFetch({
      badge: scoutAgent.badge,
      signer,
      audience: AUDIENCE,
      now: () => now,
      pay: leashedPayer({ wallet: { account: WALLET, agentKey: agent.signKey }, guard: httpGuard(guardUrl), nextNonce: async () => SequenceNumber.create(nonce), now: () => now }),
    })(`${datadesk}/v1/market-brief`);

  /** What a thief holding the agent's key can build. */
  async function attempt(change: { amount?: bigint; payTo?: string; lifetime?: number; signKey?: string; sponsored?: boolean } = {}) {
    const builder = Transaction.transfer({ amount: CcdAmount.fromMicroCcd(change.amount ?? 100_000n), toAddress: AccountAddress.fromBase58(change.payTo ?? SELLER) })
      .addMetadata({ sender: AccountAddress.fromBase58(WALLET), nonce: SequenceNumber.create(nonce), expiry: TransactionExpiry.fromEpochSeconds(now + (change.lifetime ?? 60)) })
      .addMultiSig(2);
    const unsigned = change.sponsored === false ? builder.build() : builder.addSponsor(AccountAddress.fromBase58(SPONSOR)).build();
    const transaction = toWire(unsigned);
    const signature =
      change.sponsored === false ? "00".repeat(64) : await signatureFor(transaction, LEASH_KEYS.agent, change.signKey ?? agent.signKey);
    return { transaction, signature };
  }
  const refusal = async (change?: Parameters<typeof attempt>[0]) => {
    const answer = await guard.cosign(await attempt(change));
    return answer.ok ? "CO-SIGNED" : answer.code;
  };

  it("pays with two signatures that the account's threshold accepts", async () => {
    expect((await buy()).status).toBe(200);
    const paid = fromWire(facilitator.state.payloads[0]!.signedTransaction);
    const signatures = (paid as { signatures: { sender: Record<number, Record<number, string>> } }).signatures.sender;
    expect(Object.keys(signatures[0]!)).toEqual([String(LEASH_KEYS.agent), String(LEASH_KEYS.guard)]);
    expect(await Transaction.verifySignature(paid, signatures, account)).toBe(true);
    const alone = { 0: { [LEASH_KEYS.agent]: signatures[0]![LEASH_KEYS.agent]! } };
    expect(await Transaction.verifySignature(paid, alone, account)).toBe(false);
  });

  it("will not co-sign for a thief beyond the owner's mandate", async () => {
    expect(await refusal({ payTo: STRANGER })).toBe("MANDATE_EXCEEDED");
    expect(await refusal({ amount: 500_001n })).toBe("MANDATE_EXCEEDED");
    scoutAgent.mandate = { ...MANDATE, paused: true };
    expect(await refusal()).toBe("PAUSED");
    chain.revoke(scoutAgent);
    expect(await refusal()).toBe("REVOKED");
    expect(guard.spending.spentOn(`wallet:${WALLET}`, now)).toBe(0n);
  });

  it("considers nothing but a short-lived sponsored transfer the agent signed", async () => {
    expect(await refusal({ signKey: key().signKey })).toBe("BAD_SIGNATURE");
    expect(await refusal({ sponsored: false })).toBe("BAD_REQUEST");
    expect(await refusal({ lifetime: 3600 })).toBe("BAD_REQUEST");
    expect(await refusal({ lifetime: -1 })).toBe("BAD_REQUEST");
    expect(await guard.cosign({ transaction: { nonsense: true }, signature: "00".repeat(64) })).toMatchObject({ ok: false, code: "BAD_REQUEST" });
    scoutAgent.wallet = STRANGER;
    expect(await refusal()).toBe("PAYER_MISMATCH");
  });

  it("refuses a wallet it holds no key for", async () => {
    const other = createGuard({ registry: chain.registry, wallets: {}, accountInfo: async () => account, now: () => now });
    expect(await other.cosign(await attempt())).toMatchObject({ ok: false, code: "UNKNOWN_WALLET" });
  });

  it("holds one daily cap across every seller, and the buyer hears why", async () => {
    expect(await refusal({ amount: 250_000n })).toBe("CO-SIGNED");
    const error = await buy().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PaymentRefused);
    expect(error).toMatchObject({ code: "MANDATE_EXCEEDED" });
    expect(facilitator.state.settled).toEqual([]);
  });

  it("gives allowance back only for a payment that expired without happening", async () => {
    const spent = () => guard.spending.spentOn(`wallet:${WALLET}`, now);
    now = Math.floor(Date.UTC(2026, 11, 4, 12) / 1000);
    expect(await refusal({ amount: 200_000n })).toBe("CO-SIGNED");
    now += 120;
    expect(await refusal({ amount: 200_000n })).toBe("CO-SIGNED");
    expect(spent()).toBe(200_000n);
    nonce += 1n; // this one reached the chain
    now += 120;
    expect(await refusal({ amount: 200_000n })).toBe("MANDATE_EXCEEDED");
    expect(spent()).toBe(200_000n);
  });

  it("answers 503, not a signature, when the chain cannot be read", async () => {
    chain.registry.call = async () => {
      throw new Error("offline");
    };
    const response = await fetch(`${guardUrl}/cosign`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(await attempt()) });
    expect(response.status).toBe(503);
  });
});
