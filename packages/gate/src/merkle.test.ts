import { describe, expect, it } from "vitest";
import { leafHash, merkleProof, merkleRoot, verifyProof } from "./merkle.ts";

describe("merkle", () => {
  it("proves every leaf of trees of different shapes", () => {
    for (let size = 1; size <= 9; size++) {
      const leaves = Array.from({ length: size }, (_, i) => leafHash(`receipt ${i}`));
      const root = merkleRoot(leaves);
      leaves.forEach((leaf, i) => expect(verifyProof(leaf, merkleProof(leaves, i), root)).toBe(true));
    }
  });

  it("rejects a leaf that was not in the batch", () => {
    const leaves = ["a", "b", "c"].map(leafHash);
    expect(verifyProof(leafHash("d"), merkleProof(leaves, 0), merkleRoot(leaves))).toBe(false);
  });

  it("does not accept an inner node as a leaf", () => {
    const [a, b] = [leafHash("a"), leafHash("b")];
    expect(merkleRoot([merkleRoot([a, b])])).not.toBe(leafHash(a + b));
  });

  it("changes the root when order changes", () => {
    const [a, b] = [leafHash("a"), leafHash("b")];
    expect(merkleRoot([a, b])).not.toBe(merkleRoot([b, a]));
  });
});
