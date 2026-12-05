import Database from "better-sqlite3";
import { leafHash, merkleProof, merkleRoot } from "./merkle.ts";
import type { ReasonCode } from "./protocol.ts";

export type ReceiptVerdict = "ALLOW" | "PAYMENT_FAILED" | ReasonCode;

export interface ReceiptInput {
  /** The badge the caller presented. */
  badge: string;
  owner: string | null;
  route: string;
  /** Price of the call in microCCD. */
  amount: string;
  verdict: ReceiptVerdict;
  /** Unix time in seconds. */
  at: number;
  responseHash: string;
  /** Settlement transaction hash, empty if nothing was settled. */
  tx: string;
}

export type Receipt = ReceiptInput & { id: number; batch: number | null };

export interface Batch {
  id: number;
  root: string;
  count: number;
  tx: string;
  at: number;
}

/** The exact bytes a receipt is committed to. Changing this breaks every earlier proof. */
export const receiptLeaf = (r: Receipt) =>
  leafHash(JSON.stringify([r.id, r.badge, r.owner, r.route, r.amount, r.verdict, r.at, r.responseHash, r.tx]));

export function createReceiptStore(path = ":memory:") {
  const db = new Database(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, badge TEXT NOT NULL, owner TEXT, route TEXT NOT NULL, amount TEXT NOT NULL,
      verdict TEXT NOT NULL, at INTEGER NOT NULL, responseHash TEXT NOT NULL, tx TEXT NOT NULL, batch INTEGER);
    CREATE TABLE IF NOT EXISTS batches (id INTEGER PRIMARY KEY AUTOINCREMENT, root TEXT NOT NULL, count INTEGER NOT NULL, tx TEXT NOT NULL, at INTEGER NOT NULL);
  `);
  const insert = db.prepare(
    "INSERT INTO receipts (badge, owner, route, amount, verdict, at, responseHash, tx) VALUES (@badge, @owner, @route, @amount, @verdict, @at, @responseHash, @tx)",
  );
  const byId = db.prepare("SELECT * FROM receipts WHERE id = ?");
  const pending = db.prepare("SELECT * FROM receipts WHERE batch IS NULL ORDER BY id LIMIT ?");
  const recent = db.prepare("SELECT * FROM receipts ORDER BY id DESC LIMIT ?");
  const inBatch = db.prepare("SELECT * FROM receipts WHERE batch = ? ORDER BY id");
  const batchById = db.prepare("SELECT * FROM batches WHERE id = ?");
  const insertBatch = db.prepare("INSERT INTO batches (root, count, tx, at) VALUES (?, ?, ?, ?)");
  const assign = db.prepare("UPDATE receipts SET batch = ? WHERE id = ?");

  const recordBatch = db.transaction((receipts: Receipt[], root: string, tx: string, at: number): Batch => {
    const id = Number(insertBatch.run(root, receipts.length, tx, at).lastInsertRowid);
    for (const receipt of receipts) assign.run(id, receipt.id);
    return { id, root, count: receipts.length, tx, at };
  });

  return {
    add: (receipt: ReceiptInput) => Number(insert.run(receipt).lastInsertRowid),
    get: (id: number) => byId.get(id) as Receipt | undefined,
    recent: (limit = 100) => recent.all(limit) as Receipt[],
    pending: (limit = 10_000) => pending.all(limit) as Receipt[],
    recordBatch: (receipts: Receipt[], root: string, tx: string, at: number) => recordBatch(receipts, root, tx, at),
    /** Everything needed to check one receipt against its anchored root. */
    proof(id: number) {
      const receipt = byId.get(id) as Receipt | undefined;
      if (!receipt || receipt.batch === null) return undefined;
      const batch = batchById.get(receipt.batch) as Batch;
      const leaves = (inBatch.all(batch.id) as Receipt[]).map(receiptLeaf);
      if (merkleRoot(leaves) !== batch.root) throw new Error(`stored receipts no longer match batch ${batch.id}`);
      const leaf = receiptLeaf(receipt);
      return { receipt, leaf, proof: merkleProof(leaves, leaves.indexOf(leaf)), batch };
    },
    close: () => void db.close(),
  };
}

export type ReceiptStore = ReturnType<typeof createReceiptStore>;
