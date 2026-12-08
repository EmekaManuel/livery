// Builds the three static pages into public/. Run: node build.mjs
import { writeFileSync } from "node:fs";
const GH = "https://github.com/EmekaManuel/livery";
const EXP = "https://ccdexplorer.io/testnet";
const tx = (h, label = h.slice(0, 8) + "…") => `<a class="mono" href="${EXP}/transaction/${h}" target="_blank" rel="noreferrer">${label}</a>`;
const T = {
  paid: "e786437733ab2dd6f940895ff248324769f7f6ad1b1b0afe3770656dcecb0281",
  proof: "e6e5469bcfd1f0360a8d1c14fca246a6b4262271876494f48da5255ac46332e9",
  proof1: "38664a5b6ac068c34ba435049e8ab54a41d5e38de9bce91ddbd9eef7ee66570d",
  anchor: "89c3e46b60e3301d358f7b81d8fb9ff3f481fd8b1b45523527d471cfa37126dd",
  pause: "bac88050c7ab84825a30dbe7b6f5d88e9ee51d09c4099d7112c128ad77dd8b05",
  revoke: "a7d2e4eaf5c7f7bbcfe12e859be4d0911dc95171d4569b49a0cf0cb338f71451",
  leash: "8edc5957c1f15a4fa4183c00a94dac19854b61fba2902e645878481d74aec444",
  mandate: "a24d15a052f63145565f81d31d891f507a801ddf94e152818d794f723687821f",
  register: "8d4fca039b17189ebfaeb7fb5806617839f97ac5a4ca19be42ad187e5bafc8ca",
  incident: "b9b5a91771b43a53cda0def9aebd889581b0ab75f532df6907cf11dbd30ae161",
};
const ICONS = {
  check: '<path d="M4 8.5 7 11.5 12.5 5"/>', x: '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>', pause: '<path d="M6 4.5v7M10 4.5v7"/>',
  arrow: '<path d="M3.5 8h9M9 4.5 12.5 8 9 11.5"/>', gh: '<path d="M6 13c-3 1-3-1.5-4.5-2M10 14v-2.2c0-.6.1-1-.4-1.5 2-.2 4-1 4-4.3 0-1-.3-1.800-1-2.500.2-.7.2-1.600-.1-2.300 0 0-.8-.2-2.400.9a8 8 0 0 0-4.200 0C4.300 1.100 3.500 1.300 3.500 1.300c-.3.700-.3 1.600-.1 2.300-.7.700-1 1.500-1 2.500 0 3.300 2 4.100 4 4.300-.4.400-.5.900-.4 1.500V14"/>',
  key: '<circle cx="5.500" cy="10.500" r="2.500"/><path d="M7.300 8.700 13 3M11 5l2 2"/>', shield: '<path d="M8 1.500 13.500 3.500v4c0 3-2.300 5.500-5.500 7-3.200-1.500-5.500-4-5.500-7v-4Z"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.500V11M8 5.200v.1"/>', ext: '<path d="M6 3.500H3.500v9h9V10M9 3.500h3.500V7M12.500 3.500 7.500 8.500"/>', moon: '<path d="M13 9.500A5.500 5.500 0 1 1 6.500 3 4.500 4.500 0 0 0 13 9.500Z"/>',
};
const ic = (n) => `<svg class="i" viewBox="0 0 16 16" aria-hidden="true">${ICONS[n]}</svg>`;
const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill-rule="evenodd" d="M14 0H50A14 14 0 0 1 64 14V50A14 14 0 0 1 50 64H14A14 14 0 0 1 0 50V14A14 14 0 0 1 14 0Z M0 44 32 20 64 44 64 60 32 36 0 60Z"/></svg>';
const badge = (tone, word) => `<span class="badge ${tone}">${ic({ pass: "check", reject: "x", warn: "pause", neutral: "info" }[tone])}${word}</span>`;

const page = ({ title, desc, body, current }) => `<!doctype html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}">
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;else if(matchMedia("(prefers-color-scheme: light)").matches)document.documentElement.dataset.theme="light"}catch(e){}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/styles.css">
<link rel="preload" href="/fonts/geist.woff2" as="font" type="font/woff2" crossorigin></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="hdr"><div class="wrap">
<a class="logo" href="/" aria-label="Livery home">${MARK}livery</a>
<nav aria-label="Main">${[["/", "Overview"], ["/evidence.html", "Evidence"], ["/design.html", "Design system"]].map(([h, l]) => `<a href="${h}"${h === current ? " aria-current=page" : ""}>${l}</a>`).join("")}<a href="${GH}/blob/main/docs/PRODUCTION.md" target="_blank" rel="noreferrer">Path to mainnet</a></nav>
<div class="cta"><button class="btn theme" id="theme" aria-label="Switch between dark and light">${ic("moon")}</button><a class="btn gh" href="${GH}" target="_blank" rel="noreferrer">${ic("gh")}GitHub</a><a class="btn primary" href="/evidence.html">Check the evidence</a></div>
</div></header>
<main id="main">${body}</main>
<footer><div class="wrap"><div class="grid">
<div><a class="logo" href="/">${MARK}livery</a><p style="margin-top:12px;max-width:280px">Every agent answers to someone.</p><p style="margin-top:16px"><span class="pill"><span class="live" style="width:6px;height:6px;border-radius:50%;background:var(--pass)"></span>Concordium testnet, no real money</span></p></div>
<div><h3>Product</h3><ul><li><a href="/">Overview</a></li><li><a href="/evidence.html">Evidence</a></li><li><a href="/design.html">Design system</a></li></ul></div>
<div><h3>Build</h3><ul><li><a href="${GH}">Source on GitHub</a></li><li><a href="https://www.npmjs.com/package/@manuelofthenorth/livery-gate">npm packages</a></li><li><a href="${GH}/blob/main/docs/PRODUCTION.md">Path to mainnet</a></li></ul></div>
<div><h3>On chain</h3><ul><li><a href="${EXP}/instance/13248/0">Livery Ledger &lt;13248,0&gt;</a></li><li><a href="${EXP}/instance/12802/0">CIS-8004 registry</a></li><li><a href="${EXP}/instance/12801/0">CIS-8 key bindings</a></li></ul></div>
</div><div class="fine"><span>Testnet only. Unaudited. Not financial software.</span><span>MIT licensed. Built for a Concordium hackathon, Dec 2026.</span></div></div></footer>
<script>document.getElementById("theme").addEventListener("click",function(){var r=document.documentElement,n=r.dataset.theme==="dark"?"light":"dark";r.dataset.theme=n;try{localStorage.setItem("theme",n)}catch(e){}})</script>
</body></html>`;

const feedRow = (v, tone, route, price, note) => `<tr><td>${badge(tone, v)}</td><td class="mono">${route}</td><td class="mono">${price}</td><td class="wrap-ok muted">${note}</td></tr>`;
const FEED = `<div class="panel window"><div class="bar"><span class="mono">GET /v1/market-brief · seller datadesk</span><span class="badge neutral">${ic("info")}Recorded run</span></div>
<div class="scroll"><table class="feed"><thead><tr><th>Verdict</th><th>Route</th><th>CCD</th><th>What happened</th></tr></thead><tbody>
${feedRow("ALLOW", "pass", "/v1/market-brief", "0.10", "Badge, key, mandate and wallet all check out. Paid and served.")}
${feedRow("MANDATE_EXCEEDED", "reject", "/v1/full-report", "2.00", "Owner's cap is 0.50 per call. An incident is filed on chain automatically.")}
${feedRow("BADGE_MISMATCH", "reject", "/v1/market-brief", "0.10", "A real user's key, not scout's. The Ledger contract proves who signed.")}
${feedRow("PAUSED", "warn", "/v1/market-brief", "0.10", "The owner paused scout. Its next request stops at the gate.")}
${feedRow("REVOKED", "reject", "/v1/market-brief", "0.10", "The owner revoked scout. The badge is retired for good.")}
</tbody></table></div><div class="bar" style="border-top:1px solid var(--line);border-bottom:0"><span class="muted">Recorded on Concordium testnet, 5 Dec 2026. Amounts are test CCD.</span><a href="/evidence.html">Transactions ${ic("arrow")}</a></div></div>`;

const CHECKS = [["Signature matches this request", "BAD_SIGNATURE"], ["Nonce is unused and unexpired", "NONCE_REUSED"], ["Key is bound to an account", "NOT_BOUND"], ["Key backs the badge it shows", "BADGE_MISMATCH"], ["Agent is active, not paused", "REVOKED / PAUSED"], ["Price is inside the mandate", "MANDATE_EXCEEDED"], ["Payment is from its wallet", "PAYER_MISMATCH"]];

const landing = `
<div class="wrap hero-wrap"><div class="hero-grid"><div>
<a class="pill" href="/evidence.html"><span class="badge pass" style="height:18px">${ic("check")}Live</span>Running on Concordium testnet <span class="muted">· read the evidence ${ic("arrow")}</span></a>
<h1 class="hero" style="margin-top:20px;max-width:880px">Every agent <span class="ac">answers</span> to someone.</h1>
<p class="lead" style="margin-top:20px">Livery is a gate for paid APIs. It checks that a calling agent holds the key behind its Concordium badge, keeps it inside its owner's spending limits, and lets the owner recall it.</p>
<div style="display:flex;gap:12px;margin-top:28px;flex-wrap:wrap"><a class="btn primary lg" href="${GH}#quickstart" target="_blank" rel="noreferrer">Run the demo<span class="kbd">↵</span></a><a class="btn lg" href="/evidence.html">Check it yourself</a></div>
<div class="proofs"><div><b>Impostors are proven</b>A smart contract checks the signature and records who signed.</div><div><b>Stolen keys get nothing</b>The agent's wallet needs two of three keys.</div><div><b>Owners can recall</b>Pause or revoke, and the next request fails.</div></div>
</div>${FEED}</div></div>

<section class="s" id="problem"><div class="wrap"><span class="eyebrow">01 · The problem</span><h2 class="display">Agents can pay. Nobody can tell <span class="ac">who</span> is paying.</h2>
<p class="sec-lead">An API that sells to agents over x402 gets paid, but a payment says nothing about the caller. Anyone can present another agent's badge. A key that leaks can drain the wallet behind it. And when something looks wrong, the owner has no switch that works before the money is gone.</p></div></section>

<section class="s" id="how"><div class="wrap"><span class="eyebrow">02 · How it works</span><h2 class="display">Four steps, checked in order.</h2>
<div class="steps" style="margin-top:32px">
<div class="panel step"><h3>The owner writes a mandate</h3><p>Per-call and daily caps, allowed sellers and payees, expiry. Stored on chain in the Agent Registry.</p><div class="chain"><div><span>maxPerCall</span><span>0.50</span></div><div><span>maxPerDay</span><span>5.00</span></div><div><span>expires</span><span>2026-12-31</span></div></div></div>
<div class="panel step"><h3>The agent signs each request</h3><p>A one-time challenge, bound to the badge, route and expiry. The gate checks the key backs that badge.</p><div class="chain"><div><span>nonce</span><span>one use</span></div><div><span>expiry</span><span>60 s</span></div></div></div>
<div class="panel step"><h3>Two keys pay</h3><p>The agent signs a CCD transfer. A separate guard co-signs only what the mandate allows.</p><div class="chain"><div><span>agent</span><span>key 1</span></div><div><span>guard</span><span>key 2</span></div></div></div>
<div class="panel step"><h3>Everything is on record</h3><p>Every verdict is a receipt. Batches are anchored on chain, and incidents are filed against the agent.</p><div class="chain"><div><span>receipts</span><span>Merkle root</span></div><div><span>incident</span><span>on chain</span></div></div></div>
</div></div></section>

<section class="s" id="mechanism"><div class="wrap"><span class="eyebrow">03 · The core mechanism</span><h2 class="display">A wallet the agent <span class="ac">cannot</span> empty.</h2>
<p class="sec-lead">The agent's Concordium account needs two of three keys. The chain enforces that, not our servers.</p>
<div class="keys" style="margin-top:32px">
<div class="panel key on"><div class="kicker">${ic("key")}<b>Agent key</b>${badge("pass", "SIGNS")}</div><p class="muted">Held by the agent. Alone it moves nothing: the chain refuses it.</p></div>
<div class="panel key on"><div class="kicker">${ic("shield")}<b>Guard key</b>${badge("pass", "SIGNS")}</div><p class="muted">Held by a separate service. It signs only listed payees, within caps, for an active agent.</p></div>
<div class="panel key"><div class="kicker">${ic("key")}<b>Owner key</b>${badge("neutral", "RESERVE")}</div><p class="muted">Held by the owner, to replace a key together with the guard.</p></div></div>
<div class="two"><div><h3 style="font-size:16px;line-height:24px">The gate's checks, in order</h3><p class="muted" style="margin-top:4px">It stops at the first failure and says which.</p></div>
<div class="chain panel" style="background:var(--panel)">${CHECKS.map(([a, b], i) => `<div><span>${String(i + 1).padStart(2, "0")} ${a}</span><span class="muted">${b}</span></div>`).join("")}</div></div></div></section>

<section class="s" id="specs"><div class="wrap"><span class="eyebrow">04 · Evidence</span><h2 class="display">Measured on testnet, not <span class="ac">promised</span>.</h2>
<div class="stats" style="margin-top:32px">
<div class="panel stat"><span class="eyebrow">Paid call, two keys</span><b>735 NRG</b><span class="n">Fee paid by the sponsor, not the buyer</span></div>
<div class="panel stat"><span class="eyebrow">Automated tests</span><b>88</b><span class="n">Pass offline, 15 files</span></div>
<div class="panel stat"><span class="eyebrow">Demo, end to end</span><b>2 min</b><span class="n">99 s and 118 s runs, 5 Dec</span></div>
<div class="panel stat"><span class="eyebrow">Impostors that got through</span><b>0</b><span class="n">In every recorded run</span></div></div>
<p style="margin-top:20px"><a class="btn" href="/evidence.html">See every transaction ${ic("arrow")}</a></p></div></section>

<section class="s" id="trust"><div class="wrap"><span class="eyebrow">05 · Trust and limits</span><h2 class="display">What Livery does <span class="ac">not</span> do.</h2>
<div class="two" style="margin-top:32px">
<div class="banner">${ic("info")}<div><strong>Testnet only, unaudited.</strong><br>No mainnet keys or funds are used anywhere. The Ledger contract has tests but no independent review.</div></div>
<div class="banner">${ic("info")}<div><strong>The mandate is stored on chain but enforced by the gate and guard.</strong><br>A contract that enforces it on chain is future work, not built.</div></div>
<div class="banner">${ic("info")}<div><strong>A thief with the agent's wallet key</strong> can still make the guard pay listed sellers, up to the daily cap.</div></div>
<div class="banner">${ic("info")}<div><strong>Impersonation proofs</strong> cover ed25519 keys, must be filed within 10 minutes, and are impossible once an agent is revoked.</div></div></div></div></section>

<section class="s" id="developers"><div class="wrap"><span class="eyebrow">06 · Developers</span><h2 class="display">One middleware for sellers. One wrapper for buyers.</h2>
<div class="two"><pre class="code"><span class="c">// seller</span>
npm install @manuelofthenorth/livery-gate

const gate = createPaywall({
  audience: "api.example.com",
  payTo, facilitator,
});
app.get("/v1/report",
  gate.paid({ price: "0.10" }), handler);</pre>
<pre class="code"><span class="c">// buyer</span>
npm install @manuelofthenorth/livery-client

const buy = liveryFetch({
  badge, signer,
  audience: "api.example.com", pay,
});
await buy("https://api.example.com/v1/report");</pre></div></div></section>

<section class="s" id="faq"><div class="wrap"><span class="eyebrow">07 · Questions</span><h2 class="display">Plain answers.</h2><div class="faq" style="margin-top:24px">
<details><summary>Is this on mainnet?</summary><p>No. Everything runs on Concordium testnet with test CCD. The path to mainnet is written down, with costs and open work, in docs/PRODUCTION.md.</p></details>
<details><summary>Is the spending limit enforced by a smart contract?</summary><p>Not yet. The mandate is stored on chain, and the seller's gate and a separate guard enforce it. What the chain itself enforces is that the agent's wallet needs two of three keys.</p></details>
<details><summary>Does it work with standard x402?</summary><p>Yes. Payments use the x402 Concordium scheme in native CCD, with our own in-process facilitator paying the fee. We found no public hosted Concordium facilitator to test against.</p></details>
<details><summary>What if the guard goes down?</summary><p>The agent cannot pay. That is the design: it fails closed. In the demo the guard shares a machine with everything else, which shows the behaviour, not the separation.</p></details>
<details><summary>Can I try it?</summary><p>Yes, from the repository: install, run the quickstart, then the demo. The console that signs as the owner runs only on your own machine, which is why this site has no live controls.</p></details>
</div></div></section>

<div class="wrap"><div class="panel cta-band"><h2 class="display" style="max-width:none">See an impostor get <span class="ac">named</span>.</h2><p class="muted">Every claim on this site links to a transaction or a test.</p><div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center"><a class="btn primary lg" href="/evidence.html">Check the evidence</a><a class="btn lg" href="${GH}" target="_blank" rel="noreferrer">${ic("gh")}Star on GitHub</a></div></div></div>`;

const row = (what, result, hash, note = "") => `<tr><td>${what}</td><td class="muted">${result}${note}</td><td>${hash ? tx(hash) : "—"}</td></tr>`;
const evidence = `<div class="wrap" style="padding-top:64px"><span class="eyebrow">Evidence</span><h1 class="hero" style="font-size:48px;line-height:52px;margin-top:12px">Don't trust this site. <span class="ac">Check</span> the chain.</h1>
<p class="lead" style="margin-top:16px">Every row links to a Concordium testnet transaction. Open it in CCDExplorer and compare.</p>
<div class="banner" style="margin-top:24px">${ic("info")}<div><strong>All of this is testnet.</strong> The amounts are test CCD with no value. The runs were made by the team's own accounts, so they show the behaviour, not outside use.</div></div>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px;letter-spacing:-.02em">Recorded runs</h2>
<div class="panel scroll"><table><thead><tr><th>What</th><th>Result</th><th>Check it</th></tr></thead><tbody>
${row("scout's wallet changed to need two of three keys", "Agent key alone can no longer spend", T.leash)}
${row("Paid call signed by the agent and the guard", "0.10 test CCD; fee paid by the sponsor", T.paid)}
${row("An impostor presents scout's badge", "Refused with BADGE_MISMATCH; the Ledger contract proves the signer's account", T.proof)}
${row("An earlier impostor proof", "Same result on the first agent", T.proof1)}
${row("Receipts anchored", "Merkle root of a run's receipts written to the Ledger", T.anchor)}
${row("Owner pauses scout (sponsored)", "Its next request gets PAUSED; the owner paid no fee", T.pause)}
${row("Owner revokes an agent (sponsored)", "Its next request gets REVOKED, permanently", T.revoke)}
${row("Incident filed by hand", "Recorded on the Ledger against the agent", T.incident)}
${row("Mandate names the only allowed payee", "Guard signs for no other account", T.mandate)}
${row("Agent registered again after a revoke", "New badge, same two-key wallet", T.register)}
</tbody></table></div>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px;letter-spacing:-.02em">What it costs</h2>
<p class="muted" style="margin-bottom:16px">Energy used by our testnet transactions. The fee in CCD moves with the exchange rate. Mainnet energy price has not been read.</p>
<div class="panel scroll"><table><thead><tr><th>Transaction</th><th>Who pays</th><th>Energy (NRG)</th></tr></thead><tbody>
<tr><td>Paid call, two-key wallet</td><td class="muted">Sponsor</td><td class="mono">735</td></tr>
<tr><td>Pause, resume or change a mandate</td><td class="muted">Sponsor</td><td class="mono">2,400 to 2,900</td></tr>
<tr><td>Revoke</td><td class="muted">Sponsor</td><td class="mono">2,800</td></tr>
<tr><td>Anchor a batch of receipts</td><td class="muted">Seller</td><td class="mono">1,000 to 1,125</td></tr>
<tr><td>File an incident</td><td class="muted">Seller</td><td class="mono">1,000 to 1,150</td></tr>
<tr><td>Prove an impersonation</td><td class="muted">Seller</td><td class="mono">3,000 to 3,100</td></tr>
</tbody></table></div>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px;letter-spacing:-.02em">On chain</h2>
<div class="panel scroll"><table><tbody>
<tr><td>Livery Ledger (our contract)</td><td><a class="mono" href="${EXP}/instance/13248/0">&lt;13248,0&gt;</a></td></tr>
<tr><td>Agent Registry (CIS-8004)</td><td><a class="mono" href="${EXP}/instance/12802/0">&lt;12802,0&gt;</a></td></tr>
<tr><td>Key bindings (CIS-8)</td><td><a class="mono" href="${EXP}/instance/12801/0">&lt;12801,0&gt;</a></td></tr>
</tbody></table></div>
<p class="muted" style="margin-top:16px">More records and the full list: <a href="${GH}/blob/main/docs/testnet.md">docs/testnet.md</a>. Run it yourself: <a href="${GH}#quickstart">quickstart</a>.</p></div>`;

const SW = ["bg", "panel", "raised", "line", "line-strong", "ink", "ink-muted", "ink-faint", "pass", "reject", "warn", "focus"];
const design = `<div class="wrap" style="padding-top:64px"><div class="cover">${MARK.replace("<svg", '<svg class="big"')}<span class="word">livery</span></div>
<span class="eyebrow" style="display:block;margin-top:48px">Design system</span><h1 class="hero" style="font-size:48px;line-height:52px;margin-top:12px">Monochrome, <span class="ac">meaning</span> in colour.</h1>
<p class="lead" style="margin-top:16px">Positioning: the accountable gate for agent spending. The mark is a chevron cut from a block: a livery badge, the sign of whom a servant answers to. Colour appears only for verdicts.</p>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px">Principles</h2>
<div class="steps" style="grid-template-columns:repeat(5,1fr)">${["Words and icons for every status", "Colour means a verdict, nothing else", "Hairlines, not shadows", "Say what it does not do", "Every number is real or labelled"].map((p) => `<div class="panel step" style="padding:12px"><p style="color:var(--ink)">${p}</p></div>`).join("")}</div>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px">Colour</h2>
<div class="swatches">${SW.map((k) => `<div class="panel sw"><i style="background:var(--${k})"></i><span class="mono">--${k}</span></div>`).join("")}</div>
<p class="muted" style="margin-top:12px">50 text, icon and border pairs are checked for contrast in both themes by <code>build-tokens.mjs</code>: text 4.5:1, control borders and focus 3:1. Green and red mean good and bad only.</p>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px">Type</h2>
<div class="panel" style="padding:24px;display:grid;gap:16px"><div class="eyebrow">Eyebrow · Geist Mono 11</div><div style="font:600 40px/44px var(--sans);letter-spacing:-.03em">Display <span class="ac">accent</span> 40</div><div style="font:600 24px/30px var(--sans);letter-spacing:-.02em">Title large 24</div><div>Body 14. Geist is used for UI and reading.</div><div class="mono">Mono 13 · 4rZbwKCivsCYireYfhF5DyjU6HiuAm</div></div>

<h2 style="font-size:24px;line-height:30px;margin:48px 0 16px">Components</h2>
<div class="panel" style="padding:24px;display:grid;gap:24px">
<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><a class="btn primary lg" href="#">Primary<span class="kbd">↵</span></a><a class="btn lg" href="#">Secondary</a><a class="btn ghost lg" href="#">Ghost</a><a class="btn danger lg" href="#">Revoke</a><button class="btn lg" disabled>Disabled</button><span class="kbd">⌘K</span></div>
<div style="display:flex;gap:12px;flex-wrap:wrap">${badge("pass", "ALLOW")}${badge("reject", "BADGE_MISMATCH")}${badge("reject", "REVOKED")}${badge("warn", "PAUSED")}${badge("warn", "OPEN")}${badge("neutral", "RECORDED RUN")}</div>
<div class="banner">${ic("info")}<div><strong>Banner.</strong> Plain words about a limit.</div></div>
<pre class="code"><span class="c">// CodeBlock</span>
app.get("/v1/report", gate.paid({ price: "0.10" }), handler);</pre>
<div class="stats"><div class="panel stat"><span class="eyebrow">Stat tile</span><b>735 NRG</b><span class="n">Caption</span></div></div></div>
<p class="muted" style="margin-top:24px">This is a static site. The owner and seller consoles are a separate app that runs only on the owner's machine, so they are not shown here.</p></div>`;

writeFileSync("public/favicon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0A0A0A"/><path fill="#EDEDED" d="M0 44 32 20 64 44 64 60 32 36 0 60Z"/></svg>`);
for (const p of [
  { file: "index.html", current: "/", title: "Livery · Every agent answers to someone", desc: "A gate for x402 APIs that checks an agent holds the key behind its Concordium badge, keeps it inside its owner's limits, and lets the owner recall it. Testnet.", body: landing },
  { file: "evidence.html", current: "/evidence.html", title: "Evidence · Livery", desc: "Every claim links to a Concordium testnet transaction.", body: evidence },
  { file: "design.html", current: "/design.html", title: "Design system · Livery", desc: "Tokens, type and components for Livery.", body: design },
]) writeFileSync(`public/${p.file}`, page(p));
console.log("built");
