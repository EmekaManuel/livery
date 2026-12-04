import { describe, expect, it } from "vitest";
import { anchorRootParameter, parseRootAnchored } from "./ledger.ts";

const root = "ab".repeat(32);

describe("ledger encoding", () => {
  it("serializes anchorRoot as the contract reads it", () => {
    expect(anchorRootParameter(root, 3).toString("hex")).toBe(`${root}03000000`);
    expect(() => anchorRootParameter("ab", 1)).toThrow();
  });

  it("reads a RootAnchored event and ignores other events", () => {
    const event = `000100000000000000${root}03000000${"cd".repeat(32)}`;
    expect(parseRootAnchored(event)).toEqual({ id: 1n, root, count: 3 });
    expect(parseRootAnchored(`01${event.slice(2)}`)).toBeNull();
  });
});
