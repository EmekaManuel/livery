// The owner's view: every agent they answer for, what it may spend, and what has been said about it.
import type { LedgerIncident, OwnerAgent } from "@livery/gate/console";
import { Account, Notice, when } from "../components/parts.tsx";
import { Submit } from "../components/submit.tsx";
import type { Flash } from "../lib/flash.ts";
import { balanceCcd, ledgerIndex, ownerDesk } from "../lib/server.ts";
import { resolveIncident, revoke, saveMandate, setPaused, signNote } from "./actions.ts";

export const dynamic = "force-dynamic";

export default async function Owner({ searchParams }: { searchParams: Promise<Flash> }) {
  const flash = await searchParams;
  const desk = ownerDesk();
  const agents = await desk.agents();
  const incidents = await desk.incidents(agents).catch((error: unknown) => {
    console.error(error);
    return null;
  });
  const balances = new Map(
    await Promise.all(agents.flatMap((a) => (a.wallet ? [balanceCcd(a.wallet).then((b) => [a.wallet!, b] as const)] : []))),
  );

  return (
    <>
      <h1>My agents</h1>
      <p className="muted">
        Owner <Account address={desk.owner} />
      </p>
      <Notice flash={flash} />
      {agents.length === 0 ? <p>You have no registered agents.</p> : null}
      {agents.map((agent) => (
        <Agent key={agent.tokenId} agent={agent} balance={agent.wallet ? balances.get(agent.wallet) : undefined} />
      ))}

      <h2>Incidents</h2>
      {ledgerIndex === undefined ? <p className="muted">Set LEDGER_INDEX to read incidents.</p> : null}
      {incidents === null ? <p className="reject-text">The Ledger could not be read.</p> : null}
      {incidents?.length === 0 && ledgerIndex !== undefined ? <p>No incidents about your agents.</p> : null}
      {incidents?.map((incident) => <Incident key={incident.id} incident={incident} />)}
    </>
  );
}

function Agent({ agent, balance }: { agent: OwnerAgent; balance?: string }) {
  const active = agent.status === "Active";
  const mandate = agent.mandate;
  const [tone, state] = !active ? ["reject-text", agent.status.toUpperCase()] : mandate?.paused ? ["warn-text", "PAUSED"] : ["pass-text", "ACTIVE"];
  const id = <input type="hidden" name="tokenId" value={agent.tokenId} />;

  return (
    <section className="card">
      <div className="row spread">
        <h3>Agent {agent.tokenId}</h3>
        <span className={`tag ${tone}`}>{state}</span>
      </div>
      <p className="mono">{agent.badge}</p>
      <p className="muted">
        {agent.wallet ? (
          <>
            {active ? "Pays from" : "Wallet still on record:"} <Account address={agent.wallet} />, holding {balance ?? "?"} test CCD
          </>
        ) : (
          "No wallet registered"
        )}
      </p>
      {active ? (
        <>
          <form action={saveMandate} className="grid" key={JSON.stringify(mandate)}>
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
          <div className="row spread">
            {mandate ? (
              <form action={setPaused}>
                {id}
                <input type="hidden" name="paused" value={String(!mandate.paused)} />
                <p>
                  <Submit tone="quiet">{mandate.paused ? "Resume agent" : "Pause agent"}</Submit>
                </p>
              </form>
            ) : null}
          </div>
          <details>
            <summary className="reject-text">Revoke this agent</summary>
            <p className="muted">
              Permanent. The badge is retired and its key and wallet are unlinked. To use the agent again you register it anew, with a new badge.
            </p>
            <form action={revoke} className="grid">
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
          </details>
        </>
      ) : null}
    </section>
  );
}

function Incident({ incident }: { incident: LedgerIncident }) {
  const proven = incident.offender !== null;
  return (
    <section className="card">
      <div className="row spread">
        <h3>
          #{incident.id} {proven ? "Someone impersonated your agent" : `Filed against agent ${incident.agent}`}
        </h3>
        <span className={`tag ${incident.resolution ? "muted" : "warn-text"}`}>{incident.resolution?.toUpperCase() ?? "OPEN"}</span>
      </div>
      <p className="muted">
        Agent {incident.agent}, severity {incident.severity} of 3, {when(incident.filedAt)}, reported by <Account address={incident.reporter} />
      </p>
      <p>
        {proven ? (
          <>
            The contract checked this itself. The signing key belongs to <Account address={incident.offender!} />.
          </>
        ) : (
          "This is the reporter's claim. Ask them for the evidence whose hash is below."
        )}
      </p>
      <p className="mono muted">evidence sha256 {incident.evidenceHash}</p>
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
      <form action={signNote} className="grid">
        <input type="hidden" name="id" value={incident.id} />
        <label className="wide">
          Public note, signed with your account
          <input name="note" maxLength={200} required />
        </label>
        <div>
          <Submit tone="quiet">Sign note</Submit>
        </div>
      </form>
    </section>
  );
}
