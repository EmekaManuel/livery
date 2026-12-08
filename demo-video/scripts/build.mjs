// Builds final-demo.mp4: renders every segment, lays narration, music and effects on one timeline, mixes and muxes.
//   node scripts/build.mjs [--skip-video] [--only id,id]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { ff, probe, readMono, writeWav, SFX, SR } from "./lib.mjs";
import { renderSegment } from "./render-segment.mjs";
import { renderMotion } from "./motion.mjs";
import { SEGMENTS } from "./plan.mjs";

const R = new URL("../", import.meta.url).pathname;
mkdirSync(`${R}out`, { recursive: true });
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const only = arg("--only")?.split(",");

// 1. timeline
let clock = 0;
const plan = SEGMENTS.map((seg) => { const p = { ...seg, start: clock }; clock += seg.dur; return p; });
const TOTAL = clock;
console.log("timeline", plan.map((p) => `${p.id}@${p.start.toFixed(1)}+${p.dur.toFixed(1)}`).join(" "), "total", TOTAL.toFixed(1));

// 2. video
if (!process.argv.includes("--skip-video")) {
  await renderMotion(plan, { only });
  for (const p of plan) if (p.parts && (!only || only.includes(p.id))) { renderSegment(p, p.dur); console.log("footage", p.id); }
}
writeFileSync(`${R}out/concat.txt`, plan.map((p) => `file 'seg-${p.id}.mp4'`).join("\n") + "\n");
ff(["-f", "concat", "-safe", "0", "-i", `${R}out/concat.txt`, "-c", "copy", `${R}out/video.mp4`]);

// 3. narration track (ElevenLabs, voice Altair)
const voice = new Float32Array(Math.ceil((TOTAL + 2) * SR));
for (const p of plan) for (const v of p.voices) {
  const s = readMono(`${R}assets/vo11/${v.id}.wav`), at = Math.round((p.start + v.at) * SR);
  for (let i = 0; i < s.length && at + i < voice.length; i++) voice[at + i] += s[i];
}
writeWav(`${R}out/vo-raw.wav`, [voice], TOTAL + 2);

// 4. effects track: synthesised interface sounds, plus ElevenLabs effects for the story beats
const FILES = { boom: 0.9, glitch: 0.55, thud: 0.8, rewind: 0.6 };
const fx = new Float32Array(voice.length);
for (const p of plan) for (const e of p.sfx ?? []) {
  const s = FILES[e.type] != null ? readMono(`${R}assets/sfx/${e.type}.mp3`).map((x) => x * FILES[e.type]) : SFX[e.type]();
  const at = Math.round((p.start + e.at) * SR);
  for (let i = 0; i < s.length && at + i < fx.length; i++) fx[at + i] += s[i] * (e.gain ?? 1);
}
writeWav(`${R}out/fx.wav`, [fx], TOTAL + 2);

// 5. music: the ElevenLabs score if present, else the synthesised bed
let music = `${R}assets/music-el.mp3`;
if (!existsSync(music)) { execFileSync("node", [`${R}scripts/music.mjs`, String(Math.ceil(TOTAL + 2))]); music = `${R}assets/music.wav`; }

// 6. mix: voice up front, music ducked under it, effects; -16 LUFS integrated, -1.5 dBTP
const filter = [
  "[0:a]highpass=f=60,acompressor=threshold=-20dB:ratio=2.5:attack=5:release=120:makeup=3,aformat=sample_fmts=fltp:channel_layouts=stereo[vo]",
  "[vo]asplit=2[vo1][vo2]",
  `[1:a]aresample=48000,volume=0.42,apad,atrim=duration=${(TOTAL + 2).toFixed(3)},afade=t=out:st=${(TOTAL - 2.5).toFixed(3)}:d=2.5,aformat=channel_layouts=stereo[mu]`,
  "[mu][vo2]sidechaincompress=threshold=0.03:ratio=6:attack=30:release=650:makeup=1[duck]",
  "[2:a]volume=0.5,aformat=channel_layouts=stereo[fx]",
  "[vo1][duck][fx]amix=inputs=3:normalize=0:duration=first[mix]",
  `[mix]atrim=duration=${TOTAL.toFixed(3)},afade=t=in:st=0:d=0.3,afade=t=out:st=${(TOTAL - 0.4).toFixed(3)}:d=0.4,loudnorm=I=-16:TP=-1.5:LRA=11[aud]`,
].join(";");
ff(["-i", `${R}out/vo-raw.wav`, "-i", music, "-i", `${R}out/fx.wav`, "-filter_complex", filter, "-map", "[aud]", "-ar", "48000", "-c:a", "pcm_s16le", `${R}out/audio.wav`]);

// 7. subtitles from the spoken word timings, one cue per sentence
const stamp = (t) => { const ms = Math.round(t * 1000), f = (n, w) => String(n).padStart(w, "0"); return `${f(Math.floor(ms / 3600000), 2)}:${f(Math.floor(ms / 60000) % 60, 2)}:${f(Math.floor(ms / 1000) % 60, 2)},${f(ms % 1000, 3)}`; };
const say = (w) => w.replace(/^x$/, "x402").replace(/C-C-D/g, "CCD");
const srt = [];
for (const p of plan) for (const v of p.voices) {
  const { words } = JSON.parse(readFileSync(`${R}assets/vo11/${v.id}.json`, "utf8"));
  let cur = [];
  const flush = () => { if (!cur.length) return; const t0 = p.start + v.at + cur[0].start, t1 = p.start + v.at + cur.at(-1).end; srt.push({ t0, t1: t1 + 0.15, text: `${cur.map((w) => say(w.w)).join(" ").replace(/x402 four oh two/g, "x402").replace(/\.\.\./g, "…").replace(/two forty-seven/gi, "2:47").replace(/two fifty-one/gi, "2:51").replace(/two fifty-two/gi, "2:52").replace(/three oh four/gi, "3:04").replace(/two-CCD/g, "2 CCD")}` }); cur = []; };
  for (const w of words) { cur.push(w); if (/[.?!]$/.test(w.w) && !/\.\.\.$/.test(w.w)) flush(); }
  flush();
}
srt.forEach((c, i) => { if (srt[i + 1]) c.t1 = Math.min(c.t1, srt[i + 1].t0 - 0.03); });
writeFileSync(`${R}final-demo.srt`, srt.map((c, i) => `${i + 1}\n${stamp(c.t0)} --> ${stamp(c.t1)}\n${c.text}\n`).join("\n"));

// 8. mux
ff(["-i", `${R}out/video.mp4`, "-i", `${R}out/audio.wav`, "-i", `${R}final-demo.srt`, "-map", "0:v", "-map", "1:a", "-map", "2:s",
  "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
  "-c:a", "aac", "-b:a", "192k", "-c:s", "mov_text", "-metadata:s:s:0", "language=eng", "-t", TOTAL.toFixed(3), `${R}final-demo.mp4`]);
writeFileSync(`${R}out/plan.json`, JSON.stringify(plan.map(({ id, start, dur, voices }) => ({ id, start, dur, voices })), null, 1));
console.log("final", probe(`${R}final-demo.mp4`).toFixed(2), "s");
