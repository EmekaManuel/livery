import type { Impersonation } from "./verify.ts";

export interface ProofReporterOptions {
  /** Files the proof on chain and returns the transaction hash. */
  submit: (evidence: Impersonation) => Promise<string>;
  onFiled?: (evidence: Impersonation, tx: string) => void;
  /** Most proofs filed in an hour, since each one costs the seller a fee. */
  maxPerHour?: number;
  /** Unix time in seconds. */
  now?: () => number;
}

const HOUR = 3600;

/**
 * Puts impersonations on chain, in the background. One proof per key and agent each hour,
 * so repeating the offence cannot run up the seller's fees.
 */
export function createProofReporter(options: ProofReporterOptions) {
  const clock = options.now ?? (() => Math.floor(Date.now() / 1000));
  const recent = new Map<string, number>();

  async function file(evidence: Impersonation): Promise<string | null> {
    const now = clock();
    for (const [id, at] of recent) if (now - at >= HOUR) recent.delete(id);
    const id = `${evidence.key.public_key_hex}:${evidence.agent}`;
    if (recent.has(id) || recent.size >= (options.maxPerHour ?? 20)) return null;
    recent.set(id, now);
    try {
      const tx = await options.submit(evidence);
      options.onFiled?.(evidence, tx);
      return tx;
    } catch (error) {
      recent.delete(id);
      console.error("livery: could not file the impersonation proof", error);
      return null;
    }
  }

  return { file, report: (evidence: Impersonation) => void file(evidence) };
}
