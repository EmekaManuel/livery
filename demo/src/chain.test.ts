import { describe, expect, it } from "vitest";
import { toContractCall, type BuiltCall } from "./chain.ts";

const built: BuiltCall = {
  network: "testnet",
  contract_address: { index: 12802, subindex: 0 },
  receive_name: "CIS-8004.revoke",
  parameter_hex: "08c70600000000000000",
  suggested_energy: 30000,
  sender: "462jsV8iKqiir4D4xs8FYjcErmu3bywVmJ3qZ3SfsVZcqcQ4AZ",
};

describe("toContractCall", () => {
  it("accepts a testnet payload", () => {
    expect(String(toContractCall(built).receiveName)).toContain("CIS-8004.revoke");
  });

  it("refuses a mainnet payload", () => {
    expect(() => toContractCall({ ...built, network: "mainnet" })).toThrow("refusing a mainnet payload");
  });
});
