import { describe, expect, it } from "vitest";
import { formatCcd, toMicroCcd } from "./amount.ts";
import type { Mandate } from "./mandate.ts";
import { checkMandate, checkTransfer } from "./policy.ts";
import { createSpendStore } from "./spending.ts";

const mandate: Mandate = { maxPerCall: "0.50", maxPerDay: "5.00", allow: ["api.datadesk.dev"], expires: "2026-12-31", paused: false };
const call = { amount: 500_000n, audience: "api.datadesk.dev", now: Date.UTC(2026, 11, 31, 23, 59) / 1000 };

describe("mandate policy", () => {
  it("converts CCD exactly", () => {
    expect(toMicroCcd("0.1")).toBe(100_000n);
    expect(toMicroCcd("12.000001")).toBe(12_000_001n);
    expect(formatCcd(2_000_000n)).toBe("2.00");
    expect(() => toMicroCcd("0.0000001")).toThrow();
    expect(() => toMicroCcd("-1")).toThrow();
  });

  it("allows a call at the cap on the last day", () => expect(checkMandate(mandate, call)).toBeNull());

  it("refuses one microCCD over the cap, and the day after expiry", () => {
    expect(checkMandate(mandate, { ...call, amount: 500_001n })?.code).toBe("MANDATE_EXCEEDED");
    expect(checkMandate(mandate, { ...call, now: call.now + 60 })?.code).toBe("MANDATE_EXCEEDED");
  });

  it("lets a wallet pay listed accounts only", () => {
    const payee = "4TfdTgBCV7C2EqnNLjdSrymYqGGJiFULupRNxbrLncE64T65Bx";
    const stranger = "2xHBMRDBaB4smU2iRZGc5suztTYo2Go4n25q2VwMtJRPjb7mK3";
    const transfer = { amount: 500_000n, payTo: payee, now: call.now };
    expect(checkTransfer({ ...mandate, payTo: [payee] }, transfer)).toBeNull();
    expect(checkTransfer({ ...mandate, payTo: [payee] }, { ...transfer, payTo: stranger })?.code).toBe("MANDATE_EXCEEDED");
    expect(checkTransfer(mandate, transfer)?.code).toBe("MANDATE_EXCEEDED");
    expect(checkTransfer({ ...mandate, payTo: [payee], paused: true }, transfer)?.code).toBe("PAUSED");
    expect(checkTransfer(null, transfer)?.code).toBe("MANDATE_EXCEEDED");
    // A seller that is not a listed payee is refused at the gate too.
    expect(checkMandate({ ...mandate, payTo: [payee] }, { ...call, payTo: stranger })?.code).toBe("MANDATE_EXCEEDED");
  });

  it("holds the daily total per agent", () => {
    const spending = createSpendStore();
    const first = spending.reserve("a", 400_000n, 500_000n, call.now);
    expect(first).not.toBeNull();
    expect(spending.reserve("a", 100_001n, 500_000n, call.now)).toBeNull();
    expect(spending.reserve("b", 500_000n, 500_000n, call.now)).not.toBeNull();
    spending.release(first!);
    expect(spending.reserve("a", 500_000n, 500_000n, call.now)).not.toBeNull();
  });
});
