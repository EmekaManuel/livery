// Answers access-rule questions the docs leave open, by dry-running calls on the testnet node.
// Read-only: nothing is signed with a Concordium key and nothing is submitted.
import { createRegistry } from "@livery/gate";
import nacl from "tweetnacl";
import { simulate, testnetNode, type BuiltCall } from "./src/chain.ts";

const SAMPLE_TOKEN = 1735; // a third-party testnet agent with a CIS-8 external_reference
const registry = createRegistry();
const node = testnetNode();

const agent = await registry.call<{ owner_account: string; external_reference: unknown }>("agent_of", {
  token_id: SAMPLE_TOKEN,
});
const other = (await registry.call<{ owner_account: string }>("agent_of", { token_id: 0 })).owner_account;
const owner = agent.owner_account;
if (owner === other) throw new Error("need two different accounts");

async function check(label: string, built: BuiltCall) {
  const r = await simulate(node, built);
  const detail = r.tag === "success" ? "" : ` ${JSON.stringify(r.reason, (_k, v) => (typeof v === "bigint" ? Number(v) : v?.toString && v.constructor?.name !== "Object" && !Array.isArray(v) && typeof v === "object" ? v.toString() : v))}`;
  console.log(`${r.tag.padEnd(7)}  ${label}${detail}`);
}

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const mandate = hex(Buffer.from('{"paused":false}'));

for (const [who, sender] of [["owner", owner], ["stranger", other]] as const) {
  await check(
    `setMetadata livery.mandate by ${who}`,
    await registry.call("build_set_metadata", { token_id: SAMPLE_TOKEN, key: "livery.mandate", value_hex: mandate, sender }),
  );
  await check(`revoke by ${who}`, await registry.call("build_revoke", { token_id: SAMPLE_TOKEN, sender }));
}

await check(
  "register an agent pointing at ANOTHER account's external key",
  await registry.call("build_register", { external_reference: agent.external_reference, sender: other }),
);

const unbound = nacl.sign.keyPair();
const namespace = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
const key = { namespace, key_type: "ed25519", public_key_hex: hex(unbound.publicKey) };
await check(
  "register an agent pointing at a key with NO CIS-8 binding",
  await registry.call("build_register", {
    external_reference: { contract_address: { index: 12801, subindex: 0 }, kind: "Cis8", key },
    sender: other,
  }),
);

const canonical = await registry.call<{ bytes_hex: string }>("build_cis8_canonical_bytes", {
  concordium_account: other,
  external_namespace: namespace,
  external_key_namespace: namespace,
  external_key_type: "ed25519",
  external_public_key_hex: key.public_key_hex,
  proof_scheme: "solana-ed25519",
});
const signature = nacl.sign.detached(Buffer.from(canonical.bytes_hex, "hex"), unbound.secretKey);
const bad = Uint8Array.from(signature);
bad[0] = (bad[0] ?? 0) ^ 1;
for (const [label, sig] of [["raw ed25519 signature over the canonical bytes", signature], ["corrupted signature", bad]] as const) {
  await check(
    `CIS-8 register, ${label}`,
    await registry.call("build_cis8_register", { external_key: key, proof: { scheme: "solana-ed25519", signature_hex: hex(sig) }, sender: other }),
  );
}

const status = await node.getConsensusStatus();
console.log(`testnet protocol version: ${status.protocolVersion}`);
process.exit(0);
