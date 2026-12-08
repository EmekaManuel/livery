// Renders the lower-third captions, speed badges and the live chip to transparent PNGs (1920x1080).
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const ROOT = new URL("../assets/", import.meta.url).pathname;
mkdirSync(`${ROOT}cards`, { recursive: true });
const caps = {
  "cap-buy": "02:47|Scout's normal call|ALLOW|pass",
  "cap-steal": "02:51 · Leaked key|The thief signs alone, then asks the guard|REFUSED|rej",
  "cap-impersonate": "02:52 · Impostor|A different key wears Scout's badge|BADGE_MISMATCH|rej",
  "cap-explorer": "Proof|proveImpersonation on the Livery Ledger <13248,0>",
  "cap-overspend": "03:04 · The bug|The 2.00 CCD report. Emmanuel's cap: 0.50|MANDATE_EXCEEDED|rej",
  "cap-pause": "Off switch|Emmanuel pauses Scout from his console",
  "cap-paused": "Off switch|Scout's next call|PAUSED|warn",
  "cap-resume": "Off switch|One click resumes Scout",
};
const speeds = { "speed-2": "SPED UP 2x · waiting on the chain", "speed-3": "SPED UP 3x · waiting on the chain", "speed-8": "SPED UP 8x · waiting on the chain", "speed-6": "SPED UP 6x · waiting on the chain", "speed-4": "SPED UP 4x · waiting on the chain", "speed-10": "SPED UP 10x · waiting on the chain", "speed-12": "SPED UP 12x · waiting on the chain" };
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const base = `file://${ROOT}cards.html`;
for (const [k, v] of Object.entries(caps)) {
  if (v.split("|")[2]) { const [tag, txt] = v.split("|"); await page.goto(`${base}?cap=${encodeURIComponent(`${tag}|${txt}`)}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${k}-a.png`, omitBackground: true }); } await page.goto(`${base}?cap=${encodeURIComponent(v)}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${k}.png`, omitBackground: true }); }
for (const [k, v] of Object.entries(speeds)) { await page.goto(`${base}?speed=${encodeURIComponent(v)}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/${k}.png`, omitBackground: true }); }
await page.goto(`${base}?live=1`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${ROOT}cards/live.png`, omitBackground: true });
await browser.close();
console.log("cards done");
