import { createHash } from "node:crypto";

const sha256 = (...parts: Uint8Array[]) => parts.reduce((h, p) => h.update(p), createHash("sha256")).digest();
const LEAF = Uint8Array.of(0);
const NODE = Uint8Array.of(1);

export interface ProofStep {
  side: "left" | "right";
  hash: string;
}

// Leaves and inner nodes are prefixed differently so one cannot be passed off as the other.
export const leafHash = (data: string) => sha256(LEAF, Buffer.from(data)).toString("hex");
const parent = (left: string, right: string) => sha256(NODE, Buffer.from(left, "hex"), Buffer.from(right, "hex")).toString("hex");

function levelUp(level: string[]) {
  const next: string[] = [];
  // An unpaired last node moves up unchanged.
  for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? parent(level[i]!, level[i + 1]!) : level[i]!);
  return next;
}

export function merkleRoot(leaves: string[]): string {
  if (!leaves.length) throw new Error("no leaves");
  let level = leaves;
  while (level.length > 1) level = levelUp(level);
  return level[0]!;
}

export function merkleProof(leaves: string[], index: number): ProofStep[] {
  if (index < 0 || index >= leaves.length) throw new Error("leaf index out of range");
  const proof: ProofStep[] = [];
  for (let level = leaves, i = index; level.length > 1; level = levelUp(level), i >>= 1) {
    const sibling = level[i ^ 1];
    if (sibling !== undefined) proof.push({ side: i % 2 ? "left" : "right", hash: sibling });
  }
  return proof;
}

export function verifyProof(leaf: string, proof: ProofStep[], root: string): boolean {
  return proof.reduce((h, step) => (step.side === "left" ? parent(step.hash, h) : parent(h, step.hash)), leaf) === root;
}
