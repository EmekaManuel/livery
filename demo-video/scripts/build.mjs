// Builds final-demo.mp4: renders each segment, lays the narration, music and effects on one timeline, and muxes.
//   node scripts/build.mjs [--segments-only]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { ff, probe, readMono, writeWav, SFX, SR } from "./lib.mjs";
import { renderSegment } from "./render-segment.mjs";
import { SEGMENTS } from "./segments.mjs";

const R = new URL("../", import.meta.url).pathname;
mkdirSync(`${R}out`, { recursive: true });
const LEAD = 0.45, TAIL = 0.6;

// 1. timeline
let clock = 0;
const plan = SEGMENTS.map((seg) => {
  const vo = probe(`${R}assets/vo/${seg.vo}.wav`);
  const visual = seg.visual ?? 0;
  const dur = Math.max(visual, LEAD + vo + TAIL);
  const p = { ...seg, voDur: vo, dur, start: clock };
  clock += dur;
  return p;
});
const TOTAL = clock;
console.log("timeline", plan.map((p) => `${p.id}@${p.start.toFixed(1)}+${p.dur.toFixed(1)}`).join(" "), "total", TOTAL.toFixed(1));

// 2. video
if (!process.argv.includes("--skip-video")) for (const p of plan) { renderSegment(p, p.dur); console.log("segment", p.id); }
writeFileSync(`${R}out/concat.txt`, plan.map((p) => `file 'seg-${p.id}.mp4'`).join("\n") + "\n");
ff(["-f", "concat", "-safe", "0", "-i", `${R}out/concat.txt`, "-c", "copy", `${R}out/video.mp4`]);

// 3. narration track
const voice = new Float32Array(Math.ceil((TOTAL + 2) * SR));
for (const p of plan) { const s = readMono(`${R}assets/vo/${p.vo}.wav`); voice.set(s, Math.round((p.start + (p.lead ?? LEAD)) * SR)); }
writeWav(`${R}out/vo-raw.wav`, [voice], TOTAL + 2);

// 4. effects track
const fx = new Float32Array(voice.length);
for (const p of plan) for (const e of p.sfx ?? []) { const s = SFX[e.type](); const at = Math.round((p.start + e.at) * SR); for (let i = 0; i < s.length && at + i < fx.length; i++) fx[at + i] += s[i] * (e.gain ?? 1); }
writeWav(`${R}out/fx.wav`, [fx], TOTAL + 2);

// 5. music (regenerated to fit)
execFileSync("node", [`${R}scripts/music.mjs`, String(Math.ceil(TOTAL + 2))]);

// 6. mix: processed voice, ducked music, effects; -16 LUFS integrated, -1.5 dBTP
const filter = [
  "[0:a]highpass=f=70,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1.2:g=2,acompressor=threshold=-21dB:ratio=3:attack=4:release=90:makeup=5,aecho=0.9:0.6:28:0.10,aformat=sample_fmts=fltp:channel_layouts=stereo[vo]",
  "[vo]asplit=2[vo1][vo2]",
  `[1:a]volume=0.55,afade=t=out:st=${(TOTAL - 3.5).toFixed(3)}:d=3.5,aformat=channel_layouts=stereo[mu]`,
  "[mu][vo2]sidechaincompress=threshold=0.02:ratio=9:attack=25:release=700:makeup=1[duck]",
  "[2:a]volume=0.45,aformat=channel_layouts=stereo[fx]",
  "[vo1][duck][fx]amix=inputs=3:normalize=0:duration=first[mix]",
  `[mix]atrim=duration=${TOTAL.toFixed(3)},afade=t=in:st=0:d=0.8,afade=t=out:st=${(TOTAL - 0.5).toFixed(3)}:d=0.5,loudnorm=I=-16:TP=-1.5:LRA=9[aud]`,
].join(";");
ff(["-i", `${R}out/vo-raw.wav`, "-i", `${R}assets/music.wav`, "-i", `${R}out/fx.wav`, "-filter_complex", filter, "-map", "[aud]", "-ar", "48000", "-c:a", "pcm_s16le", `${R}out/audio.wav`]);

// 7. subtitles (one cue per sentence, time split by length)
const srt = [];
const stamp = (t) => { const ms = Math.round(t * 1000); const f = (n, w) => String(n).padStart(w, "0"); return `${f(Math.floor(ms / 3600000), 2)}:${f(Math.floor(ms / 60000) % 60, 2)}:${f(Math.floor(ms / 1000) % 60, 2)},${f(ms % 1000, 3)}`; };
for (const p of plan) {
  const text = readFileSync(`${R}assets/vo/${p.vo}.txt`, "utf8").trim();
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text];
  const total = sentences.reduce((n, s) => n + s.length, 0);
  let t = p.start + (p.lead ?? LEAD);
  for (const s of sentences) { const d = (s.length / total) * p.voDur; srt.push(`${srt.length + 1}\n${stamp(t)} --> ${stamp(t + d - 0.05)}\n${s.trim().replace(/x four oh two/g, "x402").replace(/C C D/g, "CCD")}\n`); t += d; }
}
writeFileSync(`${R}final-demo.srt`, srt.join("\n"));

// 8. mux
ff(["-i", `${R}out/video.mp4`, "-i", `${R}out/audio.wav`, "-i", `${R}final-demo.srt`, "-map", "0:v", "-map", "1:a", "-map", "2:s", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k", "-c:s", "mov_text", "-metadata:s:s:0", "language=eng", "-t", TOTAL.toFixed(3), `${R}final-demo.mp4`]);
console.log("final", probe(`${R}final-demo.mp4`).toFixed(2), "s");
writeFileSync(`${R}out/plan.json`, JSON.stringify(plan.map(({ id, start, dur, voDur }) => ({ id, start, dur, voDur })), null, 2));
