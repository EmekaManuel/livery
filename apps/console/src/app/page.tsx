// The front page: what Livery does, and what the seller's gate has decided lately.
import Link from "next/link";
import { Stat, Tag } from "../components/parts.tsx";
import { Receipts } from "../components/receipts.tsx";
import { Refresh } from "../components/refresh.tsx";
import { sellerFeed } from "../lib/seller.ts";

export const dynamic = "force-dynamic";

const EXAMPLE = [
  "Signature matches this request",
  "Key is bound to an account",
  "Key backs the badge it presents",
  "Agent is active and not paused",
  "Price is inside the owner's mandate",
  "Payment comes from the agent's wallet",
];

const PROMISES = [
  ["The key must match the badge", "A caller signs each request. Presenting someone else's badge fails, and the Ledger contract can verify that proof itself."],
  ["The wallet needs two keys", "The agent holds one. A guard holds another and signs only what the owner's limits allow. A stolen agent key moves nothing alone."],
  ["The owner can recall it", "Pause, change the limits or revoke. The agent's next request is refused, and the owner pays no fee."],
] as const;

export default async function Overview() {
  const { receipts, incidents } = await sellerFeed();
  const allowed = receipts?.filter((r) => r.verdict === "ALLOW").length;

  return (
    <>
      <Refresh seconds={5} />
      <section className="hero">
        <div>
          <h1>
            Every agent <em>answers to someone.</em>
          </h1>
          <p className="lede">
            A gate for paid APIs. It checks that a calling agent holds the key behind its Concordium badge, keeps it inside its owner's spending
            limits, and lets the owner recall it.
          </p>
          <div className="row">
            <Link href="/agents" className="button large">
              Open my agents
            </Link>
            <Link href="/how-it-works" className="button quiet large">
              How it works →
            </Link>
          </div>
        </div>
        <div className="card" aria-label="Example of the gate's checks">
          <div className="bar">
            <span className="mono muted">GET /v1/market-brief</span>
            <span className="eyebrow">Example</span>
          </div>
          {EXAMPLE.map((check) => (
            <div className="check" key={check}>
              <span>{check}</span>
              <span className="mono pass-text">✓</span>
            </div>
          ))}
          <div className="figures">
            <div>
              <span className="eyebrow">Verdict</span>
              <Tag tone="pass">ALLOW</Tag>
            </div>
            <div>
              <span className="eyebrow">Paid</span>
              <b>0.10 test CCD</b>
            </div>
            <div>
              <span className="eyebrow">Impostor gets</span>
              <Tag tone="reject">BADGE_MISMATCH</Tag>
            </div>
          </div>
        </div>
      </section>

      <section className="columns">
        {PROMISES.map(([title, text]) => (
          <div key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </section>

      <section className="section">
        <div className="row spread">
          <h2>Live from the gate</h2>
          <Link href="/seller" className="small">
            Open the seller's view →
          </Link>
        </div>
        <div className="stats">
          <Stat label="Requests" value={receipts?.length ?? "—"} note="Signed attempts on record" />
          <Stat label="Served" value={allowed ?? "—"} tone="pass" note="Paid and answered" />
          <Stat label="Refused" value={receipts ? receipts.length - allowed! : "—"} tone="reject" note="Stopped at the gate" />
          <Stat label="Incidents" value={incidents?.length ?? "—"} tone="warn" note="Filed by this seller" />
        </div>
        <div className="card">
          {receipts?.length ? (
            <Receipts receipts={receipts.slice(0, 8)} />
          ) : (
            <p className="empty">
              {receipts ? "No requests yet. Send one with: pnpm --filter @livery/demo scout" : "The seller is not running. Start the demo with: pnpm demo"}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
