import { describe, expect, it } from "vitest";
import { decodeMandate, encodeMandate, type Mandate } from "./mandate.ts";

const mandate: Mandate = {
  maxPerCall: "0.50",
  maxPerDay: "5.00",
  allow: ["api.datadesk.dev"],
  expires: "2026-12-31",
  paused: false,
};

describe("mandate encoding", () => {
  it("round trips", () => {
    expect(decodeMandate(encodeMandate(mandate))).toEqual(mandate);
  });

  it("uses only characters the contract accepts", () => {
    expect(Buffer.from(encodeMandate(mandate), "hex").toString()).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("refuses a mandate too large for the contract", () => {
    expect(() => encodeMandate({ ...mandate, allow: Array(40).fill("api.datadesk.dev") })).toThrow("limit is 472");
  });

  it("refuses values that are not a mandate", () => {
    const junk = Buffer.from(Buffer.from('{"paused":false}').toString("base64url")).toString("hex");
    expect(() => decodeMandate(junk)).toThrow("not a valid mandate");
  });
});
