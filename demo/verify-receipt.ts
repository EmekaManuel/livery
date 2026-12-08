// Checks one receipt against the chain, trusting nothing the seller says about it.
//   pnpm --filter @livery/demo verify-receipt 1     (datadesk must be running)
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { isKnown, TransactionHash } from "@concordium/web-sdk";
import { parseRootAnchored, receiptLeaf, verifyProof, type Batch, type ProofStep, type Receipt } from "@manuelofthenorth/livery-gate";
import { PORT } from "./datadesk.ts";
import { explorer, testnetNode } from "./src/chain.ts";

const env = resolve(import.meta.dirname, "..", ".env");
if (existsSync(env)) process.loadEnvFile(env);
/** The Ledger the reader trusts. It is never taken from the seller. */
const ledger = BigInt(process.env.LEDGER_INDEX || 13248);

const id = Number(process.argv[2] ?? 1);
const response = await fetch(`http://127.0.0.1:${PORT}/admin/receipts/${id}/proof`);
if (!response.ok) throw new Error(`receipt ${id} is not anchored yet; POST /admin/anchor first`);
const { receipt, proof, batch } = (await response.json()) as { receipt: Receipt; proof: ProofStep[]; batch: Batch };

const { summary } = await testnetNode().waitForTransactionFinalization(TransactionHash.fromHexString(batch.tx), 30_000);
if (!summary || !isKnown(summary) || !("events" in summary)) throw new Error("the anchoring transaction did not succeed on chain");

interface Trace {
  address?: { index: bigint };
  events?: { buffer: Uint8Array }[];
}
const anchored = (summary.events as unknown as Trace[])
  .filter((trace) => trace.address?.index === ledger)
  .flatMap((trace) => trace.events ?? [])
  .map((event) => parseRootAnchored(Buffer.from(event.buffer).toString("hex")))
  .find((event) => event !== null);
if (!anchored) throw new Error(`that transaction anchored nothing in the Ledger <${ledger},0>`);

const included = verifyProof(receiptLeaf(receipt), proof, anchored.root);
console.log(`receipt #${receipt.id}: ${receipt.verdict} ${receipt.route}, ${receipt.amount} microCCD, badge ${receipt.badge}`);
console.log(`root on chain  ${anchored.root} (${anchored.count} receipts)`);
console.log(`ledger         <${ledger},0>`);
console.log(`transaction    ${explorer.transaction(batch.tx)}`);
console.log(included ? "VERIFIED: this receipt is in the anchored root" : "FAILED: this receipt is not in the anchored root");
process.exit(included ? 0 : 1);
