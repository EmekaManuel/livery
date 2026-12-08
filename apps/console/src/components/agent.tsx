import type { LedgerIncident, OwnerAgent } from "@manuelofthenorth/livery-gate/console";
import { resolveIncident, revoke, saveMandate, setPaused, signNote } from "../app/agents/actions.ts";
import { Account, Tag, when, type Tone } from "./parts.tsx";
import { Submit } from "./submit.tsx";

export function Agent({ agent, balance }: { agent: OwnerAgent; balance?: string }) {
  const active = agent.status === "Active";
  const mandate = agent.mandate;
  const [tone, state]: [Tone, string] = !active ? ["reject", agent.status.toUpperCase()] : mandate?.paused ? ["warn", "PAUSED"] : ["pass", "ACTIVE"];
  const id = <input type="hidden" name="tokenId" value={agent.tokenId} />;

  return (
    <article className="card">
      <div className="bar">
        <div className="row">
          <h3>Agent {agent.tokenId}</h3>
          <Tag tone={tone}>
            <span className="dot" /> {state}
          </Tag>
        </div>
        {active && mandate ? (
          <form action={setPaused}>
            {id}
            <input type="hidden" name="paused" value={String(!mandate.paused)} />
            <Submit tone="quiet">{mandate.paused ? "Resume agent" : "Pause agent"}</Submit>
          </form>
        ) : null}
      </div>
      <div className="pad stack">
        <div>
          <span className="eyebrow">Badge</span>
          <p className="mono">{agent.badge}</p>
        </div>
        <p className="muted small">
          {agent.wallet ? (
            <>
              {active ? "Pays from" : "Wallet still on record:"} <Account address={agent.wallet} />, holding {balance ?? "?"} test CCD
            </>
          ) : (
            "No wallet registered"
          )}
        </p>
      </div>
      {active && mandate ? (
        <div className="figures">
          <div>
            <span className="eyebrow">Per call</span>
            <b>{mandate.maxPerCall} CCD</b>
          </div>
          <div>
            <span className="eyebrow">Per day</span>
            <b>{mandate.maxPerDay} CCD</b>
          </div>
          <div>
            <span className="eyebrow">Valid until</span>
            <b>{mandate.expires}</b>
          </div>
        </div>
      ) : null}
      {active ? (
        <div className="divide" style={{ borderTop: "1px solid var(--line)" }}>
          <details>
            <summary>Edit mandate</summary>
            <form action={saveMandate} className="pad fields" key={JSON.stringify(mandate)}>
              {id}
              <input type="hidden" name="paused" value={String(mandate?.paused ?? false)} />
              <label>
                Most per call (CCD)
                <input name="maxPerCall" defaultValue={mandate?.maxPerCall} required inputMode="decimal" />
              </label>
              <label>
                Most per day (CCD)
                <input name="maxPerDay" defaultValue={mandate?.maxPerDay} required inputMode="decimal" />
              </label>
              <label>
                Valid until
                <input name="expires" type="date" defaultValue={mandate?.expires} required />
              </label>
              <label className="wide">
                Sellers it may buy from
                <input name="allow" defaultValue={mandate?.allow.join(", ")} />
              </label>
              <label className="wide">
                Accounts its wallet may pay (the guard signs for no others)
                <input name="payTo" className="mono" defaultValue={mandate?.payTo?.join(", ")} />
              </label>
              <div>
                <Submit>Save mandate</Submit>
              </div>
            </form>
          </details>
          <details>
            <summary className="reject-text">Revoke this agent</summary>
            <div className="pad stack">
              <p className="muted small">
                Permanent. The badge is retired and its key is unlinked. To use the agent again you register it anew, with a new badge.
              </p>
              <form action={revoke} className="fields">
                {id}
                <label>
                  Reason (public)
                  <input name="reason" maxLength={200} />
                </label>
                <label>
                  Type “revoke” to confirm
                  <input name="confirm" autoComplete="off" required />
                </label>
                <div>
                  <Submit tone="reject">Revoke permanently</Submit>
                </div>
              </form>
            </div>
          </details>
        </div>
      ) : null}
    </article>
  );
}

export function Incident({ incident }: { incident: LedgerIncident }) {
  const proven = incident.offender !== null;
  return (
    <article className="card">
      <div className="bar">
        <div className="row">
          <span className="mono muted">#{incident.id}</span>
          <h3>{proven ? "Someone impersonated your agent" : `Filed against agent ${incident.agent}`}</h3>
        </div>
        <div className="row">
          {proven ? <Tag tone="reject">PROVEN ON CHAIN</Tag> : null}
          <Tag tone={incident.resolution ? "muted" : "warn"}>{incident.resolution?.toUpperCase() ?? "OPEN"}</Tag>
        </div>
      </div>
      <div className="pad stack">
        <p>
          {proven ? (
            <>
              The contract checked this itself. The signing key belongs to <Account address={incident.offender!} />.
            </>
          ) : (
            "This is the reporter's claim. Ask them for the evidence whose hash is below."
          )}
        </p>
        <p className="muted small">
          Agent {incident.agent} · severity {incident.severity} of 3 · {when(incident.filedAt)} · reported by <Account address={incident.reporter} />
        </p>
        <p className="mono muted small">evidence sha256 {incident.evidenceHash}</p>
      </div>
      <details style={{ borderTop: "1px solid var(--line)" }}>
        <summary>Respond</summary>
        <div className="pad stack">
          {incident.resolution ? null : (
            <form action={resolveIncident} className="row">
              <input type="hidden" name="id" value={incident.id} />
              <Submit tone="quiet" name="action" value="Dismissed">
                Dismiss
              </Submit>
              <Submit tone="quiet" name="action" value="Remediated">
                Mark remediated
              </Submit>
            </form>
          )}
          <form action={signNote} className="fields">
            <input type="hidden" name="id" value={incident.id} />
            <label className="wide">
              Public note, signed with your account
              <input name="note" maxLength={200} required />
            </label>
            <div>
              <Submit tone="quiet">Sign note</Submit>
            </div>
          </form>
        </div>
      </details>
    </article>
  );
}
