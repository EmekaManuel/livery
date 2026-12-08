// Renders one segment (title cards or footage with captions) to out/seg-<id>.mp4, exactly `dur` seconds, 1920x1080 @ 30 fps.
import { ff } from "./lib.mjs";
const A = new URL("../assets/", import.meta.url).pathname;
const O = new URL("../out/", import.meta.url).pathname;
const FADE = 0.14;

/**
 * seg.stills: [[pngName, startSeconds], ...]   title cards that reveal in steps (first start must be 0)
 * seg.parts:  [{ src, from, to, speed, badge }] footage cuts; `badge` names a speed overlay PNG
 * seg.caps:   [{ png, at, until }]               lower-third overlays, seconds from the segment start
 */
export function renderSegment(seg, dur) {
  const inputs = [], chains = [];
  let v = "";
  if (seg.stills) {
    const st = seg.stills;
    st.forEach(([name, t], j) => {
      const len = (j < st.length - 1 ? st[j + 1][1] - t + 0.2 : dur - t);
      inputs.push("-loop", "1", "-framerate", "30", "-t", len.toFixed(3), "-i", `${A}cards/${name}.png`);
      chains.push(`[${j}:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p[s${j}]`);
    });
    let last = "s0";
    for (let j = 1; j < st.length; j++) { chains.push(`[${last}][s${j}]xfade=transition=fade:duration=0.2:offset=${st[j][1].toFixed(3)}[x${j}]`); last = `x${j}`; }
    v = last;
  } else {
    seg.parts.forEach((p, j) => {
      inputs.push("-i", `${A}footage/${p.src}.webm`);
      const mask = p.src === "scenes" || p.src === "owner"; // paint over the corner beacon with the nav bar next to it
      chains.push(`[${j}:v]trim=start=${p.from}:end=${p.to},setpts=(PTS-STARTPTS)/${p.speed ?? 1},fps=30,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p${mask ? `,split[m${j}a][m${j}b];[m${j}b]crop=24:24:40:0[m${j}c];[m${j}a][m${j}c]overlay=0:0` : ""}[p${j}]`);
    });
    chains.push(`${seg.parts.map((_, j) => `[p${j}]`).join("")}concat=n=${seg.parts.length}:v=1:a=0[cat]`);
    v = "cat";
    // freeze the last frame if the cuts are shorter than the segment
    chains.push(`[${v}]tpad=stop_mode=clone:stop_duration=${dur.toFixed(3)}[pad]`);
    v = "pad";
    // overlays: a "sped up" badge over each accelerated part
    let t = 0;
    const over = [...(seg.caps ?? [])];
    seg.parts.forEach((p) => { const d = (p.to - p.from) / (p.speed ?? 1); if (p.badge) over.push({ png: p.badge, at: t + 0.1, until: t + d - 0.05 }); t += d; });
    var overlays = over;
  }
  const n0 = inputs.filter((x) => x === "-i").length;
  (overlays ?? seg.caps ?? []).forEach((c, j) => {
    inputs.push("-loop", "1", "-framerate", "30", "-i", `${A}cards/${c.png}.png`);
    const idx = n0 + j;
    chains.push(`[${idx}:v]format=rgba,fade=t=in:st=${c.at}:d=0.25:alpha=1[o${j}]`);
    chains.push(`[${v}][o${j}]overlay=enable='between(t,${c.at},${c.until})':shortest=0[v${j}]`);
    v = `v${j}`;
  });
  chains.push(`[${v}]fade=t=in:st=0:d=${FADE},fade=t=out:st=${(dur - FADE).toFixed(3)}:d=${FADE},trim=duration=${dur.toFixed(3)},setpts=PTS-STARTPTS[out]`);
  ff([...inputs, "-filter_complex", chains.join(";"), "-map", "[out]", "-t", dur.toFixed(3), "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", `${O}seg-${seg.id}.mp4`]);
}
