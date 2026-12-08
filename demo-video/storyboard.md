# Storyboard

Final cut: **2:53.5** (173.5 s), 1920x1080, 30 fps. Times are where each beat starts in `final-demo.mp4`.

Everything in the "Recorded, real" rows is footage of the working product on Concordium testnet, recorded on 2026-12-08. Nothing is mocked and no result is edited. Waits for the chain are sped up and labelled on screen (a SPED UP badge).

| # | Start | Length | Visual | On screen | Source | Sound |
|---|---|---|---|---|---|---|
| 1 | 0:00.0 | 8.6 s | Title card (rendered from assets/cards.html) | Every agent answers to someone. / An AI agent just paid for an API. The API has no idea who paid, or who answers for it. | Card | Music fades in. |
| 2 | 0:08.6 | 11.1 s | Title card, three rows revealed in step with the narration | A payment says nothing about who paid. 01 Any caller can show another agent's badge. 02 A leaked wallet key can empty the wallet. 03 The owner has no switch to stop a misbehaving agent. | Card |  |
| 3 | 0:19.7 | 12.1 s | Title card, three rows revealed in step | A gate for x402 APIs on Concordium. 1 Checks the caller holds the key behind its badge. 2 Enforces the owner's spending mandate. 3 Records every verdict. The owner can pause or revoke. | Card |  |
| 4 | 0:31.8 | 9.6 s | Live site https://livery-ccd.vercel.app, hero then the verdict table | Lower third: The public site: every row links to a testnet transaction | Recorded, real | Whoosh. |
| 5 | 0:41.4 | 12.1 s | Playground, scene 1 (Buy as scout). Real run: click, wait on the chain, result | Lower third: Scene 1, Buy as scout: a normal request, then the chip ALLOW. Badge SPED UP while the chain confirms. | Recorded, real testnet transaction (payment link visible in the result) | Click tick; chime on ALLOW. |
| 6 | 0:53.5 | 11.3 s | Playground, scene 2 (Overspend). Real run | Lower third: Scene 2, Ask for the 2.00 CCD report. The cap is 0.50, then the chip MANDATE_EXCEEDED. Result shows the incident the seller filed on chain. | Recorded, real testnet transaction (incident) | Click tick; low thud on the refusal. |
| 7 | 1:04.8 | 12.4 s | Playground, scene 3 (Impersonate scout). Real run | Lower third: Scene 3, A different key presents scout's badge, then the chip BADGE_MISMATCH. Result shows the proof transaction. | Recorded, real testnet transaction (proof) | Click tick; low thud. |
| 8 | 1:17.2 | 9.0 s | CCDExplorer page of the proof transaction from scene 3, scrolled to the contract events | Lower third: Explorer: proveImpersonation on the Livery Ledger <13248,0>, testnet | Recorded, real (third-party site) | Whoosh. |
| 9 | 1:26.2 | 9.3 s | Title card, three keys revealed in step | Three keys. Any two move money. Agent / Guard / Owner. Enforced by the Concordium account itself, not by our code. | Card |  |
| 10 | 1:35.6 | 14.7 s | Playground, scene 4 (Steal scout's wallet key). Real run, shown at 1x | Lower third: Scene 4, Steal scout's wallet key and try to move its money, then the chip REFUSED. Result lists the three refused attempts and the unchanged balance. | Recorded, real (all three attempts refused) | Click tick; low thud. |
| 11 | 1:50.2 | 9.5 s | Owner console (local), Agent 1771: click Pause agent, wait for the chain | Lower third: Owner: One click in the console pauses scout on chain. Badge SPED UP 6x while waiting. | Recorded, real sponsored transaction | Click tick; two-note chime when paused. |
| 12 | 1:59.8 | 9.1 s | Playground, scout buys again while paused | Lower third: Scene 5, Scout asks again after the pause, then the chip PAUSED. Result: 403 PAUSED, the owner has paused this agent. | Recorded, real | Click tick; low thud. |
| 13 | 2:08.8 | 8.2 s | Owner console: click Resume agent, wait for the chain, agent shows Active | Lower third: Owner: Resume: scout works again. Badge SPED UP 6x. | Recorded, real sponsored transaction | Click tick; rising chime. |
| 14 | 2:17.0 | 8.1 s | Live evidence page https://livery-ccd.vercel.app/evidence, scrolling the table of recorded runs | Lower third: Evidence: Each row links to a Concordium testnet transaction | Recorded, real |  |
| 15 | 2:25.1 | 9.5 s | Title card, four items revealed in step | What runs on chain. Agent Registry + badge (CIS-8004 <12802,0>), Key bindings (CIS-8 <12801,0>), x402 payments with sponsored fees, Livery Ledger contract <13248,0>. | Card |  |
| 16 | 2:34.6 | 12.9 s | Title card, two columns revealed in step | What the chain enforces, and what it doesn't. Enforced by the chain: two-of-three wallet keys, impersonation proofs, anchored receipts and incidents. Enforced by the gate and guard: spending limits, pause and revoke. Testnet only. Not audited. | Card |  |
| 17 | 2:47.5 | 6.0 s | Closing card | Every agent answers to someone. livery-ccd.vercel.app, github.com/EmekaManuel/livery, npm: @manuelofthenorth/livery-gate. Concordium testnet only, not audited, test CCD. | Card | Music fades out. |

## Creative direction

- **Look.** The video uses the product's own design: near-black background, Geist and Geist Mono, a serif italic for one word per headline, and colour only for verdicts (green for ALLOW, red for refusals, amber for PAUSED). Title cards are plain type, no stock graphics.
- **Footage is zoomed at capture time.** The pages are rendered at 140 to 150 percent in Chrome, so text is crisp and readable at 1080p. Nothing is upscaled in editing.
- **Pacing.** One idea per beat. Each scene gets a click, a wait, and a result that stays on screen long enough to read. Slow waits are sped up (2x to 6x) and labelled.
- **Sound.** A synthesized voice reads the script (macOS Daniel). A synthesized, original music bed sits under it and ducks while the voice speaks. Small interface sounds mark clicks, passes, refusals, pause and resume.
- **Honesty beat.** Before the close, a card says what the chain enforces and what the gate and guard enforce.

## Order of the argument

1. The problem (a payment says nothing about who paid). 2. What Livery is. 3. Four live scenes: a normal buy, an overspend, an impersonation (with the proof in the explorer), and a stolen wallet key. 4. The owner pauses and resumes the agent. 5. Evidence and the stack. 6. What is and is not enforced on chain.
