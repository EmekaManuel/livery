# Storyboard

Final cut **2:57.0** (177.0 s), 1920x1080, 30 fps. Start times are positions in `final-demo.mp4`.

Shape: a story first (one bad night for Emmanuel's agent, clearly labelled a dramatization), then why the problem is everywhere and who needs a fix, then the same night replayed live on Concordium testnet, where each thing that went wrong is answered in the order it happened, and a bookend that returns to 2:47 a.m.

Rows marked "Real, testnet" are screen recordings of the working product, made on 2026-12-08. Nothing in them is mocked or edited. Waits for the chain are sped up and labelled on screen.

| # | Start | Length | Visual | On screen | Kind | Sound |
|---|---|---|---|---|---|---|
| 1 | 0:00.0 | 41.4 s | Motion graphics (assets/stage.html), labelled A DRAMATIZATION | A clock at 02:47 AM. Scout's panel: wallet balance and a live feed of paid calls. 02:51: a log file with the wallet key, stamped LEAKED. 02:52: rows marked NOT SCOUT, still served 200 by the API. 03:04: the 2.00 CCD report again and again, balance in red. 07:00: Wallet 0.00 CCD, 37 calls Scout never made, ways to stop it: none. | Story | Music: late-night tension, ticking pulse. Thud on LEAKED, glitch on the impostor, thud on 'empty'. |
| 2 | 0:41.4 | 11.5 s | Motion graphics | This isn't one bad night. / Agents hold wallets. Agents pay for APIs on their own. / A payment proves money moved. / Not who moved it. Not who answers for it. | Argument | Music thins to a held pad. |
| 3 | 0:52.9 | 10.0 s | Motion graphics | Livery logo. A gate for x402 APIs on Concordium. Agent → Livery gate → Paid API. Sellers: know which agent is calling. Owners: get limits and an off switch. | Product | Sub boom on the logo; music lifts. |
| 4 | 1:02.9 | 5.7 s | Motion graphics | Clock rewinds 07:00 → 02:47. Replay the night. LIVE · CONCORDIUM TESTNET. | Transition | Tape-rewind effect; demo pulse starts. |
| 5 | 1:08.6 | 10.9 s | Playground recording, Buy as scout | Caption 02:47 · Scout's normal call → ALLOW. LIVE chip. Result: 200 and the payment link. | Real, testnet | Click; chime on ALLOW. |
| 6 | 1:19.5 | 12.7 s | Playground recording, Steal scout's wallet key (1x) | Caption 02:51 · Leaked key → REFUSED. Result: the chain refused (Verification failed); the guard refused a payee and an amount; balance unchanged. | Real, testnet | Click; low thud. |
| 7 | 1:32.2 | 11.0 s | Playground recording, Impersonate scout | Caption 02:52 · Impostor → BADGE_MISMATCH. Result: proved impersonation, with the proof transaction link. | Real, testnet | Click; low thud. |
| 8 | 1:43.2 | 5.4 s | CCDExplorer, the proof transaction from the impersonate scene | Contract events: livery_ledger proveImpersonation on <13248,0>. | Real, testnet | Whoosh. |
| 9 | 1:48.6 | 10.5 s | Playground recording, Overspend | Caption 03:04 · The bug → MANDATE_EXCEEDED. Result: refused, and the incident the seller filed, with its link. | Real, testnet | Click; low thud. |
| 10 | 1:59.0 | 7.3 s | Owner console recording | Caption Off switch: Emmanuel pauses Scout from his console. Agent 1771 Active → Paused (wait sped up 6x, labelled). | Real, testnet | Click; two-note chime. |
| 11 | 2:06.4 | 5.7 s | Playground recording, Buy as scout while paused | Caption Off switch: Scout's next call → PAUSED. Result: 403 PAUSED, the owner has paused this agent. | Real, testnet | Click; low thud. |
| 12 | 2:12.1 | 4.6 s | Owner console recording | Caption Off switch: One click resumes Scout. Paused → Active (sped up 8x, labelled). | Real, testnet | Click; rising chime. |
| 13 | 2:16.7 | 13.4 s | Motion graphics | Every result links to a real transaction: the three hashes from the scenes above. Built on Concordium: Agent Registry, verified badges, x402 payments, sponsored transactions. For a seller, one middleware: the real install line and code from the gate package README, typed in. | Product | Steady pulse. |
| 14 | 2:30.1 | 8.7 s | Motion graphics | What enforces what. TESTNET · NOT AUDITED YET. The chain: the two-of-three wallet, impersonation proofs. The gate and the guard: spending limits, pause and revoke. | Disclosure |  |
| 15 | 2:38.7 | 11.9 s | Motion graphics | 02:47 AM. This time. ✓ Impostor refused, proven on chain. ✓ Overspend blocked, incident filed. ✓ Balance exactly where he left it. | Story bookend | Music resolves. |
| 16 | 2:50.7 | 5.9 s | Motion graphics | Livery logo. Every agent answers to someone. livery-ccd.vercel.app · github.com/EmekaManuel/livery · npm i @manuelofthenorth/livery-gate. Concordium testnet · not audited · test CCD only. | Close | Sub boom; music rings out. |

## Creative direction

- **Hook first.** The first 40 seconds tell one night in 2:47 a.m. time stamps, with a live feed of Scout's payments, so the judge feels the problem before hearing the product's name.
- **One story, answered live.** The replay follows the story's clock: 02:51 leaked key, 02:52 impostor, 03:04 the bug, then the owner's off switch. Each answer is a real run on testnet with its verdict on screen.
- **Look.** The product's own design: near-black, Geist and Geist Mono, one serif italic word per line, colour only for meaning (green pass, red refusal, amber paused). The story is tinted night blue, the morning warm.
- **Sound.** Narration by ElevenLabs voice Victor Hopo, an African male narrator (model eleven_v3). Score composed for this cut by ElevenLabs Music from a section plan that follows the timeline (night tension, a still pause, a warm reveal, a steady demo pulse, a morning resolve), ducked under the voice. A few ElevenLabs effects (boom, glitch, thud, rewind) and small synthesised interface sounds.
- **Honesty.** The story carries an A DRAMATIZATION label. The product claims are only what the footage shows, and a card says plainly what the chain enforces and what the gate and guard enforce.
