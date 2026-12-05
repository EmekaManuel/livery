import { createHash } from "node:crypto";
import Database from "better-sqlite3";
import type { Registry } from "./mcp.ts";
import type { ReasonCode } from "./protocol.ts";
import { receiptLeaf, type ReceiptStore } from "./receipts.ts";
import { TESTNET_CONTRACTS } from "./verify.ts";

/** 1 is minor, 3 is serious. */
export type Severity = 1 | 2 | 3;

export interface IncidentRecord {
  id: number;
  badge: string;
  /** CIS-8004 token id the incident is filed against. */
  agent: number;
  severity: Severity;
  source: "manual" | "auto";
  reason: string;
  /** The document whose SHA-256 is on chain, for the seller to show if asked. */
  evidence: string;
  evidenceHash: string;
  tx: string;
  at: number;
}

export interface IncidentDeskOptions {
  receipts: ReceiptStore;
  registry: Registry;
  /** Calls `fileIncident` and returns the transaction hash once final. */
  submit: (agent: number, evidenceHash: string, severity: Severity) => Promise<string>;
  path?: string;
  onFiled?: (incident: IncidentRecord) => void;
  /** Most automatic incidents in an hour, since each one costs the seller a fee. */
  maxPerHour?: number;
  /** Unix time in seconds. */
  now?: () => number;
}

export class IncidentRefused extends Error {}

const FAILED_HANDSHAKES = new Set<string>([
  "BAD_SIGNATURE",
  "NONCE_REUSED",
  "NOT_BOUND",
  "BADGE_MISMATCH",
  "REVOKED",
  "CARD_TAMPERED",
] satisfies ReasonCode[]);

const FAILURES = 3;
const FAILURE_WINDOW = 600;
const HOUR = 3600;
const MAX_REASON = 500;
const MAX_RECEIPTS = 100;

/**
 * A seller's incidents: filed by hand from chosen receipts, or automatically after three failed
 * handshakes on one badge within ten minutes, or any mandate breach.
 */
export function createIncidentDesk(options: IncidentDeskOptions) {
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));
  const db = new Database(options.path ?? ":memory:");
  db.exec(`CREATE TABLE IF NOT EXISTS incidents (
    id INTEGER PRIMARY KEY AUTOINCREMENT, badge TEXT NOT NULL, agent INTEGER NOT NULL, severity INTEGER NOT NULL,
    source TEXT NOT NULL, reason TEXT NOT NULL, evidence TEXT NOT NULL, evidenceHash TEXT NOT NULL, tx TEXT NOT NULL, at INTEGER NOT NULL)`);
  const insert = db.prepare(
    "INSERT INTO incidents (badge, agent, severity, source, reason, evidence, evidenceHash, tx, at) VALUES (@badge, @agent, @severity, @source, @reason, @evidence, @evidenceHash, @tx, @at)",
  );
  const recent = db.prepare("SELECT * FROM incidents ORDER BY id DESC LIMIT ?");

  const failures = new Map<string, { id: number; at: number }[]>();
  const filedAuto = new Map<string, number>();

  async function agentOf(badge: string): Promise<number> {
    const token = await options.registry.call<{ contract_index: number; contract_subindex: number; token_id_u64: number }>("parse_token_address", {
      token_address: badge,
    });
    if (token.contract_index !== TESTNET_CONTRACTS.cis8004 || token.contract_subindex !== 0) throw new IncidentRefused("that badge is not in our registry");
    const status = await options.registry.call<{ exists: boolean }>("is_active", { token_id: token.token_id_u64 });
    if (!status.exists) throw new IncidentRefused("that badge is not an agent");
    return token.token_id_u64;
  }

  async function file(input: { receiptIds: number[]; severity: number; reason: string; source?: "manual" | "auto" }): Promise<IncidentRecord> {
    const reason = input.reason.trim();
    const ids = [...new Set(input.receiptIds)].sort((a, b) => a - b);
    if (![1, 2, 3].includes(input.severity)) throw new IncidentRefused("severity is 1, 2 or 3");
    if (!reason || reason.length > MAX_REASON) throw new IncidentRefused(`give a reason of at most ${MAX_REASON} characters`);
    if (!ids.length || ids.length > MAX_RECEIPTS) throw new IncidentRefused(`name between 1 and ${MAX_RECEIPTS} receipts`);
    const receipts = ids.map((id) => {
      const receipt = options.receipts.get(id);
      if (!receipt) throw new IncidentRefused(`there is no receipt ${id}`);
      return receipt;
    });
    const badge = receipts[0]!.badge;
    if (receipts.some((r) => r.badge !== badge)) throw new IncidentRefused("an incident is about one badge");

    const agent = await agentOf(badge);
    const severity = input.severity as Severity;
    const evidence = JSON.stringify({ badge, reason, receipts: receipts.map((r) => ({ id: r.id, verdict: r.verdict, leaf: receiptLeaf(r) })) });
    const evidenceHash = createHash("sha256").update(evidence).digest("hex");
    const tx = await options.submit(agent, evidenceHash, severity);
    const record = { badge, agent, severity, source: input.source ?? "manual", reason, evidence, evidenceHash, tx, at: clock() };
    const incident = { id: Number(insert.run(record).lastInsertRowid), ...record };
    options.onFiled?.(incident);
    return incident;
  }

  /** Files once an hour per badge and kind of offence, within the overall limit. */
  async function automatic(kind: string, badge: string, receiptIds: number[], severity: Severity, reason: string) {
    const now = clock();
    for (const [key, at] of filedAuto) if (now - at >= HOUR) filedAuto.delete(key);
    const key = `${kind}:${badge}`;
    if (filedAuto.has(key) || filedAuto.size >= (options.maxPerHour ?? 20)) return null;
    filedAuto.set(key, now);
    try {
      return await file({ receiptIds, severity, reason, source: "auto" });
    } catch (error) {
      // A badge that names no agent stays marked, so it is not looked up again and again.
      if (!(error instanceof IncidentRefused)) {
        filedAuto.delete(key);
        console.error("livery: could not file an incident", error);
      }
      return null;
    }
  }

  /** Looks at each new receipt. Resolves to the incident it caused, if any. */
  async function observe(receipt: { id: number; badge: string; verdict: string }): Promise<IncidentRecord | null> {
    if (receipt.verdict === "MANDATE_EXCEEDED") {
      return automatic("mandate", receipt.badge, [receipt.id], 2, "the agent tried to spend beyond its owner's mandate");
    }
    if (!FAILED_HANDSHAKES.has(receipt.verdict)) return null;
    const now = clock();
    for (const [badge, seen] of failures) if (seen.every((f) => now - f.at >= FAILURE_WINDOW)) failures.delete(badge);
    const seen = [...(failures.get(receipt.badge) ?? []).filter((f) => now - f.at < FAILURE_WINDOW), { id: receipt.id, at: now }].slice(-FAILURES);
    failures.set(receipt.badge, seen);
    if (seen.length < FAILURES) return null;
    failures.delete(receipt.badge);
    // Anyone can present a badge, so this says what happened to it, not what its owner did.
    return automatic("handshake", receipt.badge, seen.map((f) => f.id), 1, `${FAILURES} failed handshakes presented this badge within ten minutes`);
  }

  return {
    file,
    observe,
    recent: (limit = 100) => recent.all(limit) as IncidentRecord[],
    close: () => void db.close(),
  };
}

export type IncidentDesk = ReturnType<typeof createIncidentDesk>;
