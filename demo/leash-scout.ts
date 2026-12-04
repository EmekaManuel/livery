// Owner step, after setup-scout: scout's wallet becomes two of three keys (agent, guard, owner). Testnet only.
//   pnpm --filter @livery/demo leash-scout            shows what would change
//   pnpm --filter @livery/demo leash-scout --submit   creates the guard and recovery keys and changes the wallet
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { AccountAddress, AccountTransactionType, buildAccountSigner, CredentialRegistrationId, signTransaction, TransactionExpiry } from "@concordium/web-sdk";
import { createRegistry } from "@livery/gate";
import { LEASH_KEYS, LEASH_THRESHOLD } from "@livery/gate/wire";
import { explorer, testnetNode } from "./src/chain.ts";
import { loadOrCreateAgentKey } from "./src/keys.ts";
import { GUARD_FILE, keepKey, newKey, RECOVERY_FILE, SCOUT_WALLET, type GuardFile, type WalletKey } from "./src/leash.ts";
import { readJson } from "./src/state.ts";
import { loadWalletKey } from "./src/wallet.ts";

const ROOT = resolve(import.meta.dirname, "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));
const submitting = process.argv.includes("--submit");

const agent = loadWalletKey(SCOUT_WALLET());
const account = AccountAddress.fromBase58(agent.account);
const node = testnetNode();
const registry = createRegistry({ url: process.env.MCP_URL });

const key = loadOrCreateAgentKey(resolve(ROOT, "demo/.keys/scout.json")).externalKey;
const scout = await registry.call<{ token_id_u64: number } | null>("agent_by_external_reference", {
  external_reference: { contract_address: { index: Number(process.env.CIS8_INDEX || 12801), subindex: 0 }, kind: "Cis8", key },
});
if (!scout) throw new Error("scout is not registered; run setup-scout first");
const { agent_wallet } = await registry.call<{ agent_wallet: string | null }>("get_agent_wallet", { token_id: scout.token_id_u64 });
// The registry accepts a wallet's consent as one signature, so this has to happen while one key is enough.
if (agent_wallet !== agent.account) throw new Error("register this wallet as scout's first: run setup-scout");

async function onChain() {
  const info = await node.getAccountInfo(account);
  const credential = (info.accountCredentials as unknown as Record<number, { value: { contents: Credential } }>)[0]!.value.contents;
  const { keys, threshold } = credential.credentialPublicKeys;
  return { credId: credential.credId, keys, threshold, balance: Number(info.accountAmount.microCcdAmount) / 1e6 };
}
interface Credential {
  credId: string;
  credentialPublicKeys: { keys: Record<number, { verifyKey: string }>; threshold: number };
}

const matches = (state: Awaited<ReturnType<typeof onChain>>, wanted: string[]) =>
  state.threshold === LEASH_THRESHOLD &&
  Object.keys(state.keys).length === wanted.length &&
  wanted.every((verifyKey, position) => state.keys[position]?.verifyKey === verifyKey);

const before = await onChain();
console.log(`scout's wallet  ${agent.account}  (${before.balance} test CCD)`);
console.log(`now             ${Object.keys(before.keys).length} key(s), ${before.threshold} needed to spend`);

const savedGuard = readJson<GuardFile>(GUARD_FILE);
const savedOwner = readJson<WalletKey>(RECOVERY_FILE);
if (savedGuard && savedOwner && matches(before, [agent.verifyKey, savedGuard.verifyKey, savedOwner.verifyKey])) {
  console.log("already leashed: agent, guard and owner keys, two needed");
  process.exit(0);
}
if (before.threshold !== 1 || before.keys[LEASH_KEYS.agent]?.verifyKey !== agent.verifyKey) {
  throw new Error("the wallet is not in a state this script can change: one key of the export cannot sign for it");
}
if (!submitting) {
  console.log(`would become    3 keys (agent, guard, owner), ${LEASH_THRESHOLD} needed to spend`);
  console.log(`new key files   ${GUARD_FILE}\n                ${RECOVERY_FILE}`);
  console.log("dry run: nothing created or sent. Re-run with --submit.");
  process.exit(0);
}

const guard = keepKey<GuardFile>(GUARD_FILE, () => ({ account: agent.account, tokenId: scout.token_id_u64, ...newKey() }));
const owner = keepKey<WalletKey>(RECOVERY_FILE, () => ({ account: agent.account, ...newKey() }));
if (guard.account !== agent.account || owner.account !== agent.account) throw new Error("the saved key files belong to another wallet");

const { nonce } = await node.getNextAccountNonce(account);
const verifyKeys = [agent.verifyKey, guard.verifyKey, owner.verifyKey];
// Key changes are only offered by the SDK's older transaction interface.
const transaction = {
  type: AccountTransactionType.UpdateCredentialKeys,
  header: { sender: account, nonce, expiry: TransactionExpiry.futureMinutes(5) },
  payload: {
    credId: CredentialRegistrationId.fromHexString(before.credId),
    currentNumberOfCredentials: 1n,
    keys: { threshold: LEASH_THRESHOLD, keys: Object.fromEntries(verifyKeys.map((verifyKey, i) => [i, { schemeId: "Ed25519", verifyKey }])) },
  },
} as unknown as Parameters<typeof signTransaction>[0];
const hash = await node.sendAccountTransaction(transaction as never, await signTransaction(transaction, buildAccountSigner(agent.signKey)));
console.log(`key change      ${explorer.transaction(String(hash))}`);
await node.waitForTransactionFinalization(hash, 90_000);

const after = await onChain();
if (!matches(after, verifyKeys)) throw new Error("the wallet's keys did not change as asked; check the transaction on the explorer");
console.log(`now             3 keys, ${after.threshold} needed to spend  (${after.balance} test CCD)`);
process.exit(0);
