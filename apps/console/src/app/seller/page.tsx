// The seller's view: every signed attempt on a paid route as it happens, and filing incidents about them.
import type { Metadata } from "next";
import { Notice, PageHead, Stat, Tag, Tx, when } from "../../components/parts.tsx";
import { Receipts } from "../../components/receipts.tsx";
import { Refresh } from "../../components/refresh.tsx";
import { Submit } from "../../components/submit.tsx";
import type { Flash } from "../../lib/flash.ts";
import { sellerFeed } from "../../lib/seller.ts";
import { SELLER_URL } from "../../lib/server.ts";
import { fileIncident } from "./actions.ts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Selling" };

export default async function Seller({ searchParams }: { searchParams: Promise<Flash> }) {
  const flash = await searchParams;
  const { receipts, incidents } = await sellerFeed();
  const allowed = receipts?.filter((r) => r.verdict === "ALLOW").length;

  return (
    <>
      <Refresh seconds={4} />
      <PageHead eyebrow="Seller" title="Selling">
        Live from the gate at <span className="mono">{SELLER_URL}</span>. Every verdict becomes a receipt, anchored on chain.
      </PageHead>
      <Notice flash={flash} />
      <div className="stats">
        <Stat label="Requests" value={receipts?.length ?? "—"} />
        <Stat label="Served" value={allowed ?? "—"} tone="pass" />
        <Stat label="Refused" value={receipts ? receipts.length - allowed! : "—"} tone="reject" />
        <Stat label="Incidents filed" value={incidents?.length ?? "—"} tone="warn" />
      </div>

      <section className="section">
        <h2>Verdicts</h2>
        <form action={fileIncident} className="stack">
          <div className="card">
            {receipts?.length ? (
              <Receipts receipts={receipts} pick />
            ) : (
              <p className="empty">{receipts ? "No requests yet." : "The seller is not answering. Start it with: pnpm --filter @livery/demo datadesk"}</p>
            )}
          </div>
          {receipts?.length ? (
            <div className="card pad stack">
              <h3>File an incident about the ticked receipts</h3>
              <div className="fields">
                <label>
                  Severity
                  <select name="severity" defaultValue="2">
                    <option value="1">1, minor</option>
                    <option value="2">2</option>
                    <option value="3">3, serious</option>
                  </select>
                </label>
                <label className="wide">
                  What happened
                  <input name="reason" maxLength={500} required />
                </label>
              </div>
              <div>
                <Submit>File incident</Submit>
              </div>
            </div>
          ) : null}
        </form>
      </section>

      <section className="section">
        <h2>Filed by this seller</h2>
        <div className="card">
          {incidents?.length ? (
            <div className="scroll">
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
                      <td>
                        <Tag tone={i.severity === 3 ? "reject" : "warn"}>{i.severity} of 3</Tag>
                      </td>
                      <td className="muted">{i.source === "auto" ? "automatic" : "by hand"}</td>
                      <td className="wraps">{i.reason}</td>
                      <td className="muted">{when(i.at)}</td>
                      <td>
                        <Tx hash={i.tx} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Nothing filed.</p>
          )}
        </div>
      </section>
    </>
  );
}
