import type { Flash } from "../lib/flash.ts";
import { EXPLORER } from "../lib/server.ts";

export const short = (value: string) => (value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value);
export const when = (seconds: number) => `${new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;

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
      {hash.slice(0, 8)}…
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
