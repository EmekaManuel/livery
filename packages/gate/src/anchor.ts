import { merkleRoot } from "./merkle.ts";
import { receiptLeaf, type Batch, type ReceiptStore } from "./receipts.ts";

export interface AnchorerOptions {
  receipts: ReceiptStore;
  /** Writes the root on chain and returns the transaction hash once it is final. */
  submit: (rootHex: string, count: number) => Promise<string>;
  intervalMs?: number;
  now?: () => number;
}

/** Commits the receipts written since the last run to the Ledger, on a timer and on demand. */
export function createAnchorer(options: AnchorerOptions) {
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));
  let running: Promise<unknown> = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;

  async function anchorPending(): Promise<Batch | null> {
    const receipts = options.receipts.pending();
    if (!receipts.length) return null;
    const root = merkleRoot(receipts.map(receiptLeaf));
    const tx = await options.submit(root, receipts.length);
    return options.receipts.recordBatch(receipts, root, tx, clock());
  }

  /** Runs one at a time, so no receipt is anchored twice. */
  function anchorNow(): Promise<Batch | null> {
    const next = running.then(anchorPending, anchorPending);
    running = next.catch(() => null);
    return next;
  }

  return {
    anchorNow,
    start() {
      timer ??= setInterval(() => void anchorNow().catch((error) => console.error("livery: anchoring failed", error)), options.intervalMs ?? 300_000);
      timer.unref();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },
  };
}

export type Anchorer = ReturnType<typeof createAnchorer>;
