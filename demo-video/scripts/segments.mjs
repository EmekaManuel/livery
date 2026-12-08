// The cut: which footage and cards, in which order, over which narration line.
import { readFileSync, existsSync } from "node:fs";
import { probe } from "./lib.mjs";

const R = new URL("../", import.meta.url).pathname;
const M = JSON.parse(readFileSync(`${R}assets/marks.json`, "utf8"));
const EV = JSON.parse(readFileSync(`${R}assets/events.json`, "utf8"));
const times = (take, c) => EV[take].filter((e) => e.c === c).map((e) => e.t);
const LEAD = 0.45, TAIL = 0.6;
const voLen = (id) => probe(`${R}assets/vo/${id}.wav`);
const target = (id) => LEAD + voLen(id) + TAIL;

/** Title cards that reveal in steps, each step starting at a fraction of the narration. */
function cards(id, vo, name, fractions) {
  const v = voLen(vo);
  return { id, vo, stills: fractions.map((f, i) => [`${name}-${i}`, i === 0 ? 0 : LEAD + f * v]) };
}

/**
 * A footage segment around one click: lead-in, the click, the wait (sped up so the result lands at `resultFrac` of the
 * narration), then the result held on screen for at least `minPost` seconds.
 */
function click({ id, vo, src, clickAt, doneAt, pre = 1.0, minPost = 4.0, resultFrac, cap, sfxOut, speedOverride, post: postFixed }) {
  const want = target(vo);
  const wait = doneAt - clickAt - 1.1;                     // the stretch that gets sped up
  const lead = pre + 0.9 + 0.2;
  let speed = speedOverride ?? 1;
  if (!speedOverride && resultFrac) {
    const waitDur = Math.max(1.0, LEAD + resultFrac * voLen(vo) - lead);
    speed = Math.min(12, Math.max(1, wait / waitDur));
  }
  const waitDur = wait / speed;
  const resultAt = lead + waitDur;
  const post = postFixed ?? Math.max(minPost, want - resultAt);
  const dur = resultAt + post;
  const badgeSpeed = [2, 3, 4, 6, 8, 10, 12].reduce((a, b) => (Math.abs(b - speed) < Math.abs(a - speed) ? b : a));
  const badge = speed >= 1.5 ? `speed-${badgeSpeed}` : undefined;
  const parts = [
    { src, from: clickAt - pre, to: clickAt + 0.9, speed: 1 },
    { src, from: clickAt + 0.9, to: doneAt - 0.2, speed, badge },
    { src, from: doneAt - 0.2, to: doneAt + post - 0.2, speed: 1 },
  ];
  const caps = cap ? [{ png: `${cap}-a`, at: 0.35, until: resultAt }, { png: cap, at: resultAt, until: dur - 0.15 }] : [];
  const sfx = [{ type: "tick", at: pre }, ...(sfxOut ? [{ type: sfxOut, at: resultAt + 0.05 }] : [])];
  return { id, vo, parts, caps, sfx, visual: dur };
}

const W = M.site;
// Scenes take: the n-th click, the moment it started running, and the moment the result appeared (video clock).
const sc = (n) => { const click = times("scenes", "click")[n], start = times("scenes", "start").find((t) => t >= click), done = times("scenes", "done").find((t) => t > start); return { click, start, done }; };
const S = { "buy-click": sc(0).click, "buy-done": sc(0).done, "overspend-click": sc(1).click, "overspend-done": sc(1).done, "impersonate-click": sc(2).click, "impersonate-done": sc(2).done, "steal-click": sc(3).click, "steal-done": sc(3).done };
// Owner take.
const oc = times("owner", "click"), ol = times("owner", "loaded"), od = times("owner", "done"), os = times("owner", "start");
const pauseDone = od.find((t) => t > oc[0]);
const buyStart = os.find((t) => t > oc[1]);
const buyDone = od.find((t) => t > buyStart);
const resumeDone = od.find((t) => t > oc[2]);
const O = { console: ol[0], "pause-click": oc[0], "pause-done": pauseDone, "paused-buy-click": oc[1], "paused-buy-done": buyDone, "console-paused": ol[1], "resume-click": oc[2], "resume-done": resumeDone };
const out = [
  { id: "hook", vo: "01-hook", stills: [["hook", 0]] },
  cards("problem", "02-problem", "problem", [0, 0.20, 0.42, 0.62]),
  cards("what", "03-what", "what", [0, 0.30, 0.60, 0.80]),
  { id: "site", vo: "04-site", parts: [{ src: "site", from: W.hero - 0.9, to: W.hero + 8.7, speed: 1 }], caps: [{ png: "cap-site", at: 0.4, until: 8.6 }], sfx: [{ type: "whoosh", at: 0 }], visual: 9.6 },
  click({ id: "buy", vo: "05-buy", src: "scenes", clickAt: S["buy-click"], doneAt: S["buy-done"], resultFrac: 0.7, cap: "cap-buy", sfxOut: "allow" }),
  click({ id: "overspend", vo: "06-overspend", src: "scenes", clickAt: S["overspend-click"], doneAt: S["overspend-done"], resultFrac: 0.5, cap: "cap-overspend", sfxOut: "refuse" }),
  click({ id: "impersonate", vo: "07-impersonate", src: "scenes", clickAt: S["impersonate-click"], doneAt: S["impersonate-done"], resultFrac: 0.7, cap: "cap-impersonate", sfxOut: "refuse" }),
];
if (existsSync(`${R}assets/footage/explorer.webm`) && M.explorer) {
  out.push({ id: "explorer", vo: "08-explorer", parts: [{ src: "explorer", from: M.explorer.jumped + 0.1, to: M.explorer.jumped + 9.1, speed: 1 }], caps: [{ png: "cap-explorer", at: 0.5, until: 8.8 }], sfx: [{ type: "whoosh", at: 0 }], visual: 9 });
}
out.push(
  cards("keys", "09-keys", "keys", [0, 0.56, 0.72, 0.88]),
  click({ id: "steal", vo: "10-steal", src: "scenes", clickAt: S["steal-click"], doneAt: S["steal-done"], pre: 1.0, post: 8.0, cap: "cap-steal", sfxOut: "refuse", speedOverride: 1 }),
  { id: "owner-pause", vo: "11-owner-pause", parts: [
      { src: "owner", from: O.console + 1.0, to: O["pause-click"] + 0.9, speed: 1 },
      { src: "owner", from: O["pause-click"] + 0.9, to: O["pause-done"] - 0.3, speed: 6, badge: "speed-6" },
      { src: "owner", from: O["pause-done"] - 0.3, to: O["pause-done"] + 3.2, speed: 1 },
    ], caps: [{ png: "cap-pause", at: 0.4, until: 9.6 }], sfx: [{ type: "tick", at: O["pause-click"] - O.console - 1.0 }, { type: "pause", at: O["pause-click"] - O.console - 1.0 + 0.9 + (O["pause-done"] - O["pause-click"] - 1.2) / 6 + 0.1 }], visual: (O["pause-click"] + 0.9 - O.console - 1.0) + (O["pause-done"] - 0.3 - O["pause-click"] - 0.9) / 6 + 3.5 },
  click({ id: "owner-paused", vo: "11-owner-paused", src: "owner", clickAt: O["paused-buy-click"], doneAt: O["paused-buy-done"], post: 3.0, cap: "cap-paused", sfxOut: "refuse", speedOverride: 1 }),
  { id: "owner-resumed", vo: "11-owner-resumed", parts: [
      { src: "owner", from: O["console-paused"] + 0.3, to: O["resume-click"] + 0.9, speed: 1 },
      { src: "owner", from: O["resume-click"] + 0.9, to: O["resume-done"] - 0.3, speed: 6, badge: "speed-6" },
      { src: "owner", from: O["resume-done"] - 0.3, to: O["resume-done"] + 2.6, speed: 1 },
    ], caps: [{ png: "cap-resume", at: 0.4, until: 7.5 }], sfx: [{ type: "tick", at: O["resume-click"] - O["console-paused"] - 0.3 }, { type: "resume", at: (O["resume-click"] + 0.9 - O["console-paused"] - 0.3) + (O["resume-done"] - O["resume-click"] - 1.2) / 6 + 0.1 }], visual: (O["resume-click"] + 0.9 - O["console-paused"] - 0.3) + (O["resume-done"] - 0.3 - O["resume-click"] - 0.9) / 6 + 2.9 },
  { id: "evidence", vo: "12-evidence", parts: [{ src: "site", from: W.evidence - 0.2, to: W.evidence + 7.8, speed: 1 }], caps: [{ png: "cap-evidence", at: 0.4, until: 7.8 }], sfx: [], visual: 8 },
  cards("stack", "13-stack", "stack", [0, 0.22, 0.45, 0.58, 0.82]),
  cards("honest", "14-honest", "honest", [0, 0.12, 0.52]),
  { id: "close", vo: "15-close", stills: [["close", 0]], visual: 6 },
);
export const SEGMENTS = out;
