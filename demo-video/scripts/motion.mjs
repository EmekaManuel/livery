// Draws the motion segments frame by frame from assets/stage.html and encodes each to out/seg-<id>.mp4 (30 fps).
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";

const R = new URL("../", import.meta.url).pathname;
const FPS = 30;

export async function renderMotion(segments, { only } = {}) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`file://${R}assets/stage.html`);
  await page.evaluate(() => document.fonts.ready);
  for (const seg of segments) {
    if (!seg.motion || (only && !only.includes(seg.id))) continue;
    await page.evaluate(([id, cues, data]) => window.setup(id, cues, data), [seg.motion, seg.cues, seg.data ?? {}]);
    const ff = spawn("ffmpeg", ["-nostdin", "-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
      "-vf", `fade=t=in:st=0:d=0.12,fade=t=out:st=${(seg.dur - 0.12).toFixed(3)}:d=0.12`, "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(FPS), `${R}out/seg-${seg.id}.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
    const frames = Math.round(seg.dur * FPS);
    for (let n = 0; n < frames; n++) {
      await page.evaluate((t) => window.render(t), n / FPS);
      const jpg = await page.screenshot({ type: "jpeg", quality: 94 });
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end();
    await new Promise((r, j) => ff.on("close", (c) => (c === 0 ? r() : j(new Error(`ffmpeg ${c} on ${seg.id}`)))));
    console.log("motion", seg.id, frames, "frames");
  }
  await browser.close();
}

/** Renders single frames for review: node scripts/motion.mjs still <segment> <t> [<t> ...] */
if (process.argv[2] === "still") {
  const { SEGMENTS } = await import("./plan.mjs");
  const seg = SEGMENTS.find((s) => s.id === process.argv[3]);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`file://${R}assets/stage.html`);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(([id, cues, data]) => window.setup(id, cues, data), [seg.motion, seg.cues, seg.data ?? {}]);
  for (const t of process.argv.slice(4)) {
    await page.evaluate((x) => window.render(x), Number(t));
    await page.screenshot({ path: `/private/tmp/claude-501/s/440753897863/scratchpad/f/m_${seg.id}_${t}.png` });
  }
  await browser.close();
  console.log("stills done");
}
