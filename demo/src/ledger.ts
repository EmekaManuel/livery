import { createAnchorer, ledgerSubmitter, testnetNode, type ReceiptStore } from "@livery/gate";
import type { AccountSigner } from "@concordium/web-sdk";

/** Anchors to the Ledger named by LEDGER_INDEX, or not at all if it is unset. */
export function ledgerAnchorer(receipts: ReceiptStore, from: { account: string; signer: AccountSigner }) {
  const index = process.env.LEDGER_INDEX;
  if (!index) return undefined;
  return createAnchorer({ receipts, submit: ledgerSubmitter(testnetNode(), from, BigInt(index)) });
}
