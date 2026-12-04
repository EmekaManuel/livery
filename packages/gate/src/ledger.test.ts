import { describe, expect, it } from "vitest";
import { anchorRootParameter, parseRootAnchored, proveImpersonationParameter } from "./ledger.ts";

const root = "ab".repeat(32);

describe("ledger encoding", () => {
  it("serializes anchorRoot as the contract reads it", () => {
    expect(anchorRootParameter(root, 3).toString("hex")).toBe(`${root}03000000`);
    expect(() => anchorRootParameter("ab", 1)).toThrow();
  });

  it("serializes proveImpersonation as the contract reads it", () => {
    const evidence = {
      agent: 1742,
      key: { namespace: "ab", key_type: "ed25519", public_key_hex: "11".repeat(32) },
      message: new TextEncoder().encode("hi"),
      signature: "22".repeat(64),
      offender: "unused",
    };
    const text = (value: string) => Buffer.from(value).toString("hex");
    expect(proveImpersonationParameter(evidence).toString("hex")).toBe(
      `ce06000000000000` + `02000000${text("ab")}` + `07000000${text("ed25519")}` + `20000000${"11".repeat(32)}` + `0200${text("hi")}` + "22".repeat(64),
    );
    expect(() => proveImpersonationParameter({ ...evidence, signature: "22" })).toThrow();
  });

  it("reads a RootAnchored event and ignores other events", () => {
    const event = `000100000000000000${root}03000000${"cd".repeat(32)}`;
    expect(parseRootAnchored(event)).toEqual({ id: 1n, root, count: 3 });
    expect(parseRootAnchored(`01${event.slice(2)}`)).toBeNull();
  });
});
