// Reads the corner beacon from a recording and writes when each event happened on the video's own clock.
//   node scripts/events.mjs   ->  assets/events.json: { take: [{ t, c }] } with c in click | start | done | loaded
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const A = new URL("../assets/", import.meta.url).pathname;
const FPS = 25;
const classify = (r, g, b) => (r > 170 && g < 110 && b < 110 ? "click" : g > 170 && r < 110 && b < 110 ? "done" : b > 170 && r < 110 && g < 110 ? "start" : r > 170 && g > 170 && b < 110 ? "loaded" : null);
const result = {};
for (const take of ["scenes", "owner"]) {
  const raw = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", `${A}footage/${take}.webm`, "-vf", `fps=${FPS},crop=4:4:1:1,scale=1:1:flags=area,format=rgb24`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 28 });
  const events = [];
  let prev = null;
  for (let i = 0; i < raw.length / 3; i++) {
    const c = classify(raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]);
    if (c && c !== prev) events.push({ t: +(i / FPS).toFixed(2), c });
    prev = c;
  }
  result[take] = events;
  console.log(take, events.map((e) => `${e.c}@${e.t}`).join(" "));
}
writeFileSync(`${A}events.json`, JSON.stringify(result, null, 2));
