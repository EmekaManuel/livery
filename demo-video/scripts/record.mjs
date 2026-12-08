// Records the real product at 1920x1080 and writes marks (seconds from the start of each take) to assets/marks.json.
//   node scripts/record.mjs   (needs the playground on :8099 and the console on :4023)
import { chromium } from "playwright-core";
import { mkdirSync, renameSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";

const OUT = new URL("../assets/footage/", import.meta.url).pathname;
const ONLY = process.env.TAKES?.split(",");
if (!ONLY) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const SITE = process.env.SITE_URL ?? "https://livery-ccd.vercel.app";
const PG = "http://127.0.0.1:8099/";
const CONSOLE = "http://127.0.0.1:4023";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const marks = {};

const ZOOM = `(() => { const Z = ({ "8099": 1.5, "4023": 1.4 })[location.port] ?? 1.5; addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = String(Z); }); window.__Z = Z; })();`;
const CURSOR = `(() => {
  const css = document.createElement("style");
  css.textContent = "#__c{position:fixed;z-index:2147483647;width:22px;height:22px;margin:-4px 0 0 -4px;pointer-events:none;left:-50px;top:-50px;transition:transform .08s}#__c svg{filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}.__r{position:fixed;z-index:2147483646;border:2px solid #fff;border-radius:50%;width:10px;height:10px;margin:-5px;pointer-events:none;animation:__r .5s ease-out forwards}@keyframes __r{to{width:46px;height:46px;margin:-23px;opacity:0}}";
  const add = () => { if (document.getElementById("__c")) return; document.head.append(css);
    const c = document.createElement("div"); c.id = "__c"; c.style.zoom = String(1 / (window.__Z ?? 1)); c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M4 2l13 8-6 1.5L8.500 18z" fill="#fff" stroke="#000" stroke-width="1.200"/></svg>'; document.body.append(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", (e) => { const r = document.createElement("div"); r.className = "__r"; r.style.zoom = String(1 / (window.__Z ?? 1)); r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; document.body.append(r); setTimeout(() => r.remove(), 600); }, true); };
  if (document.body) add(); else addEventListener("DOMContentLoaded", add);
})();`;


// A corner block that pulses at each event, so the build can find exact event times in the footage itself.
// red = click, blue = scene started, green = result / owner action finished, yellow = console loaded.
const BEACON = `(() => {
  const Z = ({ "8099": 1.5, "4023": 1.4 })[location.port] ?? 1.5;
  const setup = () => {
    if (document.getElementById("__b")) return;
    const b = document.createElement("div"); b.id = "__b"; b.style.cssText = "position:fixed;left:0;top:0;width:10px;height:10px;z-index:2147483647;pointer-events:none;background:transparent;zoom:" + (1 / Z);
    document.documentElement.append(b);
    const f = document.createElement("div"); f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:2147483647;pointer-events:none;zoom:" + (1 / Z);
    document.documentElement.append(f); let n = 0; (function tick() { f.style.background = n++ % 2 ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.035)"; requestAnimationFrame(tick); })();
    const q = []; let busy = false; const next = () => { const c = q.shift(); if (!c) { busy = false; b.style.background = "transparent"; return; } busy = true; b.style.background = c; setTimeout(next, 240); }; const pulse = (c) => { q.push(c); if (!busy) next(); };
    addEventListener("mousedown", () => pulse("#ff0000"), true);
    const out = document.getElementById("out");
    if (out) new MutationObserver(() => pulse(out.textContent.startsWith("Running") ? "#0000ff" : "#00ff00")).observe(out, { childList: true, characterData: true, subtree: true });
    let loaded = false, notices = 0;
    setInterval(() => {
      if (!loaded && [...document.querySelectorAll("button")].some((x) => /(Pause|Resume) agent/.test(x.textContent) && x.getClientRects().length > 0)) { loaded = true; pulse("#ffff00"); }
      const nn = document.querySelectorAll(".notice").length; if (nn > notices) pulse("#00ff00"); notices = nn;
    }, 80);
  };
  if (document.documentElement) setup(); addEventListener("DOMContentLoaded", setup);
})();`;

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function take(name, work) {
  if (ONLY && !ONLY.includes(name)) return;
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: "dark", recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } } });
  await ctx.addInitScript(ZOOM);
  if (name === "scenes" || name === "owner") await ctx.addInitScript(BEACON);
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const at = () => +((Date.now() - t0) / 1000).toFixed(2);
  const m = (marks[name] = {});
  const mark = (k) => (m[k] = at());
  const moveTo = async (x, y) => { await page.mouse.move(x, y, { steps: 28 }); };
  const click = async (loc) => { const b = await loc.boundingBox(); await moveTo(b.x + b.width / 2, b.y + b.height / 2); await sleep(250); await page.mouse.down(); await sleep(70); await page.mouse.up(); };
  const scroll = async (px, secs) => { const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { await page.mouse.wheel(0, px / n); await sleep(1000 / 30); } };
  await work({ page, mark, click, moveTo, scroll, sleep });
  const video = page.video();
  await ctx.close();
  renameSync(await video.path(), `${OUT}${name}.webm`);
  console.log("recorded", name, at(), "s");
}

const done = () => { const t = document.getElementById("out")?.textContent ?? ""; return t && !t.startsWith("Running") && !t.startsWith("Pick"); };
const waitDone = (page) => page.waitForFunction(done, null, { timeout: 180000, polling: 500 });
const links = {}, results = {};

// 1. The public site: hero, the verdict table, then the evidence page.
await take("site", async ({ page, mark, scroll, sleep }) => {
  await page.goto(SITE, { waitUntil: "networkidle" });
  mark("hero"); await sleep(4000);
  await scroll(640, 2.5); mark("verdicts"); await sleep(5000);
  await scroll(700, 3); mark("mechanism"); await sleep(3500);
  await page.goto(`${SITE}/evidence`, { waitUntil: "networkidle" });
  mark("evidence"); await sleep(3000);
  await scroll(520, 4); await sleep(3500); mark("end");
});

// 2. The four scenes on the playground, each really run on testnet.
await take("scenes", async ({ page, mark, click, scroll, sleep }) => {
  await page.goto(PG, { waitUntil: "networkidle" });
  mark("top"); await sleep(3000);
  await scroll(560, 1.4); await sleep(800);
  for (const scene of ["buy", "overspend", "impersonate", "steal"]) {
    await click(page.locator(`button[data-scene="${scene}"]`));
    mark(`${scene}-click`);
    await waitDone(page);
    mark(`${scene}-done`);
    results[scene] = await page.locator("#out").innerText();
    const a = page.locator("#out a");
    if ((await a.count()) > 0) links[scene] = await a.first().getAttribute("href");
    await sleep(scene === "steal" ? 9000 : 6500);
  }
  await scroll(420, 2); mark("verdicts"); await sleep(4000);
});

// 3. The owner pauses scout in the console, scout is refused, the owner resumes it.
await take("owner", async ({ page, mark, click, scroll, sleep }) => {
  await page.goto(`${CONSOLE}/agents`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Pause agent" }).first().waitFor({ timeout: 120000 });
  mark("console"); await sleep(4200);
  await click(page.getByRole("button", { name: "Pause agent" }).first());
  mark("pause-click");
  await page.waitForSelector(".notice", { timeout: 180000 });
  mark("pause-done"); await sleep(4500);
  await page.goto(PG, { waitUntil: "networkidle" }); await sleep(800);
  await scroll(560, 1.0); await sleep(800);
  await click(page.locator('button[data-scene="buy"]'));
  mark("paused-buy-click");
  await waitDone(page);
  mark("paused-buy-done"); await sleep(6000);
  await page.goto(`${CONSOLE}/agents`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Resume agent" }).first().waitFor({ timeout: 120000 }); mark("console-paused"); await sleep(2600);
  await click(page.getByRole("button", { name: "Resume agent" }).first());
  mark("resume-click");
  await page.waitForSelector(".notice", { timeout: 180000 });
  mark("resume-done"); await sleep(4500);
});

// 4. The impersonation proof from the scenes run, opened in the public explorer.
if (links.impersonate ?? JSON.parse(readFileSync(new URL("../assets/links.json", import.meta.url), "utf8").toString() || "{}").impersonate) {
  links.impersonate ??= JSON.parse(readFileSync(new URL("../assets/links.json", import.meta.url), "utf8")).impersonate;
  await take("explorer", async ({ page, mark, scroll, sleep }) => {
    await page.goto(links.impersonate, { waitUntil: "load", timeout: 60000 }).catch(() => {});
    await sleep(4500);
    await page.evaluate(() => window.scrollTo({ top: 840, behavior: "instant" })); mark("jumped");   // the page's header and cost row are out of view from here
    await sleep(6500);
    await scroll(260, 3); await sleep(2500); mark("end");
  });
}

await browser.close();
const merge = (file, add) => { const u = new URL(`../assets/${file}`, import.meta.url); const old = existsSync(u) ? JSON.parse(readFileSync(u, "utf8")) : {}; writeFileSync(u, JSON.stringify({ ...old, ...add }, null, 2)); };
merge("marks.json", marks); merge("links.json", links); merge("results.json", results);
console.log(readdirSync(OUT), JSON.stringify(marks), JSON.stringify(links));
