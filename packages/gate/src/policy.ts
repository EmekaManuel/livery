import { formatCcd, toMicroCcd } from "./amount.ts";
import type { Mandate } from "./mandate.ts";

export type MandateRefusal = { code: "PAUSED" | "MANDATE_EXCEEDED"; detail: string };

const exceeded = (detail: string): MandateRefusal => ({ code: "MANDATE_EXCEEDED", detail });

/** The limits that apply to any payment. The daily total is checked atomically by the spend ledger. Amounts are in CCD. */
function checkLimits(mandate: Mandate, amount: bigint, now: number): MandateRefusal | null {
  if (mandate.paused) return { code: "PAUSED", detail: "the owner has paused this agent" };
  if (new Date(now * 1000).toISOString().slice(0, 10) > mandate.expires) return exceeded(`mandate expired on ${mandate.expires}`);
  if (amount > toMicroCcd(mandate.maxPerCall)) {
    return exceeded(`${formatCcd(amount)} CCD is over the per-call cap of ${mandate.maxPerCall}`);
  }
  return null;
}

const missing = exceeded("the owner has not set a readable mandate");

/** A seller's gate asking whether this agent may buy from it. */
export function checkMandate(
  mandate: Mandate | null,
  call: { amount: bigint; audience: string; now: number; payTo?: string },
): MandateRefusal | null {
  if (!mandate) return missing;
  const refusal = checkLimits(mandate, call.amount, call.now);
  if (refusal) return refusal;
  if (!mandate.allow.includes(call.audience)) return exceeded(`${call.audience} is not on the allowlist`);
  if (mandate.payTo && call.payTo && !mandate.payTo.includes(call.payTo)) return exceeded("this seller's account is not an allowed payee");
  return null;
}

/** The wallet's guard asking whether it may co-sign a transfer. A mandate that names no payees allows none. */
export function checkTransfer(mandate: Mandate | null, transfer: { amount: bigint; payTo: string; now: number }): MandateRefusal | null {
  if (!mandate) return missing;
  const refusal = checkLimits(mandate, transfer.amount, transfer.now);
  if (refusal) return refusal;
  if (!mandate.payTo?.includes(transfer.payTo)) return exceeded(`${transfer.payTo} is not an allowed payee`);
  return null;
}
