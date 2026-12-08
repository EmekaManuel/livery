// Narration with ElevenLabs (voice Victor Hopo). Each line of assets/script.json becomes assets/vo11/<id>.mp3, a 48 kHz WAV
// for the mix, and <id>.words.json with when each word starts and ends. Lines whose text has not changed are skipped.
//   node scripts/tts.mjs [id ...]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const R = new URL("../", import.meta.url).pathname;
const KEY = readFileSync(`${R}.env`, "utf8").match(/ELEVENLABS_API_KEY=(\S+)/)?.[1];
if (!KEY) throw new Error("ELEVENLABS_API_KEY is missing from demo-video/.env");
const VOICE = process.env.VOICE_ID ?? "neMPCpWtBwWZhxEC8qpe"; // Victor Hopo, African male. Earlier: Emeka Manuel clone fnFGkSWV75kyvsWuj8Oc, Altair J8nQooHdFHNtqTJhRnnF
const MODEL = process.env.TTS_MODEL ?? "eleven_v3";
const lines = JSON.parse(readFileSync(`${R}assets/script.json`, "utf8"));
const TEMPO = Number(process.env.TEMPO ?? 1.1); // narration is sped up this much, pitch kept, to fit 3 minutes
const local = process.argv.includes("--local"); // only remake the WAVs and timings from the downloaded MP3s
const only = process.argv.slice(2).filter((a) => a !== "--local");

/** MP3 -> 48 kHz WAV at TEMPO; word times scaled to match. */
function finish(base, raw) {
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", `${base}.mp3`, "-af", `atempo=${TEMPO}`, "-ar", "48000", "-ac", "1", `${base}.wav`]);
  const meta = JSON.parse(readFileSync(raw, "utf8"));
  meta.tempo = TEMPO;
  meta.words = meta.rawWords.map((w) => ({ w: w.w, start: +(w.start / TEMPO).toFixed(3), end: +(w.end / TEMPO).toFixed(3) }));
  writeFileSync(`${base}.json`, JSON.stringify(meta, null, 1));
}
if (local) {
  for (const { id } of lines) { const base = `${R}assets/vo11/${id}`; const m = JSON.parse(readFileSync(`${base}.json`, "utf8")); if (!m.rawWords) { m.rawWords = m.words; writeFileSync(`${base}.json`, JSON.stringify(m, null, 1)); } finish(base, `${base}.json`); }
  console.log("retimed at", TEMPO);
  process.exit(0);
}

for (const { id, text } of lines) {
  if (only.length && !only.includes(id)) continue;
  const base = `${R}assets/vo11/${id}`;
  const hash = createHash("sha256").update(`${VOICE}|${MODEL}|${text}`).digest("hex").slice(0, 16);
  if (!only.length && existsSync(`${base}.json`) && JSON.parse(readFileSync(`${base}.json`, "utf8")).hash === hash) continue;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.8, use_speaker_boost: true } }),
  });
  if (!res.ok) throw new Error(`${id}: ${res.status} ${await res.text()}`);
  const body = await res.json();
  writeFileSync(`${base}.mp3`, Buffer.from(body.audio_base64, "base64"));
  const a = body.alignment ?? body.normalized_alignment;
  // characters -> words with start and end times
  const words = [];
  let cur = null;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) { words.push(cur); cur = null; } return; }
    if (!cur) cur = { w: "", start: a.character_start_times_seconds[i] };
    cur.w += ch; cur.end = a.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  writeFileSync(`${base}.json`, JSON.stringify({ id, text, hash, voice: VOICE, model: MODEL, rawWords: words }, null, 1));
  finish(base, `${base}.json`);
  const dur = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `${base}.wav`]).toString().trim();
  console.log(id, `${dur}s`, `${words.length} words`, `last word ends ${words.at(-1)?.end}`);
}
