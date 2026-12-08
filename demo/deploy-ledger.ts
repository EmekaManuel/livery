// Deploys contracts/ledger to testnet from the datadesk account and starts one instance of it.
//   cargo concordium build --out dist/livery_ledger.wasm.v1 --schema-embed   (in contracts/ledger)
//   pnpm --filter @livery/demo deploy-ledger            dry run: reports what would happen
//   pnpm --filter @livery/demo deploy-ledger --submit
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AccountAddress,
  affectedContracts,
  calculateModuleReference,
  CcdAmount,
  ContractName,
  Energy,
  isKnown,
  isRejectTransaction,
  Parameter,
  Transaction,
  type SequenceNumber,
  versionedModuleSourceFromBuffer,
} from "@concordium/web-sdk";
import { LEDGER } from "@manuelofthenorth/livery-gate";
import { explorer, testnetNode } from "./src/chain.ts";
import { loadWallet } from "./src/wallet.ts";

const ROOT = resolve(import.meta.dirname, "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));
const CIS8004_INDEX = BigInt(process.env.CIS8004_INDEX || 12802);
const CIS8_INDEX = BigInt(process.env.CIS8_INDEX || 12801);
const wallet = loadWallet(resolve(ROOT, process.env.SELLER_WALLET_EXPORT || "demo/.keys/datadesk.export"));
const sender = AccountAddress.fromBase58(wallet.account);
const node = testnetNode();

const file = readFileSync(resolve(ROOT, "contracts/ledger/dist/livery_ledger.wasm.v1"));
const source = versionedModuleSourceFromBuffer(Uint8Array.from(file).buffer);
const moduleRef = calculateModuleReference(source);
const deployed = await node.getModuleSource(moduleRef).then(
  () => true,
  () => false,
);
console.log(`module ${moduleRef.moduleRef} (${source.source.length} bytes) ${deployed ? "is already on chain" : "is not on chain yet"}`);
if (!process.argv.includes("--submit")) {
  console.log(`dry run: --submit deploys it if needed and starts a new instance reading registries <${CIS8004_INDEX},0> and <${CIS8_INDEX},0>.`);
  process.exit(0);
}

type Signable = Parameters<typeof Transaction.signAndFinalize>[0];

async function send(prepare: (metadata: { sender: AccountAddress.Type; nonce: SequenceNumber.Type }) => Signable) {
  const { nonce } = await node.getNextAccountNonce(sender);
  const signable = prepare({ sender, nonce });
  const hash = await node.sendTransaction(await Transaction.signAndFinalize(signable, wallet.signer));
  const { summary } = await node.waitForTransactionFinalization(hash, 90_000);
  if (!summary || isRejectTransaction(summary)) throw new Error(`transaction ${String(hash)} did not succeed`);
  console.log(`tx ${explorer.transaction(String(hash))}`);
  return summary;
}

if (!deployed) {
  await send((metadata) => Transaction.deployModule({ version: source.version, source: source.source }).addMetadata(metadata).build());
}

// The init parameter is the two registry addresses (CIS-8004, then CIS-8), each index then subindex, little-endian.
const registries = Buffer.alloc(32);
registries.writeBigUInt64LE(CIS8004_INDEX, 0);
registries.writeBigUInt64LE(CIS8_INDEX, 16);
const init = {
  amount: CcdAmount.zero(),
  moduleRef,
  initName: ContractName.fromString(LEDGER),
  param: Parameter.fromHexString(registries.toString("hex")),
};
const summary = await send((metadata) => Transaction.initContract(init, Energy.create(10_000)).addMetadata(metadata).build());
const instance = summary.type === "accountTransaction" && isKnown(summary) ? affectedContracts(summary)[0] : undefined;
if (!instance) throw new Error("initialized, but the new contract address could not be read; check the transaction");
console.log(`\nLedger is <${instance.index},0>. Put LEDGER_INDEX=${instance.index} in .env.`);
console.log(explorer.contract(Number(instance.index)));
process.exit(0);
