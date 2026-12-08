# Voiceover script

Voice: the author's own voice, cloned in ElevenLabs (**Emeka Manuel**), model `eleven_v3`, played 7% faster with pitch kept. Each line is one request; `assets/script.json` holds the exact text sent, and `scripts/tts.mjs` makes the audio and word timings. Numbers and `x402` are written the way they should be spoken.

A speech-to-text pass over the final mix (ElevenLabs Scribe) matched the script word for word, apart from numbers written as digits.

| Start | Segment | Line |
|---|---|---|
| 0:00.7 | story | It's two forty-seven in the morning. Emmanuel is asleep... His AI agent, Scout, is not. |
| 0:07.4 | story | Scout is buying market data for him. Ten cents a call, paid from its own wallet. |
| 0:13.5 | story | Two fifty-one. Scout's wallet key leaks into a log file. |
| 0:17.6 | story | Two fifty-two. Someone else starts calling the API... wearing Scout's badge. The payments are real, so the API serves them. |
| 0:25.7 | story | Three oh four. A bug sends Scout after the two-C-C-D report. Again. And again. |
| 0:32.1 | story | By morning, the wallet is empty. Scout's name is on calls it never made. And Emmanuel had no way to stop any of it. |
| 0:41.7 | why | This isn't one bad night. Agents now hold wallets, and pay for APIs on their own. But a payment only proves that money moved. Not who moved it. Not who answers for it. |
| 0:53.2 | livery | That's why we built Livery. A gate for x four oh two APIs on Concordium. Sellers know which agent is calling. Owners get limits, and an off switch. |
| 1:03.1 | replay | So let's replay Emmanuel's night. Live, on Concordium testnet. |
| 1:08.9 | buy | First, Scout's normal call. The gate sends a challenge. Scout signs it with the key behind its badge, and pays ten cents. Allowed. |
| 1:19.8 | steal | Two fifty-one, the leaked key. Scout's wallet needs two of three keys. One key alone? The chain refuses it. And the guard won't co-sign outside the mandate. The balance doesn't move. |
| 1:32.5 | impersonate | Two fifty-two, the impostor. A different key, wearing Scout's badge. Our Ledger contract checks the signature on chain, and proves it isn't Scout. Refused. |
| 1:43.5 | explorer | And that proof is public. Anyone can check it. |
| 1:48.9 | overspend | Three oh four, the bug. Scout asks for the two-C-C-D report. Emmanuel's cap is half a C-C-D. Refused... and an incident is filed on chain. |
| 1:59.3 | pause | And the off switch. Emmanuel pauses Scout from his console. One sponsored transaction. He pays no fee. |
| 2:06.7 | paused | Scout's next call? Refused. Paused by its owner. |
| 2:12.4 | resumed | One more click, and Scout is back to work. |
| 2:17.0 | built | Every result you've seen links to a real transaction. Livery runs on Concordium's agent registry and verified badges, with x four oh two and sponsored transactions. For a seller, it's one middleware. |
| 2:30.4 | honest | It's on testnet, and not yet audited. The chain enforces the wallet and the proofs. The gate and the guard enforce the limits. |
| 2:39.0 | close | So... back to two forty-seven. This time, Emmanuel wakes up to one impostor, proven on chain. One overspend, blocked. And his money... exactly where he left it. |
| 2:51.2 | end | Livery. Every agent answers to someone. |

About 403 words, 2282 characters.
