// Synthesises the music bed (original, no samples): a slow chord pad, a sub, and a soft arpeggio with an echo.
// node scripts/music.mjs [seconds]  ->  assets/music.wav (48 kHz stereo 16-bit)
import { writeFileSync } from "node:fs";
const SR = 48000;
const secs = Number(process.argv[2] ?? 190);
const N = Math.floor(secs * SR);
const L = new Float32Array(N), R = new Float32Array(N);

const chords = [
  [110.0, 130.81, 164.81, 220.0],   // Am
  [87.31, 130.81, 174.61, 220.0],   // F
  [130.81, 164.81, 196.0, 261.63],  // C
  [98.0, 146.83, 196.0, 246.94],    // G
];
const CH = 10, LOOP = CH * chords.length, WIN = 14;
const env = (t, k) => { const u = (((t - CH * k + 2) % LOOP) + LOOP) % LOOP / WIN; return u < 1 ? Math.sin(Math.PI * u) ** 2 : 0; };

// pad + sub
let lpL = 0, lpR = 0;
const a = 1 - Math.exp(-2 * Math.PI * 1100 / SR);
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let l = 0, r = 0;
  for (let k = 0; k < chords.length; k++) {
    const e = env(t, k);
    if (e < 1e-4) continue;
    chords[k].forEach((f, j) => {
      const d = 1 + (j % 2 ? 0.0007 : -0.0007);
      const w = 2 * Math.PI * t;
      const s = Math.sin(w * f * d) + 0.35 * Math.sin(w * f * 2 * d + 0.5) + 0.12 * Math.sin(w * f * 3);
      const pan = 0.5 + 0.35 * Math.sin(w * 0.07 + j * 1.7);
      l += e * 0.11 * s * (1 - pan); r += e * 0.11 * s * pan;
    });
    const sub = Math.sin(2 * Math.PI * t * chords[k][0] / 2) * e * 0.16;
    l += sub; r += sub;
  }
  lpL += a * (l - lpL); lpR += a * (r - lpR);
  L[i] = lpL; R[i] = lpR;
}

// arpeggio plucks on 8ths at 75 bpm, one octave up, ping-pong, then a feedback echo
const STEP = 0.4, pattern = [0, 1, 2, 3, 2, 1, 2, 3];
const pl = new Float32Array(N), pr = new Float32Array(N);
for (let n = 0; n * STEP < secs - 1; n++) {
  const t0 = n * STEP;
  if (t0 < 12) continue;
  const k = Math.floor((t0 % LOOP) / CH);
  const f = chords[k][pattern[n % pattern.length]] * 2;
  const vol = 0.07 * Math.min(1, (t0 - 12) / 8) * (0.75 + 0.25 * ((n % 4) === 0));
  const i0 = Math.floor(t0 * SR), len = Math.floor(0.7 * SR);
  for (let i = 0; i < len && i0 + i < N; i++) {
    const t = i / SR, ev = Math.exp(-7 * t) * Math.min(1, t * 400);
    const s = (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) * ev * vol;
    const left = n % 2 === 0;
    pl[i0 + i] += left ? s : s * 0.35; pr[i0 + i] += left ? s * 0.35 : s;
  }
}
const dl = Math.floor(0.6 * SR), fb = 0.38;
for (let i = dl; i < N; i++) { pl[i] += pr[i - dl] * fb; pr[i] += pl[i - dl] * fb; }
for (let i = 0; i < N; i++) { L[i] += pl[i]; R[i] += pr[i]; }

// fade in and out, normalise to -3 dBFS peak
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR, g = Math.min(1, t / 3) * Math.min(1, (secs - t) / 5);
  L[i] *= g; R[i] *= g; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const scale = 0.708 / peak;
const buf = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * scale * 32767), i * 4); buf.writeInt16LE(Math.round(R[i] * scale * 32767), i * 4 + 2); }
const h = Buffer.alloc(44);
h.write("RIFF", 0); h.writeUInt32LE(36 + buf.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(buf.length, 40);
writeFileSync(new URL("../assets/music.wav", import.meta.url), Buffer.concat([h, buf]));
console.log("music", secs, "s");
