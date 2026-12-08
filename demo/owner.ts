// The owner from the command line: what the console does, for scripts and the demo. Acts on scout.
//   pnpm --filter @livery/demo owner agents | incidents | pause | resume
//   pnpm --filter @livery/demo owner revoke --yes      permanent
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  createOwnerDesk,
  createRegistry,
  ledgerCall,
  readIncidents,
  readMandate,
  resolveIncidentParameter,
  sendSponsoredData,
  sendSponsoredUpdate,
} from "@manuelofthenorth/livery-gate";
import { scoutBadge } from "./src/buyers.ts";
import { explorer, testnetNode } from "./src/chain.ts";
import { loadWallet } from "./src/wallet.ts";

const ROOT = resolve(import.meta.dirname, "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));
const wallet = (variable: string, file: string) => loadWallet(resolve(ROOT, process.env[variable] || `demo/.keys/${file}.export`));

const owner = wallet("OWNER_WALLET_EXPORT", "owner");
const sponsor = wallet("FACILITATOR_WALLET_EXPORT", "facilitator");
const node = testnetNode();
const registry = createRegistry({ url: process.env.MCP_URL });
const ledger = process.env.LEDGER_INDEX ? BigInt(process.env.LEDGER_INDEX) : undefined;
const desk = createOwnerDesk({
  owner: owner.account,
  registry,
  chain: {
    send: (call) => sendSponsoredUpdate(node, owner, sponsor, call),
    record: (data) => sendSponsoredData(node, owner, sponsor, data),
    ledger:
      ledger === undefined
        ? undefined
        : {
            index: ledger,
            incidents: () => readIncidents(node, ledger),
            resolveCall: (id, action) => ledgerCall(node, ledger, "resolveIncident", resolveIncidentParameter(id, action), owner.account),
          },
  },
});

async function scout() {
  const badge = await scoutBadge();
  const agent = (await desk.agents()).find((a) => a.badge === badge);
  if (!agent) throw new Error(`scout's badge ${badge} is not among this owner's agents`);
  return agent;
}

/** The registry service can trail finalization by a moment. */
async function until(check: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 15; attempt++) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 2000));
  }
  throw new Error("the registry did not show the change after 30s");
}

const command = process.argv[2] ?? "agents";
if (command === "agents") {
  for (const a of await desk.agents()) console.log(`agent ${a.tokenId}  ${a.badge}  ${a.status}${a.mandate?.paused ? " (paused)" : ""}`);
} else if (command === "incidents") {
  const agent = await scout();
  for (const i of (await desk.incidents([agent])).slice(0, 5)) {
    const what = i.offender ? `impersonation proven, signed by ${i.offender}` : `filed by ${i.reporter}`;
    console.log(`#${i.id}  severity ${i.severity}  ${i.resolution ?? "open"}  ${what}`);
  }
} else if (command === "pause" || command === "resume") {
  const agent = await scout();
  const paused = command === "pause";
  const tx = await desk.setPaused(agent.tokenId, paused);
  await until(async () => (await readMandate(registry, agent.tokenId))?.paused === paused);
  console.log(`scout ${paused ? "paused" : "resumed"}  ${explorer.transaction(tx)}`);
} else if (command === "revoke") {
  if (!process.argv.includes("--yes")) throw new Error("revoking is permanent: add --yes");
  const agent = await scout();
  const tx = await desk.revoke(agent.tokenId, "Recalled by its owner during the Livery demo.");
  await until(async () => !(await registry.call<{ active: boolean }>("is_active", { token_id: agent.tokenId })).active);
  console.log(`scout revoked  ${explorer.transaction(tx)}`);
} else {
  throw new Error(`unknown command "${command}"`);
}
process.exit(0);
