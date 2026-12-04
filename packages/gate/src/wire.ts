// A leashed wallet's payment as it travels between the agent, its guard and the facilitator.
import { getSignature, Transaction, type AccountSigner, type AccountTransactionSignature } from "@concordium/web-sdk";

/** Positions of the three keys in a leashed wallet, which needs any two of them. */
export const LEASH_KEYS = { agent: 0, guard: 1, owner: 2 } as const;
export const LEASH_THRESHOLD = 2;

/** One key of a leashed wallet, signing for its own position. */
export function leashSigner(position: number, signKeyHex: string): AccountSigner {
  return {
    getSignatureCount: () => 1n,
    sign: async (digest) => ({ 0: { [position]: Buffer.from(await getSignature(digest, signKeyHex)).toString("hex") } }),
  };
}

const signAs = (signature: AccountTransactionSignature, count: number): AccountSigner => ({
  getSignatureCount: () => BigInt(count),
  sign: async () => signature,
});

/** A copy of the unsigned transaction carrying these signatures, keyed by key position. */
export function withSignatures(wire: unknown, signatures: Record<number, string>): Promise<Transaction.Signable> {
  return Transaction.sign(fromWire(wire), signAs({ 0: signatures }, Object.keys(signatures).length));
}

/** Signs the unsigned transaction with one key and returns just that signature. */
export async function signatureFor(wire: unknown, position: number, signKeyHex: string): Promise<string> {
  const signed = await Transaction.sign(fromWire(wire), leashSigner(position, signKeyHex));
  if (signed.version !== 1) throw new Error("only sponsored (V1) transactions are signed here");
  const signature = (signed.signatures.sender as AccountTransactionSignature)[0]?.[position];
  if (!signature) throw new Error("no signature was produced");
  return signature;
}

/** Plain JSON, with the SDK's bigints turned into numbers as x402 expects. */
export function toWire(signable: Transaction.Signable): unknown {
  return JSON.parse(JSON.stringify(Transaction.toJSON(signable), (_key, value: unknown) => (typeof value === "bigint" ? Number(value) : value)));
}

/** A fresh copy, so signing it never changes anyone else's. */
export function fromWire(wire: unknown): Transaction.Signable {
  return Transaction.signableFromJSON(structuredClone(wire) as never);
}
