// Answers access and validation questions the docs leave open, by dry-running calls on the testnet node.
// Read-only: nothing is signed with a Concordium key and nothing is submitted.
import { createRegistry } from "@manuelofthenorth/livery-gate";
import nacl from "tweetnacl";
import { simulate, testnetNode, type BuiltCall } from "./src/chain.ts";

const SAMPLE_TOKEN = 1735; // a third-party testnet agent with a CIS-8 external_reference
const SOLANA_DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
const registry = createRegistry();
const node = testnetNode();

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const utf8 = (text: string) => Buffer.from(text).toString("hex");

const agent = await registry.call<{ owner_account: string; external_reference: unknown }>("agent_of", {
  token_id: SAMPLE_TOKEN,
});
const owner = agent.owner_account;
const stranger = (await registry.call<{ owner_account: string }>("agent_of", { token_id: 0 })).owner_account;
if (owner === stranger) throw new Error("need two different accounts");

async function outcome(tool: string, args: Record<string, unknown>) {
  const r = await simulate(node, await registry.call<BuiltCall>(tool, args));
  if (r.tag === "success") return "accepted";
  const reason = r.reason;
  return `rejected ${reason && "rejectReason" in reason ? reason.rejectReason : (reason?.tag ?? "unknown")}`;
}

const check = async (label: string, tool: string, args: Record<string, unknown>) =>
  console.log(`${(await outcome(tool, args)).padEnd(22)} ${label}`);

const setMandate = (valueHex: string, sender = owner) => ({
  token_id: SAMPLE_TOKEN,
  key: "livery.mandate",
  value_hex: valueHex,
  sender,
});

const mandate = JSON.stringify({
  maxPerCall: "0.50",
  maxPerDay: "5.00",
  allow: ["api.datadesk.dev"],
  expires: "2026-12-31",
  paused: false,
});
const encoded = Buffer.from(mandate).toString("base64url");

console.log("-- setMetadata");
await check("owner writes base64url(mandate)", "build_set_metadata", setMandate(utf8(encoded)));
await check("stranger writes base64url(mandate)", "build_set_metadata", setMandate(utf8(encoded), stranger));
await check("owner writes the mandate as raw JSON", "build_set_metadata", setMandate(utf8(mandate)));
await check("owner writes 472 bytes", "build_set_metadata", setMandate(utf8("a".repeat(472))));
await check("owner writes 473 bytes", "build_set_metadata", setMandate(utf8("a".repeat(473))));

const refused: number[] = [];
for (let byte = 0; byte < 128; byte++) {
  const hexByte = byte.toString(16).padStart(2, "0");
  if ((await outcome("build_set_metadata", setMandate(hexByte))) !== "accepted") refused.push(byte);
}
console.log(`refused single ASCII bytes: ${refused.join(",")}`);

console.log("-- revoke");
await check("owner revokes", "build_revoke", { token_id: SAMPLE_TOKEN, sender: owner });
await check("stranger revokes", "build_revoke", { token_id: SAMPLE_TOKEN, sender: stranger });

console.log("-- register with external_reference");
const key = nacl.sign.keyPair();
const externalKey = { namespace: SOLANA_DEVNET, key_type: "ed25519", public_key_hex: hex(key.publicKey) };
await check("another account's bound key", "build_register", {
  external_reference: agent.external_reference,
  sender: stranger,
});
await check("own key that already backs an agent", "build_register", {
  external_reference: agent.external_reference,
  sender: owner,
});
await check("key with no CIS-8 binding", "build_register", {
  external_reference: { contract_address: { index: 12801, subindex: 0 }, kind: "Cis8", key: externalKey },
  sender: stranger,
});

console.log("-- CIS-8 register with a Solana-style key");
const canonical = await registry.call<{ bytes_hex: string }>("build_cis8_canonical_bytes", {
  concordium_account: stranger,
  external_namespace: SOLANA_DEVNET,
  external_key_namespace: SOLANA_DEVNET,
  external_key_type: "ed25519",
  external_public_key_hex: externalKey.public_key_hex,
  proof_scheme: "solana-ed25519",
});
const signature = nacl.sign.detached(Buffer.from(canonical.bytes_hex, "hex"), key.secretKey);
const corrupted = Uint8Array.from(signature, (b, i) => (i === 0 ? b ^ 1 : b));
for (const [label, sig] of [
  ["raw ed25519 signature over the canonical bytes", signature],
  ["corrupted signature", corrupted],
] as const) {
  await check(label, "build_cis8_register", {
    external_key: externalKey,
    proof: { scheme: "solana-ed25519", signature_hex: hex(sig) },
    sender: stranger,
  });
}

console.log(`testnet protocol version: ${(await node.getConsensusStatus()).protocolVersion}`);
process.exit(0);
