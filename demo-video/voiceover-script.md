# Voiceover script

Read by a synthesized voice (macOS `say`, voice Daniel, rate 160). Each line is one file in `assets/vo/`. Spoken forms are shown as written for the voice ("x four oh two", "C C D").

Total narration: about 146 seconds across 17 lines.

| Start | Line |
|---|---|
| 0:00.5 | An AI agent just paid for an API. The API got its money. But it has no idea who paid, or who answers for it. |
| 0:09.1 | A payment says nothing about who paid. Anyone can show another agent's badge. A leaked wallet key can empty the wallet. And the owner has no switch to stop a misbehaving agent. |
| 0:20.2 | Livery is a gate for x four oh two APIs on Concordium. It checks that the caller holds the key behind its badge, enforces the owner's spending mandate, and records every verdict. |
| 0:32.3 | Here is the public site. A request gets one of five verdicts. Let's make scout trigger four of them, live on Concordium testnet. |
| 0:41.9 | First, a normal request. The gate challenges scout. Scout signs, pays point one C C D over x four oh two, and gets the data. Verdict: allow. |
| 0:54.0 | Now scout asks for the two C C D report. The owner's cap is half a C C D per call. The gate refuses it, and files an incident on chain, automatically. |
| 1:05.3 | Next, a different key presents scout's badge. The gate asks our Ledger contract, which checks the signature on chain and proves the caller is not scout. Refused: badge mismatch. |
| 1:17.7 | The proof is a transaction anyone can open. Here it is in the public explorer, a call to the Livery Ledger contract. |
| 1:26.7 | Now the worst case: scout's wallet key is stolen. The wallet needs two of three keys: the agent, a guard service, and the owner. |
| 1:36.0 | The thief signs alone: the chain refuses. The thief asks the guard to co-sign a payment to itself: refused. Even a payment to a real seller, over the cap, is refused. The balance does not move. |
| 1:50.7 | The owner stays in control. In the console, one click pauses scout. It is a sponsored transaction, so the owner pays no fee. |
| 2:00.2 | Scout's next request is refused: paused. The gate reads the owner's pause from the chain. |
| 2:09.3 | The owner resumes scout with one more click, and it is active again. |
| 2:17.5 | Every row on the evidence page links to a real testnet transaction. Don't trust our site. Open them in the explorer. |
| 2:25.5 | Livery uses the Agent Registry and badge, key bindings, x four oh two payments with sponsored fees, and its own Ledger contract. |
| 2:35.1 | To be precise: the chain enforces the two-of-three wallet and the impersonation proofs. Spending limits live on chain, but the gate and the guard enforce them. This is testnet only, and not audited. |
| 2:48.0 | Try to break it yourself. Livery. Every agent answers to someone. |

## Notes for a human re-record

- Say "x402" as "x four oh two" and "CCD" as three letters.
- Say "Verdict: allow" and "Refused: badge mismatch" with a short pause after the colon.
- If you re-record the voice, keep each line's length close to the existing file so the picture stays in step. Replace the WAV in `assets/vo/` and run `node scripts/build.mjs`.
