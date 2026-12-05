import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createIncidentDesk, IncidentRefused } from "./incidents.ts";
import type { Registry } from "./mcp.ts";
import { createReceiptStore, receiptLeaf, type ReceiptVerdict } from "./receipts.ts";

const registry: Registry = {
  call: async <T>(name: string, args: Record<string, unknown> = {}) => {
    if (name === "parse_token_address") return { contract_index: 12802, contract_subindex: 0, token_id_u64: args.token_address === "scout" ? 1 : 2 } as T;
    return { exists: true } as T;
  },
};

function desk(overrides: { maxPerHour?: number } = {}) {
  const clock = { now: 1000 };
  const receipts = createReceiptStore();
  const submit = vi.fn(async () => "tx");
  const incidents = createIncidentDesk({ receipts, registry, submit, now: () => clock.now, ...overrides });
  const receipt = (verdict: ReceiptVerdict, badge = "scout") => {
    const id = receipts.add({ badge, owner: null, route: "GET /", amount: "1", verdict, at: clock.now, responseHash: "", tx: "" });
    return { id, badge, verdict };
  };
  return { clock, receipts, submit, incidents, receipt };
}

describe("incident desk", () => {
  it("files on the third failed handshake within ten minutes, once an hour", async () => {
    const { clock, submit, incidents, receipt } = desk();
    expect(await incidents.observe(receipt("BADGE_MISMATCH"))).toBeNull();
    expect(await incidents.observe(receipt("BAD_SIGNATURE"))).toBeNull();
    expect(await incidents.observe(receipt("ALLOW"))).toBeNull();
    expect(await incidents.observe(receipt("NOT_BOUND", "other"))).toBeNull();
    expect(await incidents.observe(receipt("NOT_BOUND"))).toMatchObject({ agent: 1, severity: 1, source: "auto" });
    for (let i = 0; i < 3; i++) expect(await incidents.observe(receipt("BADGE_MISMATCH"))).toBeNull();
    clock.now += 3600;
    for (let i = 0; i < 2; i++) await incidents.observe(receipt("BADGE_MISMATCH"));
    expect(await incidents.observe(receipt("BADGE_MISMATCH"))).not.toBeNull();
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("forgets failures older than ten minutes", async () => {
    const { clock, incidents, receipt } = desk();
    await incidents.observe(receipt("BADGE_MISMATCH"));
    await incidents.observe(receipt("BADGE_MISMATCH"));
    clock.now += 600;
    expect(await incidents.observe(receipt("BADGE_MISMATCH"))).toBeNull();
  });

  it("files a mandate breach at once, but never a pause", async () => {
    const { incidents, receipt } = desk();
    expect(await incidents.observe(receipt("PAUSED"))).toBeNull();
    expect(await incidents.observe(receipt("MANDATE_EXCEEDED"))).toMatchObject({ severity: 2, source: "auto" });
    expect(await incidents.observe(receipt("MANDATE_EXCEEDED"))).toBeNull();
  });

  it("stops at the hourly limit", async () => {
    const { submit, incidents, receipt } = desk({ maxPerHour: 1 });
    await incidents.observe(receipt("MANDATE_EXCEEDED"));
    await incidents.observe(receipt("MANDATE_EXCEEDED", "other"));
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("commits to the receipts it names", async () => {
    const { receipts, submit, incidents, receipt } = desk();
    const { id } = receipt("ALLOW");
    const incident = await incidents.file({ receiptIds: [id], severity: 3, reason: " resold our data " });
    expect(incident.evidenceHash).toBe(createHash("sha256").update(incident.evidence).digest("hex"));
    expect(JSON.parse(incident.evidence)).toMatchObject({ reason: "resold our data", receipts: [{ id, leaf: receiptLeaf(receipts.get(id)!) }] });
    expect(submit).toHaveBeenCalledWith(1, incident.evidenceHash, 3);
    expect(incidents.recent()).toEqual([incident]);
  });

  it("refuses what does not add up, without spending a fee", async () => {
    const { submit, incidents, receipt } = desk();
    const mine = receipt("ALLOW").id;
    const theirs = receipt("ALLOW", "other").id;
    for (const bad of [
      { receiptIds: [mine, theirs], severity: 1, reason: "x" },
      { receiptIds: [999], severity: 1, reason: "x" },
      { receiptIds: [], severity: 1, reason: "x" },
      { receiptIds: [mine], severity: 4, reason: "x" },
      { receiptIds: [mine], severity: 1, reason: "  " },
    ]) {
      await expect(incidents.file(bad)).rejects.toThrow(IncidentRefused);
    }
    expect(submit).not.toHaveBeenCalled();
  });

  it("can try again after the chain fails", async () => {
    const { submit, incidents, receipt } = desk();
    submit.mockRejectedValueOnce(new Error("node down"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await incidents.observe(receipt("MANDATE_EXCEEDED"))).toBeNull();
    expect(await incidents.observe(receipt("MANDATE_EXCEEDED"))).not.toBeNull();
  });
});
