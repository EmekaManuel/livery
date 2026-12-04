import { describe, expect, it, vi } from "vitest";
import { createProofReporter } from "./proofs.ts";
import type { Impersonation } from "./verify.ts";

const evidence = (key: string, agent = 1): Impersonation => ({
  agent,
  key: { namespace: "solana:test", key_type: "ed25519", public_key_hex: key },
  message: new Uint8Array(),
  signature: "",
  offender: "mallory",
});

describe("proof reporter", () => {
  it("files one proof per key and agent each hour", async () => {
    let now = 1000;
    const submit = vi.fn(async () => "tx");
    const reporter = createProofReporter({ submit, now: () => now });
    expect(await reporter.file(evidence("a"))).toBe("tx");
    expect(await reporter.file(evidence("a"))).toBeNull();
    expect(await reporter.file(evidence("a", 2))).toBe("tx");
    now += 3600;
    expect(await reporter.file(evidence("a"))).toBe("tx");
    expect(submit).toHaveBeenCalledTimes(3);
  });

  it("stops at the hourly limit, however many keys the impostor makes", async () => {
    const reporter = createProofReporter({ submit: async () => "tx", maxPerHour: 2, now: () => 1000 });
    expect(await Promise.all(["a", "b", "c"].map((key) => reporter.file(evidence(key))))).toEqual(["tx", "tx", null]);
  });

  it("tries again after a failed submission", async () => {
    const submit = vi.fn().mockRejectedValueOnce(new Error("node down")).mockResolvedValue("tx");
    const reporter = createProofReporter({ submit, now: () => 1000 });
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await reporter.file(evidence("a"))).toBeNull();
    expect(await reporter.file(evidence("a"))).toBe("tx");
  });
});
