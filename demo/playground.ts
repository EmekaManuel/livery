// The public playground: one process that runs the guard and the seller, serves the site, and lets a visitor
// run four canned scenes against a throwaway demo agent. It holds no owner wallet: pause and revoke stay off the web.
//   node --import tsx demo/playground.ts      (PORT is set by the host)
import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import express from "express";

const ROOT = resolve(import.meta.dirname, "..");
const DEMO = resolve(ROOT, "demo");
const PORT = Number(process.env.PORT ?? 8080);
const SELLER = "http://127.0.0.1:4021";
const PER_IP_PER_HOUR = Number(process.env.PLAYGROUND_PER_IP ?? 6);
const PER_DAY = Number(process.env.PLAYGROUND_PER_DAY ?? 150);

const SCENES: Record<string, { script: string; args: string[]; title: string }> = {
  buy: { script: "scout.ts", args: [], title: "scout buys a market brief" },
  overspend: { script: "scout.ts", args: ["report"], title: "scout asks for the 2.00 CCD report" },
  impersonate: { script: "mallory.ts", args: [], title: "mallory presents scout's badge" },
  steal: { script: "thief.ts", args: [], title: "a thief steals scout's wallet key" },
};

const node = (script: string, args: string[] = []) => spawn(process.execPath, ["--import", "tsx", script, ...args], { cwd: DEMO, env: process.env });

// The seller and the guard run beside this server and are restarted if they stop.
const services: ChildProcess[] = [];
/** What the seller reports it put on chain: filed incidents and proofs, newest last. */
const reports: Array<{ at: number; text: string }> = [];
function keepRunning(script: string) {
  const child = node(script);
  child.stdout?.on("data", (chunk: Buffer) => {
    process.stdout.write(`[${script}] ${chunk}`);
    if (script === "datadesk.ts" && /incident filed|proved impersonation/.test(String(chunk))) {
      reports.push({ at: Date.now(), text: String(chunk) });
      reports.splice(0, Math.max(0, reports.length - 20));
    }
  });
  child.stderr?.on("data", (chunk) => process.stderr.write(`[${script}] ${chunk}`));
  child.on("exit", () => setTimeout(() => keepRunning(script), 3000));
  services.push(child);
}
keepRunning("guard.ts");
keepRunning("datadesk.ts");
process.on("SIGTERM", () => {
  for (const child of services) child.kill();
  process.exit(0);
});

/** Public output only: no file paths and no stack traces. */
function clean(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replaceAll(ROOT, "").trim())
    .filter((line) => line && !/^\s*at\s|node:internal|^Node\.js|^\^+$/.test(line))
    .slice(0, 40);
}

/** The seller files its incident or proof a little after answering; wait for it, up to a minute. */
async function sellerReport(since: number): Promise<string[]> {
  for (let waited = 0; waited < 60; waited++) {
    const found = reports.find((r) => r.at >= since);
    if (found) return ["", "The seller then wrote this on chain:", ...clean(found.text)];
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return ["", "The seller's on-chain record is still being written; see the verdicts below."];
}

/** The testnet node sometimes drops a lookup. That says nothing about the scene, so it is tried once more. */
async function run(scene: (typeof SCENES)[string]): Promise<{ ok: boolean; lines: string[] }> {
  const first = await runOnce(scene);
  const flaky = !first.ok && first.lines.some((line) => /RegistryToolError|chain RPC failed|ECONNRESET/.test(line));
  return flaky ? runOnce(scene) : first;
}

function runOnce(scene: (typeof SCENES)[string]): Promise<{ ok: boolean; lines: string[] }> {
  return new Promise((done) => {
    const child = node(scene.script, scene.args);
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (out += chunk));
    const timer = setTimeout(() => child.kill(), 120_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      done({ ok: code === 0 || /^403 /m.test(out) || /refused/.test(out), lines: clean(out) });
    });
  });
}

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
  next();
});

const hits = new Map<string, number[]>();
let day = new Date().toISOString().slice(0, 10);
let today = 0;
let busy = false;

app.post("/api/run/:scene", async (req, res) => {
  const scene = Object.hasOwn(SCENES, req.params.scene) ? SCENES[req.params.scene] : undefined;
  if (!scene) return void res.status(404).json({ error: "UNKNOWN_SCENE" });
  const now = Date.now();
  const stamp = new Date(now).toISOString().slice(0, 10);
  if (stamp !== day) [day, today] = [stamp, 0];
  const recent = (hits.get(req.ip ?? "") ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= PER_IP_PER_HOUR) return void res.status(429).json({ error: "RATE_LIMITED", detail: `At most ${PER_IP_PER_HOUR} runs an hour each. Try again later.` });
  if (today >= PER_DAY) return void res.status(429).json({ error: "BUDGET_USED", detail: "Today's test-CCD budget for the playground is used up. It resets at 00:00 UTC." });
  if (busy) return void res.status(429).json({ error: "BUSY", detail: "Someone else's run is in progress. Try again in a minute." });
  busy = true;
  hits.set(req.ip ?? "", [...recent, now]);
  today += 1;
  try {
    const started = Date.now();
    const result = await run(scene);
    if (req.params.scene === "overspend" || req.params.scene === "impersonate") result.lines.push(...(await sellerReport(started)));
    res.json({ scene: req.params.scene, title: scene.title, ...result });
  } finally {
    busy = false;
  }
});

let cached: { at: number; body: unknown } | undefined;
app.get("/api/feed", async (_req, res) => {
  if (cached && Date.now() - cached.at < 3000) return void res.json(cached.body);
  try {
    const raw = (await (await fetch(`${SELLER}/admin/receipts`, { signal: AbortSignal.timeout(4000) })).json()) as Array<Record<string, unknown>>;
    const body = raw.slice(0, 15).map((r) => ({ id: r.id, verdict: r.verdict, route: r.route, amount: r.amount, at: r.at, tx: r.tx }));
    cached = { at: Date.now(), body };
    res.json(body);
  } catch {
    res.status(503).json({ error: "SELLER_STARTING" });
  }
});

app.get("/healthz", (_req, res) => void res.send("ok"));
app.use(express.static(resolve(ROOT, "site/playground")));
app.use(express.static(resolve(ROOT, "site/public"), { extensions: ["html"] }));

app.listen(PORT, "0.0.0.0", () => console.log(`playground on :${PORT}`));
