// Renders title cards and lower-third overlays to PNG (1920x1080). Overlays are transparent.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const ROOT = new URL("../assets/", import.meta.url).pathname;
mkdirSync(`${ROOT}cards`, { recursive: true });
const cards = ["hook", "problem", "what", "keys", "stack", "honest", "close"];
const caps = {
  "cap-site": "Livery|The public site: every row links to a testnet transaction",
  "cap-buy": "Scene 1|Buy as scout: a normal request|ALLOW|pass",
  "cap-overspend": "Scene 2|Ask for the 2.00 CCD report. The cap is 0.50|MANDATE_EXCEEDED|rej",
  "cap-impersonate": "Scene 3|A different key presents scout's badge|BADGE_MISMATCH|rej",
  "cap-steal": "Scene 4|Steal scout's wallet key and try to move its money|REFUSED|rej",
  "cap-pause": "Owner|One click in the console pauses scout on chain",
  "cap-paused": "Scene 5|Scout asks again after the pause|PAUSED|rej",
  "cap-resume": "Owner|Resume: scout works again",
  "cap-evidence": "Evidence|Each row links to a Concordium testnet transaction",
  "cap-explorer": "Explorer|proveImpersonation on the Livery Ledger <13248,0>, testnet",
};
const speeds = { "speed-2": "SPED UP 2x · waiting on the chain", "speed-3": "SPED UP 3x · waiting on the chain", "speed-8": "SPED UP 8x · waiting on the chain", "speed-6": "SPED UP 6x · waiting on the chain", "speed-4": "SPED UP 4x · waiting on the chain", "speed-10": "SPED UP 10x · waiting on the chain", "speed-12": "SPED UP 12x · waiting on the chain" };
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const base = `file://${ROOT}cards.html`;
const steps = { problem: 3, what: 3, keys: 3, stack: 4, honest: 2 };
for (const [c, n] of Object.entries(steps)) for (let i = 0; i <= n; i++) { await page.goto(`${base}?card=${c}&n=${i}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${c}-${i}.png` }); }
for (const c of cards) { await page.goto(`${base}?card=${c}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${c}.png` }); }
for (const [k, v] of Object.entries(caps)) {
  if (v.split("|")[2]) { const [tag, txt] = v.split("|"); await page.goto(`${base}?cap=${encodeURIComponent(`${tag}|${txt}`)}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${k}-a.png`, omitBackground: true }); } await page.goto(`${base}?cap=${encodeURIComponent(v)}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${k}.png`, omitBackground: true }); }
for (const [k, v] of Object.entries(speeds)) { await page.goto(`${base}?speed=${encodeURIComponent(v)}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${k}.png`, omitBackground: true }); }
await browser.close();
console.log("cards done");
