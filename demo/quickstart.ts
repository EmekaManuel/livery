// From a fresh clone to a working demo. Testnet only, with fictional identities and faucet CCD. Safe to re-run:
// finished steps are skipped. After a revocation it registers scout again, with a new badge.
//   pnpm quickstart          asks before it starts and before it publishes anything
//   pnpm quickstart --yes    does not ask
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseEnv, promisify } from "node:util";

const ROOT = resolve(import.meta.dirname, "..");
const ENV = resolve(ROOT, ".env");
const CARD = resolve(ROOT, "demo/out/agent-card.json");
const ACCOUNTS = ["owner", "scout-wallet", "datadesk", "facilitator", "mallory"];
const yes = process.argv.includes("--yes");
const run = promisify(execFile);

// .env is read here and never loaded into this process, so each step reads the file as it then stands.
if (!existsSync(ENV)) copyFileSync(resolve(ROOT, ".env.example"), ENV);
const setting = (name: string) => parseEnv(readFileSync(ENV, "utf8"))[name];

function set(name: string, value: string) {
  const text = readFileSync(ENV, "utf8");
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  writeFileSync(ENV, pattern.test(text) ? text.replace(pattern, () => line) : `${text.trimEnd()}\n${line}\n`);
}

async function ask(question: string): Promise<string> {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await terminal.question(`${question} `)).trim();
  } finally {
    terminal.close();
  }
}

async function agree(question: string) {
  if (yes) return;
  if (!/^y(es)?$/i.test(await ask(`${question} [y/N]`))) {
    console.log("stopped; nothing further was done");
    process.exit(1);
  }
}

/** Runs a demo script, showing its output, and fails if it does. */
function step(script: string, ...args: string[]) {
  return new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, ["--import", "tsx", script, ...args], { cwd: import.meta.dirname, stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`${script} ${args.join(" ")} stopped with code ${code}`))));
  });
}

async function createAccount(name: string, ...flags: string[]) {
  const command = ["--import", "tsx", "create-account.ts", name, ...flags];
  const { stdout } = await run(process.execPath, command, { cwd: import.meta.dirname, timeout: 480_000 });
  return stdout.split("\n").filter((l) => /account |balance |keeping /.test(l)).join("\n");
}

const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

async function served(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  return response?.ok ? hash(new Uint8Array(await response.arrayBuffer())) : null;
}

const GIST = /^https:\/\/gist\.githubusercontent\.com\/[^/]+\/([0-9a-f]+)\/raw\/([^/?]+)$/;
const hasGh = () => run("gh", ["auth", "status"]).then(() => true, () => false);

/** The URL that will serve the Agent Card, making an unlisted gist for it if the user agrees. */
async function cardUrl(): Promise<string> {
  const known = setting("AGENT_CARD_URL");
  if (known) return known;
  console.log("\nscout's Agent Card must be served from a public URL.");
  if (await hasGh()) {
    await agree("Create an unlisted GitHub gist for it under your account?");
    const gist = spawn("gh", ["gist", "create", "--filename", "agent-card.json", "--desc", "Livery demo Agent Card (testnet)", "-"]);
    let out = "";
    gist.stdout.on("data", (chunk) => (out += String(chunk)));
    gist.stdin.end("{}\n");
    await new Promise<void>((done, fail) => gist.on("exit", (code) => (code === 0 ? done() : fail(new Error("gh could not create the gist")))));
    const id = out.trim().split("/").pop()!;
    const { stdout: login } = await run("gh", ["api", `gists/${id}`, "--jq", ".owner.login"]);
    return `https://gist.githubusercontent.com/${login.trim()}/${id}/raw/agent-card.json`;
  }
  const url = await ask("Paste the https URL you will serve it from (any static host):");
  if (!url.startsWith("https://")) throw new Error("the card needs an https URL; set AGENT_CARD_URL in .env and re-run");
  return url;
}

type Gist = { files: Record<string, { content: string } | undefined> };

/** Gets the card file to the URL, and waits until the URL really serves it. */
async function publish(url: string) {
  const wanted = hash(readFileSync(CARD));
  const gist = GIST.exec(url);
  if (gist && (await hasGh())) {
    // Asking a gist's URL before updating it would leave the old file cached there for five minutes, so ask GitHub.
    const current = await run("gh", ["api", `gists/${gist[1]}`]).then((r) => (JSON.parse(r.stdout) as Gist).files[gist[2]!]?.content, () => undefined);
    if (current === undefined || hash(Buffer.from(current)) !== wanted) {
      await agree(`Publish demo/out/agent-card.json to ${url}?`);
      await run("gh", ["gist", "edit", gist[1]!, "--filename", gist[2]!, CARD]);
    }
  } else {
    if ((await served(url)) === wanted) return;
    if (yes) console.log(`upload ${CARD} byte for byte to ${url}`);
    else await ask(`Upload ${CARD} byte for byte to ${url}, then press Enter.`);
  }
  console.log("waiting for the URL to serve the new card (a gist can take five minutes)...");
  for (let waited = 0; waited < 600; waited += 10) {
    if ((await served(url)) === wanted) return;
    await new Promise((done) => setTimeout(done, 10_000));
  }
  throw new Error(`${url} still does not serve the card; fix that and re-run`);
}

const started = Date.now();
const heading = (text: string) => console.log(`\n== ${text} (${Math.round((Date.now() - started) / 1000)}s)`);

console.log("This creates Concordium TESTNET accounts with fictional identities, takes faucet CCD, registers the demo");
console.log("agents and changes scout's test wallet to need two of three keys. Keys stay in demo/.keys/.");
await agree("Continue?");

heading("Testnet accounts: owner, scout-wallet, datadesk, facilitator, mallory");
// An owner wallet of your own, named in .env, is used instead of a new one.
const given = setting("OWNER_WALLET_EXPORT");
const names = ACCOUNTS.filter((name) => name !== "owner" || !given || given === "demo/.keys/owner.export");
// Identities take minutes, so accounts are created together. Funding goes one at a time: asked for all five at
// once, the faucet left two unfunded.
await Promise.all(names.map((name) => createAccount(name, "--no-drop")));
for (const name of names) console.log(await createAccount(name));
if (!setting("OWNER_WALLET_EXPORT")) set("OWNER_WALLET_EXPORT", "demo/.keys/owner.export");

heading("mallory: a real user with a key of its own");
await step("setup-mallory.ts", "--submit");

heading("scout: key binding, registration and Agent Card");
const url = await cardUrl();
set("AGENT_CARD_URL", url);
await step("setup-scout.ts", "--submit", "--card");
await publish(url);

heading("scout: pin the card, set the mandate, register the wallet");
await step("setup-scout.ts", "--submit");

heading("scout's wallet: two of three keys");
await step("leash-scout.ts", "--submit");

heading("Console");
await run("pnpm", ["--filter", "@livery/console", "build"], { cwd: ROOT, maxBuffer: 10_000_000 });
console.log("built");

heading("Ready. Now run: pnpm demo");
process.exit(0);
