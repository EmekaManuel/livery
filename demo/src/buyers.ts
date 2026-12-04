import { resolve } from "node:path";
import { ed25519Signer, liveryFetch } from "@livery/client";
import { createRegistry } from "@livery/gate";
import { loadOrCreateAgentKey, SOLANA_DEVNET } from "./keys.ts";

const keyFile = (name: string) => resolve(import.meta.dirname, "..", ".keys", `${name}.json`);

export const demoKey = (name: "scout" | "mallory") => loadOrCreateAgentKey(keyFile(name));

/** scout's badge, looked up from the registry by its key. */
export async function scoutBadge(): Promise<string> {
  const key = demoKey("scout").externalKey;
  const agent = await createRegistry().call<{ token_address: string } | null>("agent_by_external_reference", {
    external_reference: { contract_address: { index: 12801, subindex: 0 }, kind: "Cis8", key },
  });
  if (!agent) throw new Error("scout is not registered; run setup-scout first");
  return agent.token_address;
}

/** A buyer that signs with `name`'s key while presenting `badge`. */
export function buyer(name: "scout" | "mallory", badge: string, audience: string) {
  const { secretKey } = demoKey(name);
  return liveryFetch({ badge, audience, signer: ed25519Signer(secretKey, SOLANA_DEVNET) });
}
