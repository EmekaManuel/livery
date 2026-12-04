import { resolve } from "node:path";
import { ed25519Signer, httpGuard, leashedPayer, liveryFetch, type Payer } from "@livery/client";
import { createRegistry } from "@livery/gate";
import { loadOrCreateAgentKey, SOLANA_DEVNET } from "./keys.ts";
import { GUARD_URL, SCOUT_WALLET } from "./leash.ts";
import { loadWalletKey } from "./wallet.ts";

const keyFile = (file: string) => resolve(import.meta.dirname, "..", ".keys", file);

export const demoKey = (name: "scout" | "mallory") => loadOrCreateAgentKey(keyFile(`${name}.json`));

/** scout holds one key of its wallet. Spending takes a second signature, which only its guard gives. */
export function scoutPayer(): Payer {
  const { account, signKey } = loadWalletKey(SCOUT_WALLET());
  return leashedPayer({ wallet: { account, agentKey: signKey }, guard: httpGuard(GUARD_URL) });
}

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
export function buyer(name: "scout" | "mallory", badge: string, audience: string, pay?: Payer) {
  const { secretKey } = demoKey(name);
  return liveryFetch({ badge, audience, pay, signer: ed25519Signer(secretKey, SOLANA_DEVNET) });
}
