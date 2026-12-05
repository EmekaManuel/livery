// The owner's view: every agent they answer for, what it may spend, and what has been said about it.
import type { Metadata } from "next";
import { Agent, Incident } from "../../components/agent.tsx";
import { Account, Notice, PageHead, Stat } from "../../components/parts.tsx";
import type { Flash } from "../../lib/flash.ts";
import { balanceCcd, ledgerIndex, ownerDesk } from "../../lib/server.ts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My agents" };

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
  const active = agents.filter((a) => a.status === "Active");
  const read = ledgerIndex !== undefined && incidents !== null;

  return (
    <>
      <PageHead eyebrow="Owner" title="My agents">
        Signed in as <Account address={desk.owner} />. Changes are sponsored transactions: you pay no fee.
      </PageHead>
      <Notice flash={flash} />
      <div className="stats">
        <Stat label="Agents" value={agents.length} note="Registered to you" />
        <Stat label="Active" value={active.length} tone="pass" note={`${active.filter((a) => a.mandate?.paused).length} paused`} />
        <Stat label="Open incidents" value={read ? incidents.filter((i) => !i.resolution).length : "—"} tone="warn" note="Awaiting your answer" />
        <Stat label="Proven on chain" value={read ? incidents.filter((i) => i.offender).length : "—"} tone="reject" note="Impersonations" />
      </div>

      <section className="section">
        <h2>Agents</h2>
        {agents.length === 0 ? <p className="card empty">You have no registered agents.</p> : null}
        {[...active, ...agents.filter((a) => a.status !== "Active")].map((agent) => (
          <Agent key={agent.tokenId} agent={agent} balance={agent.wallet ? balances.get(agent.wallet) : undefined} />
        ))}
      </section>

      <section className="section">
        <h2>Incidents</h2>
        {ledgerIndex === undefined ? <p className="card empty">Set LEDGER_INDEX to read incidents.</p> : null}
        {incidents === null ? <p className="card empty reject-text">The Ledger could not be read.</p> : null}
        {incidents?.length === 0 && ledgerIndex !== undefined ? <p className="card empty">No incidents about your agents.</p> : null}
        {incidents?.map((incident) => <Incident key={incident.id} incident={incident} />)}
      </section>
    </>
  );
}
