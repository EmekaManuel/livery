// The wire format shared by the gate and buyer clients.
export const PROTOCOL = "livery-handshake/v2";

export const HEADERS = {
  badge: "x-agent-badge",
  key: "x-agent-key",
  nonce: "x-agent-nonce",
  signature: "x-agent-signature",
} as const;

export interface ExternalKey {
  namespace: string;
  key_type: string;
  public_key_hex: string;
}

export interface Challenge {
  nonce: string;
  audience: string;
  method: string;
  /** Request path including the query string. */
  path: string;
  /** Unix time in seconds. */
  expiry: number;
}

export type ReasonCode =
  | "BAD_SIGNATURE"
  | "NONCE_REUSED"
  | "NOT_BOUND"
  | "BADGE_MISMATCH"
  | "REVOKED"
  | "CARD_TAMPERED"
  | "PAYER_MISMATCH"
  | "PAUSED"
  | "MANDATE_EXCEEDED";

/**
 * The bytes a buyer signs. The badge is part of them, so claiming someone else's badge leaves proof
 * the Ledger can check: it reads the badge after the first `|` and the expiry after the last.
 */
export function challengeMessage(c: Challenge, badge: string): Uint8Array {
  return new TextEncoder().encode([PROTOCOL, badge, c.nonce, c.audience, c.method, c.path, c.expiry].join("|"));
}

/** `X-Agent-Key: <namespace>;<key_type>;<public_key_hex>` */
export function formatKeyHeader(key: ExternalKey): string {
  return [key.namespace, key.key_type, key.public_key_hex].join(";");
}

export function parseKeyHeader(value: string): ExternalKey | null {
  const [namespace, key_type, public_key_hex, ...rest] = value.split(";");
  if (!namespace || !key_type || !public_key_hex || rest.length || !/^([0-9a-fA-F]{2})+$/.test(public_key_hex)) return null;
  return { namespace, key_type, public_key_hex: public_key_hex.toLowerCase() };
}
