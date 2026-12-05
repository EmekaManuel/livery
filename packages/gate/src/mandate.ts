import type { Registry } from "./mcp.ts";

/** Metadata key under which the owner's spending limits are stored in CIS-8004. */
export const MANDATE_KEY = "livery.mandate";

/** The contract refuses metadata values longer than this (observed on testnet). */
export const MANDATE_MAX_BYTES = 472;

export interface Mandate {
  maxPerCall: string;
  maxPerDay: string;
  allow: string[];
  /** Last valid day, UTC, as YYYY-MM-DD. */
  expires: string;
  paused: boolean;
  /** Accounts the agent's wallet may pay. Its guard co-signs transfers to these and no others. */
  payTo?: string[];
}

const AMOUNT = /^\d+(\.\d{1,6})?$/;
const ACCOUNT = /^[1-9A-HJ-NP-Za-km-z]{50}$/;

function parseMandate(value: unknown): Mandate {
  const m = value as Partial<Mandate> | null;
  const ok =
    !!m &&
    typeof m.maxPerCall === "string" &&
    AMOUNT.test(m.maxPerCall) &&
    typeof m.maxPerDay === "string" &&
    AMOUNT.test(m.maxPerDay) &&
    Array.isArray(m.allow) &&
    m.allow.every((host) => typeof host === "string") &&
    typeof m.expires === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(m.expires) &&
    typeof m.paused === "boolean" &&
    (m.payTo === undefined || (Array.isArray(m.payTo) && m.payTo.every((a) => typeof a === "string" && ACCOUNT.test(a))));
  if (!ok) throw new Error("not a valid mandate");
  const mandate = { maxPerCall: m.maxPerCall!, maxPerDay: m.maxPerDay!, allow: m.allow!, expires: m.expires!, paused: m.paused! };
  return m.payTo ? { ...mandate, payTo: m.payTo } : mandate;
}

/**
 * CIS-8004 rejects metadata containing quotes and other characters JSON needs,
 * so the mandate is stored as base64url of its JSON. Returns the `value_hex` to write.
 */
export function encodeMandate(mandate: Mandate): string {
  const text = Buffer.from(JSON.stringify(parseMandate(mandate))).toString("base64url");
  if (text.length > MANDATE_MAX_BYTES) throw new Error(`mandate is ${text.length} bytes; the limit is ${MANDATE_MAX_BYTES}`);
  return Buffer.from(text).toString("hex");
}

export function decodeMandate(valueHex: string): Mandate {
  const text = Buffer.from(valueHex, "hex").toString("utf8");
  return parseMandate(JSON.parse(Buffer.from(text, "base64url").toString("utf8")));
}

/** The agent's current mandate, or null if the owner has not set a readable one. */
export async function readMandate(registry: Registry, tokenId: number): Promise<Mandate | null> {
  const stored = await registry.call<{ value_hex: string } | null>("get_metadata", { token_id: tokenId, key: MANDATE_KEY });
  if (!stored) return null;
  try {
    return decodeMandate(stored.value_hex);
  } catch {
    return null;
  }
}
