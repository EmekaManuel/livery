import {
  createAnchorer,
  createIncidentDesk,
  createProofReporter,
  createRegistry,
  ledgerIncidentSubmitter,
  ledgerProver,
  ledgerSubmitter,
  testnetNode,
  type IncidentDeskOptions,
  type ProofReporterOptions,
  type ReceiptStore,
} from "@manuelofthenorth/livery-gate";
import type { AccountSigner } from "@concordium/web-sdk";

/** Anchors to the Ledger named by LEDGER_INDEX, or not at all if it is unset. */
export function ledgerAnchorer(receipts: ReceiptStore, from: { account: string; signer: AccountSigner }) {
  const index = process.env.LEDGER_INDEX;
  if (!index) return undefined;
  return createAnchorer({ receipts, submit: ledgerSubmitter(testnetNode(), from, BigInt(index)) });
}

/** Files incidents with that Ledger, or not at all. */
export function ledgerIncidents(from: { account: string; signer: AccountSigner }, options: Pick<IncidentDeskOptions, "receipts" | "path" | "onFiled">) {
  const index = process.env.LEDGER_INDEX;
  if (!index) return undefined;
  return createIncidentDesk({ ...options, registry: createRegistry({ url: process.env.MCP_URL }), submit: ledgerIncidentSubmitter(testnetNode(), from, BigInt(index)) });
}

/** Files proof of impersonations with that Ledger, or not at all. */
export function ledgerProofs(from: { account: string; signer: AccountSigner }, onFiled: ProofReporterOptions["onFiled"]) {
  const index = process.env.LEDGER_INDEX;
  if (!index) return undefined;
  return createProofReporter({ submit: ledgerProver(testnetNode(), from, BigInt(index)), onFiled });
}
