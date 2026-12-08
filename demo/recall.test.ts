// Recall end to end: the owner acts, and the agent's very next request fails. Only the chain is faked.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ed25519Signer, liveryFetch } from "@manuelofthenorth/livery-client";
import { createOwnerDesk, encodeMandate, OwnerRefused, type Mandate, type Registry } from "@manuelofthenorth/livery-gate";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUDIENCE, createDatadesk } from "./datadesk.ts";
import { fakeFacilitator, fakePayer } from "./test/fake-payments.ts";
import { fakeRegistry, type FakeAgent } from "./test/fake-registry.ts";

const OWNER = "4rZbwKCivsCYireYfhF5DyjU6HiuAmhfLH7Xtd53GeYiMXkymR";
const MANDATE: Mandate = { maxPerCall: "0.50", maxPerDay: "5.00", allow: [AUDIENCE], expires: "2027-12-31", paused: false };

describe("recall", () => {
  let chain: ReturnType<typeof fakeRegistry>;
  let scout: FakeAgent;
  let server: Server;
  let url: string;
  let sent: string[];
  let tamper: (hex: string) => string;
  const signer = ed25519Signer(nacl.sign.keyPair().secretKey, "solana:test");

  /** The registry's build tools, with payloads that carry the change so the fake chain can apply it. */
  const changes = new Map<string, () => void>();
  const registry: Registry = {
    async call<T>(name: string, args: Record<string, unknown> = {}) {
      if (name !== "build_set_metadata" && name !== "build_revoke") return chain.registry.call<T>(name, args);
      const token = Buffer.alloc(9);
      token.writeUInt8(8);
      token.writeBigUInt64LE(BigInt(args.token_id as number), 1);
      const hex = tamper(token.toString("hex") + (name === "build_revoke" ? "00" : "01") + String(changes.size).padStart(2, "0"));
      changes.set(hex, () => {
        if (name === "build_revoke") return chain.revoke(scout);
        scout.mandate = JSON.parse(Buffer.from(Buffer.from(args.value_hex as string, "hex").toString(), "base64url").toString()) as Mandate;
      });
      const entrypoint = name === "build_revoke" ? "revoke" : "setMetadata";
      return { network: "testnet", contract_address: { index: 12802, subindex: 0 }, receive_name: `CIS-8004.${entrypoint}`, parameter_hex: hex, suggested_energy: 30000, sender: args.sender } as T;
    },
  };
  const desk = (owner = OWNER) =>
    createOwnerDesk({
      owner,
      registry,
      chain: {
        send: async (call) => {
          const hex = Buffer.from(call.parameter.buffer).toString("hex");
          changes.get(hex)!();
          sent.push(String(call.receiveName));
          return "tx";
        },
        record: async () => "tx",
      },
    });

  beforeEach(async () => {
    sent = [];
    tamper = (hex) => hex;
    chain = fakeRegistry();
    chain.bind(signer.key, OWNER);
    scout = chain.addAgent({ tokenId: 1, badge: "badge-scout", owner: OWNER, key: signer.key, active: true, cardMatches: true, wallet: "scout-wallet", mandate: { ...MANDATE } });
    server = createDatadesk({ registry, payTo: "datadesk-account", facilitator: fakeFacilitator().client }).listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/market-brief`;
  });

  afterEach(() => void server.close());

  const buy = async () => {
    const response = await liveryFetch({ badge: scout.badge, signer, audience: AUDIENCE, pay: fakePayer("scout-wallet") })(url);
    return [response.status, ((await response.json()) as { error?: string }).error];
  };

  it("pauses and resumes the agent", async () => {
    expect(await buy()).toEqual([200, undefined]);
    await desk().setPaused(1, true);
    expect(await buy()).toEqual([403, "PAUSED"]);
    await desk().setPaused(1, false);
    expect(await buy()).toEqual([200, undefined]);
  });

  it("changes the limits the gate enforces", async () => {
    await desk().setMandate(1, { ...MANDATE, maxPerCall: "0.05" });
    expect(await buy()).toEqual([403, "MANDATE_EXCEEDED"]);
  });

  it("revokes the agent, and its next request says so", async () => {
    expect(await buy()).toEqual([200, undefined]);
    await desk().revoke(1, "stolen laptop");
    expect(await buy()).toEqual([403, "REVOKED"]);
    expect(sent).toEqual(["CIS-8004.revoke"]);
  });

  it("acts only on the owner's own agents", async () => {
    await expect(desk("someone-else").revoke(1, "")).rejects.toThrow(OwnerRefused);
    expect(sent).toEqual([]);
  });

  it("signs nothing when the registry hands back a call about another agent", async () => {
    tamper = (hex) => `08${"02".padEnd(16, "0")}${hex.slice(18)}`;
    await expect(desk().revoke(1, "")).rejects.toThrow("nothing was signed");
    expect(sent).toEqual([]);
  });

  it("keeps the mandate readable after writing it", async () => {
    await desk().setPaused(1, true);
    expect(encodeMandate(scout.mandate!)).toBe(encodeMandate({ ...MANDATE, paused: true }));
  });
});
