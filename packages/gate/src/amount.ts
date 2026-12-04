/** CCD amounts as exact integers of microCCD. */
export function toMicroCcd(ccd: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(ccd);
  if (!match) throw new Error(`not a CCD amount: "${ccd}"`);
  return BigInt(match[1]!) * 1_000_000n + BigInt((match[2] ?? "").padEnd(6, "0"));
}

export function formatCcd(micro: bigint): string {
  const fraction = (micro % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${micro / 1_000_000n}.${fraction}`;
}
