// The guard: holds one key of scout's wallet and co-signs a payment only inside the owner's mandate.
//   pnpm --filter @livery/demo guard
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { AccountAddress } from "@concordium/web-sdk";
import { createRegistry, createSpendStore } from "@manuelofthenorth/livery-gate";
import { createGuard, guardApp } from "@manuelofthenorth/livery-guard";
import { testnetNode } from "./src/chain.ts";
import { GUARD_FILE, GUARD_PORT, type GuardFile } from "./src/leash.ts";
import { readJson } from "./src/state.ts";

const root = resolve(import.meta.dirname, "..");
if (existsSync(resolve(root, ".env"))) process.loadEnvFile(resolve(root, ".env"));
const key = readJson<GuardFile>(GUARD_FILE);
if (!key) throw new Error("no guard key yet: run leash-scout --submit");

const data = resolve(root, "demo/out");
mkdirSync(data, { recursive: true });
const node = testnetNode();
const guard = createGuard({
  registry: createRegistry({ url: process.env.MCP_URL }),
  wallets: { [key.account]: { tokenId: key.tokenId, guardKey: key.signKey } },
  accountInfo: (account) => node.getAccountInfo(AccountAddress.fromBase58(account)),
  nextNonce: async (account) => (await node.getNextAccountNonce(AccountAddress.fromBase58(account))).nonce.value,
  spending: createSpendStore(resolve(data, "guard-spending.sqlite")),
});

guardApp(guard, (code, detail) => console.log(`${code.padEnd(16)} ${detail}`)).listen(GUARD_PORT, "127.0.0.1", () => {
  console.log(`guard on http://127.0.0.1:${GUARD_PORT}, co-signing for ${key.account}`);
});
