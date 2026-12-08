import type { Registry } from "@manuelofthenorth/livery-gate";
import type { BuiltCall } from "./chain.ts";
import type { AgentKey } from "./keys.ts";

/** Signs the CIS-8 canonical bytes with the agent key and returns the unsigned binding call for `account`. */
export async function buildBinding(registry: Registry, key: AgentKey, account: string) {
  const canonical = await registry.call<{ bytes_hex: string }>("build_cis8_canonical_bytes", {
    concordium_account: account,
    external_namespace: key.externalKey.namespace,
    external_key_namespace: key.externalKey.namespace,
    external_key_type: key.externalKey.key_type,
    external_public_key_hex: key.externalKey.public_key_hex,
    proof_scheme: "solana-ed25519",
  });
  const signature = Buffer.from(key.sign(Buffer.from(canonical.bytes_hex, "hex"))).toString("hex");
  return registry.call<BuiltCall>("build_cis8_register", {
    external_key: key.externalKey,
    proof: { scheme: "solana-ed25519", signature_hex: signature },
    sender: account,
  });
}
