// mallory is a real testnet user with its own account and bound key, but no right to scout's badge.
// This binds mallory's key in CIS-8 and nothing else. Safe to re-run.
//   pnpm --filter @livery/demo create-account mallory
//   pnpm --filter @livery/demo setup-mallory --submit
import { resolve } from "node:path";
import { createRegistry } from "@manuelofthenorth/livery-gate";
import { buildBinding } from "./src/bind.ts";
import { demoKey } from "./src/buyers.ts";
import { describeReason, explorer, simulate, submit, testnetNode } from "./src/chain.ts";
import { loadWallet } from "./src/wallet.ts";

const wallet = loadWallet(resolve(import.meta.dirname, ".keys/mallory-account.export"));
const registry = createRegistry();
const key = demoKey("mallory");
const binding = () => registry.call<{ owner: string; status: string } | null>("owner_of_key", { external_key: key.externalKey });

console.log(`account  ${wallet.account}\nmallory  ${key.address} (Solana devnet key)`);
let bound = await binding();
if (!bound) {
  const node = testnetNode();
  const call = await buildBinding(registry, key, wallet.account);
  if (!process.argv.includes("--submit")) {
    const result = await simulate(node, call);
    console.log(result.tag === "success" ? "dry run: accepted. Re-run with --submit." : `dry run: REJECTED (${describeReason(result.reason)})`);
    process.exit(result.tag === "success" ? 0 : 1);
  }
  console.log(`tx ${explorer.transaction(await submit(node, wallet.signer, call))}`);
  for (let attempt = 0; attempt < 15 && !bound; attempt++) {
    await new Promise((done) => setTimeout(done, 2000));
    bound = await binding();
  }
}
if (bound?.owner !== wallet.account || bound.status !== "Active") throw new Error("mallory's key is not bound to its account");
console.log("mallory's key is bound");
process.exit(0);
