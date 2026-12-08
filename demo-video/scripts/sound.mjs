// Music and sound effects from ElevenLabs, sized to the cut. Cached: delete a file to make it again.
//   node scripts/sound.mjs            -> assets/music-el.mp3, assets/sfx/*.mp3
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { SEGMENTS } from "./plan.mjs";

const R = new URL("../", import.meta.url).pathname;
const KEY = readFileSync(`${R}.env`, "utf8").match(/ELEVENLABS_API_KEY=(\S+)/)?.[1];
const H = { "xi-api-key": KEY, "content-type": "application/json" };
const start = (id) => { let t = 0; for (const s of SEGMENTS) { if (s.id === id) return t; t += s.dur; } throw new Error(id); };
const total = SEGMENTS.reduce((n, s) => n + s.dur, 0);
const ms = (a, b) => Math.round((b - a) * 1000);

if (!existsSync(`${R}assets/music-el.mp3`)) {
  const cuts = [0, start("why"), start("livery"), start("replay"), start("built"), start("close"), total + 1.5];
  const sec = (name, styles, avoid, i) => ({ section_name: name, positive_local_styles: styles, negative_local_styles: avoid, duration_ms: ms(cuts[i], cuts[i + 1]), lines: [] });
  const composition_plan = {
    positive_global_styles: ["instrumental", "cinematic electronic", "modern tech product film", "minimal", "clean mix", "leaves space for a voiceover"],
    negative_global_styles: ["vocals", "lyrics", "choir", "busy drums", "EDM drop", "cheesy", "lo-fi hiss"],
    sections: [
      sec("Night", ["late night tension", "sparse ticking pulse like a clock", "low sub drone", "muted dark piano notes", "slowly growing unease", "quiet"], ["drums", "bright", "happy"], 0),
      sec("Why", ["suspended", "still", "single sustained pad", "thoughtful", "very quiet"], ["drums", "melody"], 1),
      sec("Reveal", ["warm lift", "confident major chords arrive", "sense of arrival", "soft swell"], ["dark", "aggressive"], 2),
      sec("Live demo", ["driving steady pulse around 100 bpm", "focused and confident", "light arpeggiated synth", "soft kick", "consistent energy", "understated"], ["big drops", "vocals", "loud lead melody"], 3),
      sec("Built", ["steady", "lighter", "optimistic", "same pulse thinning out"], ["drops"], 4),
      sec("Morning", ["warm resolution", "sunrise", "uplifting chords", "ends on one sustained chord that rings out"], ["abrupt ending", "drums"], 5),
    ],
  };
  const res = await fetch("https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128", { method: "POST", headers: H, body: JSON.stringify({ composition_plan, model_id: "music_v1" }) });
  if (!res.ok) console.log("music:", res.status, (await res.text()).slice(0, 400));
  else { writeFileSync(`${R}assets/music-el.mp3`, Buffer.from(await res.arrayBuffer())); writeFileSync(`${R}assets/music-plan.json`, JSON.stringify(composition_plan, null, 1)); console.log("music written", cuts.map((c) => c.toFixed(1)).join(" ")); }
}

const SFX = {
  boom: ["deep cinematic sub bass impact hit with a short clean tail, modern trailer", 2.5],
  glitch: ["short digital glitch stutter, data corruption, electronic", 0.8],
  thud: ["single low muffled thud, tense, cinematic, like a heartbeat", 1.0],
  rewind: ["fast tape rewind whoosh, time running backwards", 1.6],
};
for (const [name, [text, duration_seconds]] of Object.entries(SFX)) {
  const file = `${R}assets/sfx/${name}.mp3`;
  if (existsSync(file)) continue;
  const res = await fetch("https://api.elevenlabs.io/v1/sound-generation", { method: "POST", headers: H, body: JSON.stringify({ text, duration_seconds, prompt_influence: 0.6 }) });
  if (!res.ok) { console.log("sfx", name, res.status, (await res.text()).slice(0, 300)); continue; }
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  console.log("sfx", name);
}
