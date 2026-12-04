import { formatCcd, toMicroCcd } from "./amount.ts";
import type { Mandate } from "./mandate.ts";

export type MandateRefusal = { code: "PAUSED" | "MANDATE_EXCEEDED"; detail: string };

/** Every limit except the daily total, which the spend ledger checks atomically. Amounts are in CCD. */
export function checkMandate(mandate: Mandate | null, call: { amount: bigint; audience: string; now: number }): MandateRefusal | null {
  const exceeded = (detail: string): MandateRefusal => ({ code: "MANDATE_EXCEEDED", detail });
  if (!mandate) return exceeded("the owner has not set a readable mandate");
  if (mandate.paused) return { code: "PAUSED", detail: "the owner has paused this agent" };
  if (new Date(call.now * 1000).toISOString().slice(0, 10) > mandate.expires) return exceeded(`mandate expired on ${mandate.expires}`);
  if (!mandate.allow.includes(call.audience)) return exceeded(`${call.audience} is not on the allowlist`);
  if (call.amount > toMicroCcd(mandate.maxPerCall)) {
    return exceeded(`${formatCcd(call.amount)} CCD is over the per-call cap of ${mandate.maxPerCall}`);
  }
  return null;
}
