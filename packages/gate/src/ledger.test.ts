import { describe, expect, it } from "vitest";
import { anchorRootParameter, fileIncidentParameter, parseIncident, parseRootAnchored, proveImpersonationParameter, resolveIncidentParameter } from "./ledger.ts";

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

  it("serializes incidents as the contract reads them", () => {
    expect(fileIncidentParameter(1742, root, 2).toString("hex")).toBe(`ce06000000000000${root}02`);
    expect(resolveIncidentParameter(1, "Remediated").toString("hex")).toBe("010000000000000003");
  });

  // Incident 1 on testnet instance <13248,0>, as `getIncident` returned it on 4 Dec 2026.
  it("reads a proven incident from testnet", () => {
    const hex =
      "01ce060000000000004a0287a7f15d54656e3cffd3941b39558eeea413cd8a68db99fb2e19dbd2864b03c7a3006e5b7de4acb580b0fc81e64dd96d76b5b7159971ddec4b3e1c55a1abf00d6b8941a201000000010136b45c554f755d6367f2dbbafa80ca30e30166ca1f41e85bbf5f824fcde413";
    expect(parseIncident(1, hex)).toMatchObject({
      id: 1,
      agent: 1742,
      severity: 3,
      reporter: "4TfdTgBCV7C2EqnNLjdSrymYqGGJiFULupRNxbrLncE64T65Bx",
      resolution: null,
      offender: "2xHBMRDBaB4smU2iRZGc5suztTYo2Go4n25q2VwMtJRPjb7mK3",
    });
    expect(parseIncident(7, "00")).toBeNull();
  });

  it("reads a RootAnchored event and ignores other events", () => {
    const event = `000100000000000000${root}03000000${"cd".repeat(32)}`;
    expect(parseRootAnchored(event)).toEqual({ id: 1n, root, count: 3 });
    expect(parseRootAnchored(`01${event.slice(2)}`)).toBeNull();
  });
});
