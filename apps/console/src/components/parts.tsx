import type { Flash } from "../lib/flash.ts";
import { EXPLORER } from "../lib/server.ts";

export const short = (value: string) => (value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value);
export const when = (seconds: number) => `${new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export type Tone = "pass" | "reject" | "warn" | "muted";
const toneClass = (tone: Tone) => (tone === "muted" ? "muted" : `${tone}-text`);

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="head">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {children ? <p>{children}</p> : null}
    </div>
  );
}

export function Tag({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`tag ${toneClass(tone)}`}>{children}</span>;
}

export function Stat({ label, value, note, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: Tone }) {
  return (
    <div className="stat">
      <span className="eyebrow">{label}</span>
      <b className={tone ? toneClass(tone) : undefined}>{value}</b>
      {note ? <span className="small muted">{note}</span> : null}
    </div>
  );
}

export function Account({ address }: { address: string }) {
  return (
    <a className="mono" href={`${EXPLORER}/account/${address}`} target="_blank" rel="noreferrer" title={address}>
      {short(address)}
    </a>
  );
}

export function Tx({ hash }: { hash: string }) {
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  return (
    <a className="mono" href={`${EXPLORER}/transaction/${hash}`} target="_blank" rel="noreferrer">
      {hash.slice(0, 8)}… ↗
    </a>
  );
}

export function Notice({ flash }: { flash: Flash }) {
  if (flash.error) return <p className="notice reject-text" role="alert">{flash.error}</p>;
  if (!flash.ok) return null;
  return (
    <p className="notice pass-text" role="status">
      {flash.ok} {flash.tx ? <Tx hash={flash.tx} /> : null}
    </p>
  );
}
