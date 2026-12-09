// atlas: a second agent whose key is an Ethereum (secp256k1) key, registered the same way as scout.
// Shows that Livery takes the key an agent already has, Ethereum as well as Solana. Safe to re-run.
//   pnpm --filter @livery/demo setup-atlas            dry run (simulates the next step)
//   pnpm --filter @livery/demo setup-atlas --submit   signs with the owner wallet and submits
// The Agent Card is served from an unlisted GitHub gist (needs `gh auth login`), or set ATLAS_CARD_URL.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRegistry, decodeMandate, encodeMandate, MANDATE_KEY, type Mandate } from "@manuelofthenorth/livery-gate";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describeReason, explorer, simulate, submit, testnetNode, type BuiltCall } from "./src/chain.ts";
import { loadWallet } from "./src/wallet.ts";

const ROOT = resolve(import.meta.dirname, "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));

const CIS8 = { index: Number(process.env.CIS8_INDEX ?? 12801), subindex: 0 };
const CIS8004_INDEX = Number(process.env.CIS8004_INDEX ?? 12802);
const SEPOLIA = "eip155:11155111";
const submitting = process.argv.includes("--submit");
const MANDATE: Mandate = {
  maxPerCall: "0.50",
  maxPerDay: "5.00",
  allow: ["api.datadesk.dev"],
  payTo: [loadWallet(resolve(ROOT, process.env.SELLER_WALLET_EXPORT || "demo/.keys/datadesk.export")).account],
  expires: "2026-12-31",
  paused: false,
};

/** atlas's Ethereum key, created once and kept beside the other demo keys. */
function loadOrCreateEvmKey(path: string): `0x${string}` {
  if (existsSync(path)) return (JSON.parse(readFileSync(path, "utf8")) as { privateKey: `0x${string}` }).privateKey;
  const privateKey = generatePrivateKey();
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, JSON.stringify({ privateKey }), { mode: 0o600, flag: "wx" });
  return privateKey;
}

const walletPath = process.env.OWNER_WALLET_EXPORT;
if (!walletPath) throw new Error("Set OWNER_WALLET_EXPORT in .env. See .env.example.");
const owner = loadWallet(resolve(ROOT, walletPath));
const registry = createRegistry({ url: process.env.MCP_URL });
const node = testnetNode();
const evm = privateKeyToAccount(loadOrCreateEvmKey(resolve(ROOT, "demo/.keys/atlas-evm.json")));
const externalKey = { namespace: SEPOLIA, key_type: "secp256k1-uncompressed", public_key_hex: evm.publicKey.slice(2) };
const externalReference = { contract_address: CIS8, kind: "Cis8", key: externalKey };

interface Agent {
  token_id_u64: number;
  token_address: string;
  status: string;
}
const binding = () => registry.call<{ owner: string; status: string } | null>("owner_of_key", { external_key: externalKey });
const lookup = () => registry.call<Agent | null>("agent_by_external_reference", { external_reference: externalReference });

async function apply(built: BuiltCall) {
  if (!submitting) {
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

async function eventually<T>(read: () => Promise<T | null>): Promise<T> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const value = await read();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 2000));
  }
  throw new Error("the registry did not show the change after 30s; re-run to continue");
}

console.log(`owner   ${owner.account}\natlas   ${evm.address} (Ethereum key, ${SEPOLIA})\n`);

console.log("1. Bind atlas's Ethereum key to the owner account in CIS-8 (ethereum-personal-sign)");
let bound = await binding();
if (!bound) {
  const canonical = await registry.call<{ bytes_hex: string }>("build_cis8_canonical_bytes", {
    concordium_account: owner.account,
    external_namespace: SEPOLIA,
    external_key_namespace: SEPOLIA,
    external_key_type: externalKey.key_type,
    external_public_key_hex: externalKey.public_key_hex,
    proof_scheme: "ethereum-personal-sign",
  });
  const signature = await evm.signMessage({ message: { raw: `0x${canonical.bytes_hex}` } });
  await apply(
    await registry.call<BuiltCall>("build_cis8_register", {
      external_key: externalKey,
      proof: { scheme: "ethereum-personal-sign", signature_hex: signature.slice(2) },
      sender: owner.account,
    }),
  );
  bound = await eventually(binding);
}
if (bound.owner !== owner.account || bound.status !== "Active") throw new Error(`atlas's key is ${bound.status} under ${bound.owner}`);
console.log("  bound");

console.log("2. Register atlas in CIS-8004 with that binding as external_reference");
let agent = await lookup();
if (!agent) {
  await apply(await registry.call<BuiltCall>("build_register", { external_reference: externalReference, sender: owner.account }));
  agent = await eventually(lookup);
}
console.log(`  token_id ${agent.token_id_u64}, badge ${agent.token_address}`);

console.log("3. Publish atlas's Agent Card and pin its hash");
const stateFile = resolve(ROOT, "demo/.keys/atlas-card.json");
let cardUrl = process.env.ATLAS_CARD_URL ?? (existsSync(stateFile) ? (JSON.parse(readFileSync(stateFile, "utf8")) as { url: string }).url : "");
let gistId = /gist\.githubusercontent\.com\/[^/]+\/([0-9a-f]+)\//.exec(cardUrl)?.[1];
if (!cardUrl) {
  if (!submitting) {
    console.log("  dry run: --submit will create an unlisted gist to serve the card.");
    process.exit(0);
  }
  const out = execFileSync("gh", ["gist", "create", "--filename", "agent-card.json", "--desc", "Livery demo Agent Card: atlas (testnet)", "-"], { input: "{}\n" }).toString();
  gistId = out.trim().split("/").pop()!;
  const login = execFileSync("gh", ["api", `gists/${gistId}`, "--jq", ".owner.login"]).toString().trim();
  cardUrl = `https://gist.githubusercontent.com/${login}/${gistId}/raw/agent-card.json`;
  writeFileSync(stateFile, JSON.stringify({ url: cardUrl }), { mode: 0o600 });
}
const card = await registry.call<{ agent_card_json: string; metadata_hash_hex: string }>("build_agent_card", {
  name: "atlas",
  description: "Livery demo agent with an Ethereum key. Pays for services over x402.",
  agent_uri: cardUrl,
  owner_account: owner.account,
  token_id: agent.token_id_u64,
  external_reference: { kind: "Cis8", namespace: SEPOLIA, identifier: evm.address },
});
const cardFile = resolve(ROOT, "demo/out/atlas-agent-card.json");
mkdirSync(resolve(cardFile, ".."), { recursive: true });
writeFileSync(cardFile, card.agent_card_json);
if (gistId && submitting) {
  const current = execFileSync("gh", ["api", `gists/${gistId}`, "--jq", '.files["agent-card.json"].content']).toString().replace(/\n$/, "");
  if (current !== card.agent_card_json) execFileSync("gh", ["gist", "edit", gistId, "-f", "agent-card.json", cardFile]);
}
const verify = () => registry.call<{ match: boolean | null; on_chain_uri: string | null }>("verify_agent_card", { token_id: agent.token_id_u64 });
if ((await verify()).match !== true) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const r = await fetch(cardUrl, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    const h = r?.ok ? createHash("sha256").update(Buffer.from(await r.arrayBuffer())).digest("hex") : null;
    if (h === card.metadata_hash_hex) break;
    if (attempt === 19) {
      console.log(`  waiting: ${cardUrl} does not serve the card yet; re-run in a few minutes.`);
      process.exit(2);
    }
    await new Promise((done) => setTimeout(done, 15_000));
  }
  await apply(
    await registry.call<BuiltCall>("build_set_agent_uri", { token_id: agent.token_id_u64, agent_uri: cardUrl, metadata_hash_hex: card.metadata_hash_hex, sender: owner.account }),
  );
  await eventually(async () => ((await verify()).match === true ? true : null));
}
console.log(`  card pinned and matching: ${cardUrl}`);

console.log(`4. Set the mandate in metadata under ${MANDATE_KEY}`);
const wanted = encodeMandate(MANDATE);
const stored = () => registry.call<{ value_hex: string } | null>("get_metadata", { token_id: agent.token_id_u64, key: MANDATE_KEY });
if ((await stored())?.value_hex !== wanted) {
  await apply(await registry.call<BuiltCall>("build_set_metadata", { token_id: agent.token_id_u64, key: MANDATE_KEY, value_hex: wanted, sender: owner.account }));
  await eventually(async () => ((await stored())?.value_hex === wanted ? true : null));
}
console.log(`  ${JSON.stringify(decodeMandate(wanted))}`);

console.log("5. Register atlas's own wallet, the only account it may pay from");
const atlasWalletPath = resolve(ROOT, "demo/.keys/atlas-wallet.export");
if (!existsSync(atlasWalletPath)) {
  console.log("  skipped: no wallet yet (pnpm --filter @livery/demo create-account atlas-wallet)");
} else {
  const atlasWallet = loadWallet(atlasWalletPath);
  const registered = () => registry.call<{ agent_wallet: string | null }>("get_agent_wallet", { token_id: agent.token_id_u64 });
  if ((await registered()).agent_wallet !== atlasWallet.account) {
    const wanted = { token_id: agent.token_id_u64, new_wallet: atlasWallet.account, deadline_unix_ms: Date.now() + 10 * 60_000 };
    // The wallet signs to say it agrees to act for this agent; the owner submits.
    const canonical = await registry.call<{ bytes_hex: string }>("set_agent_wallet_canonical_bytes", wanted);
    const signatureHex = (await atlasWallet.signer.sign(Uint8Array.from(Buffer.from(canonical.bytes_hex, "hex")).buffer))[0]?.[0];
    if (!signatureHex) throw new Error("the wallet did not sign");
    await apply(await registry.call<BuiltCall>("build_set_agent_wallet", { ...wanted, signature_hex: signatureHex, sender: owner.account }));
    await eventually(async () => ((await registered()).agent_wallet === atlasWallet.account ? true : null));
  }
  console.log(`  ${atlasWallet.account}`);
}

const status = await registry.call<{ active: boolean; status: string }>("is_active", { token_id: agent.token_id_u64 });
console.log(`\natlas is ${status.status}; Ethereum key ${evm.address} bound to ${bound.owner}`);
console.log(`badge     ${agent.token_address}`);
console.log(`CIS-8004  ${explorer.contract(CIS8004_INDEX)}`);
console.log(`CIS-8     ${explorer.contract(CIS8.index)}`);
process.exit(status.active ? 0 : 1);
