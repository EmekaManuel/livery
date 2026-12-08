// Small helpers shared by build.mjs: ffmpeg/ffprobe wrappers, WAV I/O, and the sound-effect synth.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

export const SR = 48000;
export const ff = (args, opts = {}) => execFileSync("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", ...args], { maxBuffer: 1 << 30, ...opts });
export const probe = (file) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());

/** Reads any audio file as mono float samples at 48 kHz. */
export function readMono(file) {
  const raw = ff(["-i", file, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"]);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

export function writeWav(file, channels, seconds) {
  const n = Math.floor(seconds * SR), ch = channels.length, buf = Buffer.alloc(n * ch * 2);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((channels[c][i] ?? 0) * 32767))), (i * ch + c) * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + buf.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * ch * 2, 28); h.writeUInt16LE(ch * 2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(buf.length, 40);
  writeFileSync(file, Buffer.concat([h, buf]));
}

/** Short interface sounds, synthesised. Each returns samples starting at t = 0. */
const tone = (f, secs, decay, amp, harm = 0) => {
  const n = Math.floor(secs * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = (Math.sin(2 * Math.PI * f * t) + harm * Math.sin(4 * Math.PI * f * t)) * Math.exp(-decay * t) * Math.min(1, t * 600) * amp; }
  return o;
};
const add = (a, b, at = 0) => { const o = new Float32Array(Math.max(a.length, b.length + Math.floor(at * SR))); o.set(a); for (let i = 0; i < b.length; i++) o[i + Math.floor(at * SR)] += b[i]; return o; };
export const SFX = {
  tick: () => add(tone(2400, 0.06, 90, 0.5), tone(1200, 0.08, 70, 0.35)),
  allow: () => add(tone(880, 0.6, 5, 0.4, 0.2), tone(1318.5, 0.8, 4.5, 0.32, 0.2), 0.11),
  refuse: () => { const t = tone(98, 0.5, 7, 0.9, 0.3); const n = new Float32Array(Math.floor(0.12 * SR)); let s = 7; for (let i = 0; i < n.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; n[i] = ((s / 2 ** 32) * 2 - 1) * Math.exp(-40 * (i / SR)) * 0.16; } return add(t, n); },
  pause: () => add(tone(523, 0.35, 8, 0.4, 0.2), tone(392, 0.5, 7, 0.4, 0.2), 0.12),
  resume: () => add(tone(392, 0.35, 8, 0.4, 0.2), tone(587, 0.6, 6, 0.4, 0.2), 0.12),
  whoosh: () => { const n = Math.floor(0.5 * SR), o = new Float32Array(n); let s = 3, lp = 0; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; const w = (s / 2 ** 32) * 2 - 1; const t = i / n; lp += (0.04 + 0.35 * Math.sin(Math.PI * t)) * (w - lp); o[i] = lp * Math.sin(Math.PI * t) ** 2 * 0.9; } return o; },
};
