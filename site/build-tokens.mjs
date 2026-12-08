// Writes tokens.css from tokens.json and checks contrast for both themes. Run: node build-tokens.mjs
import { readFileSync, writeFileSync } from "node:fs";
const t = JSON.parse(readFileSync(new URL("./tokens.json", import.meta.url)));
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const vars = (theme) => Object.entries(t.color).map(([k, v]) => `  --${k}: ${v[theme]};`).join("\n");
const css = `/* Generated from tokens.json by build-tokens.mjs. Do not edit. */
:root, :root[data-theme="dark"] {\n${vars("dark")}\n  color-scheme: dark;\n}
:root[data-theme="light"] {\n${vars("light")}\n  color-scheme: light;\n}
@media (prefers-color-scheme: light) { :root:not([data-theme]) {\n${vars("light")}\n  color-scheme: light;\n} }
`;
writeFileSync(new URL("./public/tokens.css", import.meta.url), css);
const text = ["ink", "ink-muted", "ink-faint"], surfaces = ["bg", "panel", "raised"];
const pairs = [];
for (const th of ["dark", "light"]) {
  const c = (k) => t.color[k][th];
  for (const f of text) for (const s of surfaces) pairs.push([th, f, s, ratio(c(f), c(s)), 4.5]);
  for (const f of ["pass", "reject", "warn"]) { for (const s of surfaces) pairs.push([th, f, s, ratio(c(f), c(s)), 4.5]); pairs.push([th, f, `${f}-soft`, ratio(c(f), c(`${f}-soft`)), 4.5]); }
  pairs.push([th, "on-ink", "ink", ratio(c("on-ink"), c("ink")), 4.5]);
  pairs.push([th, "line-strong (control border)", "bg", ratio(c("line-strong"), c("bg")), 3]);
  pairs.push([th, "line-strong (control border)", "panel", ratio(c("line-strong"), c("panel")), 3]);
  pairs.push([th, "focus", "bg", ratio(c("focus"), c("bg")), 3]);
}
let bad = 0;
for (const [th, f, s, r, need] of pairs) { const ok = r >= need; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${th.padEnd(5)} ${f.padEnd(30)} on ${s.padEnd(12)} ${r.toFixed(2)} (need ${need})`); }
console.log(bad ? `${bad} failing` : `all ${pairs.length} pairs pass`);
process.exit(bad ? 1 : 0);
