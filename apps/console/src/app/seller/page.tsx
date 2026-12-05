// The seller's view: every signed attempt on a paid route as it happens, and filing incidents about them.
import type { IncidentRecord, Receipt } from "@livery/gate";
import { formatCcd } from "@livery/gate/console";
import { Notice, short, Tx, when } from "../../components/parts.tsx";
import { Refresh } from "../../components/refresh.tsx";
import { Submit } from "../../components/submit.tsx";
import type { Flash } from "../../lib/flash.ts";
import { SELLER_URL } from "../../lib/server.ts";
import { fileIncident } from "./actions.ts";

export const dynamic = "force-dynamic";

async function admin<T>(path: string): Promise<T[] | null> {
  try {
    const response = await fetch(`${SELLER_URL}/admin/${path}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.ok ? ((await response.json()) as T[]) : null;
  } catch {
    return null;
  }
}

export default async function Seller({ searchParams }: { searchParams: Promise<Flash> }) {
  const flash = await searchParams;
  const [receipts, incidents] = await Promise.all([admin<Receipt>("receipts"), admin<IncidentRecord>("incidents")]);

  return (
    <>
      <Refresh seconds={4} />
      <h1>Selling</h1>
      <p className="muted">Live from the gate at {SELLER_URL}</p>
      <Notice flash={flash} />
      {receipts === null ? <p className="reject-text">The seller is not answering. Start it with: pnpm --filter @livery/demo datadesk</p> : null}
      {receipts?.length === 0 ? <p>No requests yet.</p> : null}
      {receipts?.length ? (
        <form action={fileIncident}>
          <div className="card scroll">
            <table>
              <thead>
                <tr>
                  <th />
                  <th>#</th>
                  <th>Verdict</th>
                  <th>Route</th>
                  <th>CCD</th>
                  <th>Badge</th>
                  <th>Time</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <input type="checkbox" name="receipt" value={r.id} aria-label={`receipt ${r.id}`} />
                    </td>
                    <td className="mono">{r.id}</td>
                    <td>
                      <span className={`tag ${r.verdict === "ALLOW" ? "pass-text" : "reject-text"}`}>{r.verdict}</span>
                    </td>
                    <td className="mono">{r.route}</td>
                    <td className="mono">{formatCcd(BigInt(r.amount))}</td>
                    <td className="mono" title={r.badge}>{short(r.badge)}</td>
                    <td>{when(r.at)}</td>
                    <td>{r.tx ? <Tx hash={r.tx} /> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3>File an incident about the ticked receipts</h3>
            <div className="grid-form">
              <p className="row">
                <label>
                  Severity
                  <select name="severity" defaultValue="2">
                    <option value="1">1, minor</option>
                    <option value="2">2</option>
                    <option value="3">3, serious</option>
                  </select>
                </label>
                <label style={{ flex: 1 }}>
                  What happened
                  <input name="reason" maxLength={500} required />
                </label>
              </p>
              <Submit>File incident</Submit>
            </div>
          </div>
        </form>
      ) : null}

      <h2>Filed by this seller</h2>
      {incidents?.length ? (
        <div className="card scroll">
          <table>
            <thead>
              <tr>
                <th>Agent</th>
                <th>Severity</th>
                <th>How</th>
                <th>Reason</th>
                <th>Time</th>
                <th>Ledger</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <tr key={i.id}>
                  <td className="mono">{i.agent}</td>
                  <td className="mono">{i.severity}</td>
                  <td>{i.source === "auto" ? "automatic" : "by hand"}</td>
                  <td>{i.reason}</td>
                  <td>{when(i.at)}</td>
                  <td>
                    <Tx hash={i.tx} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Nothing filed.</p>
      )}
    </>
  );
}
