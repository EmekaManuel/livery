// The cut: every segment in order, which narration lines it carries and when, and what is on screen.
//   motion segments are drawn by assets/stage.html (scripts/motion.mjs); footage segments cut the recordings.
import { readFileSync } from "node:fs";

const R = new URL("../", import.meta.url).pathname;
const EV = JSON.parse(readFileSync(`${R}assets/events.json`, "utf8"));
const M = JSON.parse(readFileSync(`${R}assets/marks.json`, "utf8"));
const LINKS = JSON.parse(readFileSync(`${R}assets/links.json`, "utf8"));
export const LEAD = 0.3, TAIL = 0.4;

const words = (id) => JSON.parse(readFileSync(`${R}assets/vo11/${id}.json`, "utf8")).words;
export const voLen = (id) => words(id).at(-1).end;
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9-]/g, "");
/** When a word is spoken in a line: the n-th word whose text starts with `match`. */
function at(id, match, nth = 0) {
  const hits = words(id).filter((w) => norm(w.w).startsWith(match));
  if (!hits[nth]) throw new Error(`no word "${match}" #${nth} in ${id}`);
  return hits[nth].start;
}

/** A motion segment: lines spoken one after another with `gap` between them; cues are seconds from the segment start. */
function motion(id, lines, { lead = LEAD, gap = 0.45, tail = TAIL + 0.2, cues = {}, data, hold = 0, sfx = [] } = {}) {
  let t = lead;
  const voices = lines.map((line) => { const v = { id: line, at: t }; t += voLen(line) + gap; return v; });
  const off = Object.fromEntries(voices.map((v) => [v.id, v.at]));
  const dur = t - gap + tail + hold;
  const C = { end: dur };
  for (const [name, [line, match, nth, shift = 0]] of Object.entries(cues)) C[name] = off[line] + at(line, match, nth) + shift;
  return { id, motion: id, voices, dur, cues: C, data, sfx: sfx.map((s) => ({ ...s, at: typeof s.at === "string" ? C[s.at] : s.at })) };
}

// Event times read from the footage itself (scripts/events.mjs).
const times = (take, c) => EV[take].filter((e) => e.c === c).map((e) => e.t);
const sc = (n) => { const click = times("scenes", "click")[n], start = times("scenes", "start").find((t) => t >= click), done = times("scenes", "done").find((t) => t > start); return { click, done }; };
const oc = times("owner", "click"), ol = times("owner", "loaded"), od = times("owner", "done"), os = times("owner", "start");
const O = { console: ol[0], pauseClick: oc[0], pauseDone: od.find((t) => t > oc[0]), buyClick: oc[1], buyDone: od.find((t) => t > os.find((s) => s > oc[1])), consolePaused: ol[1], resumeClick: oc[2], resumeDone: od.find((t) => t > oc[2]) };

/** Footage around one click: lead-in, the click, the wait (sped up so the result lands at `resultFrac` of the line), the result held. */
function click({ id, vo, src, clickAt, doneAt, pre = 1.0, minPost = 3.6, resultFrac, cap, sfxOut, speed: fixedSpeed }) {
  const want = LEAD + voLen(vo) + TAIL;
  const wait = doneAt - clickAt - 1.1;
  const lead = pre + 0.9 + 0.2;
  let speed = fixedSpeed ?? 1;
  if (!fixedSpeed && resultFrac) speed = Math.min(12, Math.max(1, wait / Math.max(0.8, LEAD + resultFrac * voLen(vo) - lead)));
  const waitDur = wait / speed, resultAt = lead + waitDur;
  const post = Math.max(minPost, want - resultAt), dur = resultAt + post;
  const badgeSpeed = [2, 3, 4, 6, 8, 10, 12].reduce((a, b) => (Math.abs(b - speed) < Math.abs(a - speed) ? b : a));
  return {
    id, voices: [{ id: vo, at: LEAD }], dur,
    parts: [
      { src, from: clickAt - pre, to: clickAt + 0.9, speed: 1 },
      { src, from: clickAt + 0.9, to: doneAt - 0.2, speed, badge: speed >= 1.5 ? `speed-${badgeSpeed}` : undefined },
      { src, from: doneAt - 0.2, to: doneAt - 0.2 + post, speed: 1 },
    ],
    caps: [{ png: "live", at: 0, until: dur }, ...(cap ? [{ png: `${cap}-a`, at: 0.3, until: resultAt }, { png: cap, at: resultAt, until: dur - 0.1 }] : [])],
    sfx: [{ type: "tick", at: pre }, ...(sfxOut ? [{ type: sfxOut, at: resultAt + 0.05 }] : [])],
  };
}
/** Footage that plays straight through (owner console). */
function straight({ id, vo, parts, cap, sfx, minDur = 0 }) {
  const visual = parts.reduce((n, p) => n + (p.to - p.from) / (p.speed ?? 1), 0);
  const dur = Math.max(minDur, visual, LEAD + voLen(vo) + TAIL);
  return { id, voices: [{ id: vo, at: LEAD }], dur, parts, caps: [{ png: "live", at: 0, until: dur }, ...(cap ? [{ png: cap, at: 0.3, until: dur - 0.1 }] : [])], sfx };
}

const S = [sc(0), sc(1), sc(2), sc(3)]; // buy, overspend, impersonate, steal (the order they were recorded in)
const tx = (u) => u.split("/").at(-1);

export const SEGMENTS = [
  motion("story", ["story-1", "story-2", "story-3", "story-4", "story-5", "story-6"], {
    lead: 0.7, gap: 0.42, tail: 0.8,
    cues: {
      clock: ["story-1", "two", 0, -0.15], asleep: ["story-1", "emmanuel"], scout: ["story-1", "his"], buying: ["story-2", "buying"],
      t251: ["story-3", "two"], leaks: ["story-3", "leaks"], t252: ["story-4", "two"], badge: ["story-4", "wearing"], serves: ["story-4", "serves"],
      t304: ["story-5", "three"], morning: ["story-6", "morning"], empty: ["story-6", "empty"], never: ["story-6", "never"], stop: ["story-6", "stop"],
    },
    sfx: [{ type: "glitch", at: "badge" }, { type: "thud", at: "leaks" }, { type: "thud", at: "empty" }],
  }),
  motion("why", ["why"], { cues: { agents: ["why", "agents"], pay: ["why", "pay"], payment: ["why", "payment"], notwho: ["why", "not", 0], answers: ["why", "answers"] } }),
  motion("livery", ["livery"], { tail: 0.7, cues: { livery: ["livery", "livery"], gate: ["livery", "gate"], sellers: ["livery", "sellers"], owners: ["livery", "owners"] }, sfx: [{ type: "boom", at: "livery" }] }),
  motion("replay", ["replay"], { lead: 0.2, tail: 0.6, cues: { night: ["replay", "night"], live: ["replay", "live"] }, sfx: [{ type: "rewind", at: 0.1 }] }),
  click({ id: "buy", vo: "buy", src: "scenes", clickAt: S[0].click, doneAt: S[0].done, resultFrac: 0.82, cap: "cap-buy", sfxOut: "allow" }),
  click({ id: "steal", vo: "steal", src: "scenes", clickAt: S[3].click, doneAt: S[3].done, speed: 1, minPost: 6, cap: "cap-steal", sfxOut: "refuse" }),
  click({ id: "impersonate", vo: "impersonate", src: "scenes", clickAt: S[2].click, doneAt: S[2].done, resultFrac: 0.62, cap: "cap-impersonate", sfxOut: "refuse" }),
  { id: "explorer", voices: [{ id: "explorer", at: LEAD }], dur: 5.4, parts: [{ src: "explorer", from: M.explorer.jumped + 0.1, to: M.explorer.jumped + 5.5, speed: 1 }], caps: [{ png: "live", at: 0, until: 5.4 }, { png: "cap-explorer", at: 0.3, until: 5.3 }], sfx: [{ type: "whoosh", at: 0 }] },
  click({ id: "overspend", vo: "overspend", src: "scenes", clickAt: S[1].click, doneAt: S[1].done, resultFrac: 0.6, cap: "cap-overspend", sfxOut: "refuse" }),
  straight({ id: "pause", vo: "pause", cap: "cap-pause", parts: [
    { src: "owner", from: O.console + 1.6, to: O.pauseClick + 0.9, speed: 1 },
    { src: "owner", from: O.pauseClick + 0.9, to: O.pauseDone - 0.3, speed: 6, badge: "speed-6" },
    { src: "owner", from: O.pauseDone - 0.3, to: O.pauseDone + 1.6, speed: 1 },
  ], sfx: [{ type: "tick", at: O.pauseClick - O.console - 1.6 }, { type: "pause", at: O.pauseClick - O.console - 1.6 + 0.9 + (O.pauseDone - O.pauseClick - 1.2) / 6 + 0.1 }] }),
  click({ id: "paused", vo: "paused", src: "owner", clickAt: O.buyClick, doneAt: O.buyDone, speed: 4, minPost: 2.6, cap: "cap-paused", sfxOut: "refuse" }),
  straight({ id: "resumed", vo: "resumed", cap: "cap-resume", parts: [
    { src: "owner", from: O.resumeClick - 0.9, to: O.resumeClick + 0.9, speed: 1 },
    { src: "owner", from: O.resumeClick + 0.9, to: O.resumeDone - 0.3, speed: 8, badge: "speed-8" },
    { src: "owner", from: O.resumeDone - 0.3, to: O.resumeDone + 1.4, speed: 1 },
  ], sfx: [{ type: "tick", at: 0.9 }, { type: "resume", at: 1.8 + (O.resumeDone - O.resumeClick - 1.2) / 8 + 0.1 }] }),
  motion("built", ["built"], { tail: 1.2, data: { txs: [["payment", tx(LINKS.buy)], ["impersonation proof", tx(LINKS.impersonate)], ["incident", tx(LINKS.overspend)]] },
    cues: { registry: ["built", "registry"], badges: ["built", "badges"], x402: ["built", "x"], sponsored: ["built", "sponsored"], seller: ["built", "for"], middleware: ["built", "middleware"] } }),
  motion("honest", ["honest"], { cues: { testnet: ["honest", "testnet"], chain: ["honest", "chain"], gate: ["honest", "gate"] } }),
  motion("close", ["close"], { tail: 0.6, cues: { clock: ["close", "two"], thistime: ["close", "this"], impostor: ["close", "impostor"], overspend: ["close", "overspend"], money: ["close", "money"] } }),
  motion("end", ["tagline"], { lead: 0.5, tail: 2.5, cues: { every: ["tagline", "every"] }, sfx: [{ type: "boom", at: 0.45 }] }),
];
