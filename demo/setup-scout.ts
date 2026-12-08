// Flow 1, owner setup for the demo agent "scout". Safe to re-run: finished steps are skipped.
//   pnpm --filter @livery/demo setup-scout            dry run (simulates the next step)
//   pnpm --filter @livery/demo setup-scout --submit   signs with the owner wallet and submits
//   add --card to stop once the Agent Card file is written, before anything fetches its URL
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRegistry, decodeMandate, encodeMandate, MANDATE_KEY, type Mandate } from "@manuelofthenorth/livery-gate";
import { buildBinding } from "./src/bind.ts";
import { describeReason, explorer, simulate, submit, testnetNode, type BuiltCall } from "./src/chain.ts";
import { loadOrCreateAgentKey } from "./src/keys.ts";
import { GUARD_FILE, leashedConsent, SCOUT_WALLET, type GuardFile } from "./src/leash.ts";
import { readJson, writeSecretJson } from "./src/state.ts";
import { loadWallet, loadWalletKey } from "./src/wallet.ts";

const ROOT = resolve(import.meta.dirname, "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));

const CIS8 = { index: Number(process.env.CIS8_INDEX ?? 12801), subindex: 0 };
const CIS8004_INDEX = Number(process.env.CIS8004_INDEX ?? 12802);
const submitting = process.argv.includes("--submit");
const MANDATE: Mandate = {
  maxPerCall: "0.50",
  maxPerDay: "5.00",
  allow: ["api.datadesk.dev"],
  // The only account scout's guard will co-sign a payment to.
  payTo: [loadWallet(resolve(ROOT, process.env.SELLER_WALLET_EXPORT || "demo/.keys/datadesk.export")).account],
  expires: "2026-12-31",
  paused: false,
};

interface Agent {
  token_id_u64: number;
  token_address: string;
  owner_account: string;
  agent_uri: string | null;
  status: string;
}
interface Binding {
  owner: string;
  status: string;
}

function loadOwner() {
  const walletPath = process.env.OWNER_WALLET_EXPORT;
  if (!walletPath) {
    const account = process.env.OWNER_ACCOUNT;
    if (submitting || !account) {
      throw new Error("Set OWNER_WALLET_EXPORT in .env (or OWNER_ACCOUNT for a dry run). See .env.example.");
    }
    return { account, signer: undefined };
  }
  return loadWallet(resolve(ROOT, walletPath));
}

const registry = createRegistry({ url: process.env.MCP_URL });
const node = testnetNode();
const owner = loadOwner();
const scoutWallet = loadWallet(resolve(ROOT, process.env.SCOUT_WALLET_EXPORT || "demo/.keys/scout-wallet.export"));
const key = loadOrCreateAgentKey(resolve(ROOT, "demo/.keys/scout.json"));
const externalReference = { contract_address: CIS8, kind: "Cis8", key: key.externalKey };

const binding = () => registry.call<Binding | null>("owner_of_key", { external_key: key.externalKey });
const lookup = () => registry.call<Agent | null>("agent_by_external_reference", { external_reference: externalReference });

/** Submits the call, or only simulates it and stops the run. */
async function apply(built: BuiltCall) {
  if (!submitting || !owner.signer) {
    const result = await simulate(node, built);
    console.log(
      result.tag === "success"
        ? "  dry run: the node accepts this call. Re-run with --submit to send it."
        : `  dry run: the node REJECTS this call (${describeReason(result.reason)})`,
    );
    process.exit(result.tag === "success" ? 0 : 1);
  }
  console.log(`  tx ${explorer.transaction(await submit(node, owner.signer, built))}`);
}

/** The registry service can trail finalization by a moment. */
async function eventually<T>(read: () => Promise<T | null>): Promise<T> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const value = await read();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 2000));
  }
  throw new Error("the registry did not show the change after 30s; re-run to continue");
}

console.log(`owner   ${owner.account}\nscout   ${key.address} (Solana devnet key)\n`);

console.log("1. Bind scout's key to the owner account in CIS-8");
let bound = await binding();
if (!bound) {
  await apply(await buildBinding(registry, key, owner.account));
  bound = await eventually(binding);
}
if (bound.owner !== owner.account || bound.status !== "Active") {
  throw new Error(`scout's key is ${bound.status} under ${bound.owner}, not this owner`);
}
console.log("  bound");

console.log("2. Register scout in CIS-8004 with that binding as external_reference");
let agent = await lookup();
if (!agent) {
  await apply(await registry.call<BuiltCall>("build_register", { external_reference: externalReference, sender: owner.account }));
  agent = await eventually(lookup);
}
console.log(`  token_id ${agent.token_id_u64}, badge ${agent.token_address}`);
// Registering again after a revocation gives scout a new token, which its guard has to follow.
const guardFile = readJson<GuardFile>(GUARD_FILE);
if (guardFile && guardFile.tokenId !== agent.token_id_u64 && submitting) {
  writeSecretJson(GUARD_FILE, { ...guardFile, tokenId: agent.token_id_u64 });
  console.log("  guard key file updated; restart the guard");
}

console.log("3. Publish the Agent Card and pin its hash");
const cardUrl = process.env.AGENT_CARD_URL;
if (!cardUrl) {
  console.log("  waiting: set AGENT_CARD_URL in .env to the public URL the card will be served from, then re-run.");
  process.exit(2);
}
const card = await registry.call<{ agent_card_json: string; metadata_hash_hex: string }>("build_agent_card", {
  name: "scout",
  description: "Livery demo buyer agent. Pays for services over x402.",
  agent_uri: cardUrl,
  owner_account: owner.account,
  agent_wallet: scoutWallet.account,
  token_id: agent.token_id_u64,
  external_reference: { kind: "Cis8", namespace: key.externalKey.namespace, identifier: key.address },
});
const cardFile = resolve(ROOT, "demo/out/agent-card.json");
mkdirSync(resolve(cardFile, ".."), { recursive: true });
writeFileSync(cardFile, card.agent_card_json);
// Hosts cache what they are first asked for, so the quickstart uploads the card before anyone reads the URL.
if (process.argv.includes("--card")) {
  console.log(`  card written to ${cardFile}`);
  process.exit(0);
}

const served = await fetch(cardUrl, { signal: AbortSignal.timeout(20_000) });
const servedHash = served.ok ? createHash("sha256").update(Buffer.from(await served.arrayBuffer())).digest("hex") : null;
if (servedHash !== card.metadata_hash_hex) {
  console.log(`  waiting: host ${cardFile} byte for byte at ${cardUrl}, then re-run.`);
  process.exit(2);
}
const verify = () => registry.call<{ match: boolean | null; on_chain_uri: string | null }>("verify_agent_card", { token_id: agent.token_id_u64 });
const verdict = await verify();
if (verdict.match !== true || verdict.on_chain_uri !== cardUrl) {
  await apply(
    await registry.call<BuiltCall>("build_set_agent_uri", {
      token_id: agent.token_id_u64,
      agent_uri: cardUrl,
      metadata_hash_hex: card.metadata_hash_hex,
      sender: owner.account,
    }),
  );
  await eventually(async () => ((await verify()).match === true ? true : null));
}
console.log("  card pinned and matching");

console.log(`4. Set the mandate in metadata under ${MANDATE_KEY}`);
const wanted = encodeMandate(MANDATE);
const stored = () => registry.call<{ value_hex: string } | null>("get_metadata", { token_id: agent.token_id_u64, key: MANDATE_KEY });
if ((await stored())?.value_hex !== wanted) {
  await apply(
    await registry.call<BuiltCall>("build_set_metadata", {
      token_id: agent.token_id_u64,
      key: MANDATE_KEY,
      value_hex: wanted,
      sender: owner.account,
    }),
  );
  await eventually(async () => ((await stored())?.value_hex === wanted ? true : null));
}
console.log(`  ${JSON.stringify(decodeMandate(wanted))}`);

console.log("5. Register scout's own wallet, the only account it may pay from");
const registered = () => registry.call<{ agent_wallet: string | null }>("get_agent_wallet", { token_id: agent.token_id_u64 });
if ((await registered()).agent_wallet !== scoutWallet.account) {
  const deadline = Date.now() + 10 * 60_000;
  const wanted = { token_id: agent.token_id_u64, new_wallet: scoutWallet.account, deadline_unix_ms: deadline };
  // The wallet signs to say it agrees to act for this agent; the owner submits.
  const canonical = await registry.call<{ bytes_hex: string }>("set_agent_wallet_canonical_bytes", wanted);
  let signatureHex: string | undefined;
  if (guardFile) {
    signatureHex = await leashedConsent(canonical.bytes_hex, loadWalletKey(SCOUT_WALLET()).signKey, guardFile.signKey);
  } else {
    signatureHex = (await scoutWallet.signer.sign(Uint8Array.from(Buffer.from(canonical.bytes_hex, "hex")).buffer))[0]?.[0];
  }
  if (!signatureHex) throw new Error("the wallet did not sign");
  await apply(await registry.call<BuiltCall>("build_set_agent_wallet", { ...wanted, signature_hex: signatureHex, sender: owner.account }));
  await eventually(async () => ((await registered()).agent_wallet === scoutWallet.account ? true : null));
}
console.log(`  ${scoutWallet.account}`);

const status = await registry.call<{ active: boolean; status: string }>("is_active", { token_id: agent.token_id_u64 });
console.log(`\nscout is ${status.status}; key bound to ${bound.owner}`);
console.log(`owner     ${explorer.account(owner.account)}`);
console.log(`CIS-8004  ${explorer.contract(CIS8004_INDEX)}`);
console.log(`CIS-8     ${explorer.contract(CIS8.index)}`);
process.exit(status.active ? 0 : 1);
