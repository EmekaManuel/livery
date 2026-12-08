# Livery demo video

`final-demo.mp4` is the demo for the submission: 2 minutes 58 seconds, 1920x1080, 30 fps, H.264 and AAC, with an English subtitle track (`final-demo.srt` has the same text).

It opens with a story: one night in which Emmanuel's AI agent, Scout, has its wallet key leaked, is impersonated, and gets stuck in a buying loop, while its owner has no way to stop it. That part is motion graphics and is labelled **A dramatization** on screen. The video then replays the same night live on Concordium testnet with Livery in front of the API, answering each failure in the order it happened. It closes back at 2:47 a.m.

| File | What it is |
|---|---|
| `final-demo.mp4` | The finished video (not in git; see below) |
| `final-demo.srt` | Subtitles, timed from the spoken words |
| `storyboard.md` | Every beat: start time, what is on screen, real or dramatized, sound |
| `voiceover-script.md` | The narration, line by line, with start times |
| `assets/script.json` | The exact text sent to the voice |
| `assets/stage.html` | The motion graphics (story, argument, reveal, close), drawn frame by frame |
| `assets/cards.html` | Lower-third captions, speed badges and the LIVE chip over the footage |
| `scripts/` | Everything that makes the video, see "Rebuild" |

## What is real

- **Real, recorded on 2026-12-08:** the four playground scenes (normal call, leaked key, impostor, the bug), the pause and resume in the owner console, and the CCDExplorer page of the impersonation proof. The buy, impostor and bug scenes made real testnet transactions. The three hashes on the "Every result links to a real transaction" card are those transactions.
- **Dramatized:** the opening night (the clock, Scout's feed, the leaked log, the empty wallet, "37 calls"). It shows the risk without Livery and is not a record of a real incident. The closing "This time" card restates what the live scenes showed.
- **Sped up, labelled on screen:** waits for the chain (2x to 8x).
- **Recorded locally:** the playground server and the owner console ran on the author's machine against the same testnet contracts as the hosted playground, using the repo's own scout agent (1771) rather than the hosted playground's throwaway agent. The owner console is not public, so it can only be shown this way.
- **Not shown:** `REVOKED`, because a revoke is permanent. The evidence page has a recorded revoke.

## Sound

- Narration: ElevenLabs voice Victor Hopo (African male), model `eleven_v3`, sped up 10% with pitch kept (`TEMPO` in `scripts/tts.mjs`) to fit three minutes. A speech-to-text pass over the final mix matched the script. Earlier takes (Altair, the author's clone) are kept locally in `assets/vo11-altair/` and `assets/vo11-v3/`.
- Music: composed for this cut by ElevenLabs Music from a section plan (`assets/music-plan.json`) that follows the timeline. Instrumental, confirmed by transcription.
- Effects: four from ElevenLabs (boom, glitch, thud, rewind) and small synthesised interface sounds (`scripts/lib.mjs`).
- Mix: voice compressed and up front, music ducked under it, -16 LUFS integrated.

## Rebuild

Needs Node 22 or later, Chrome, `ffmpeg` and `ffprobe`, and `ELEVENLABS_API_KEY` in `demo-video/.env` (gitignored). Recording also needs the playground (`PORT=8099 node --import tsx demo/playground.ts` from the repo root) and the console (`apps/console`, port 4023) running with funded testnet keys.

```sh
cd demo-video
npm install                  # playwright-core only; it drives your installed Chrome
node scripts/record.mjs      # screen recordings -> assets/footage/ (about 4 minutes, a dozen testnet transactions)
node scripts/events.mjs      # exact click and result times, read from a beacon in the footage
node scripts/tts.mjs         # narration from assets/script.json (only lines whose text changed)
node scripts/sound.mjs       # music and effects (only if missing)
node scripts/cards.mjs       # captions and badges
node scripts/build.mjs       # renders every segment, mixes, writes final-demo.mp4 and .srt
```

`scripts/plan.mjs` is the edit: segment order, which lines play where, and the cues that tie animation to spoken words. `node scripts/motion.mjs still <segment> <seconds>` renders single frames for checking.

The seller files an incident or a proof at most once an hour per badge and offence. Restart the playground before recording, or the bug and impostor scenes will not show a transaction link.

## Why the video is not in git

It is a 12 MB binary. Upload it (YouTube, Loom or similar) and put the link in the main README and the submission form. The ElevenLabs audio files are not in git either. Their text and word timings are (`assets/vo11/*.json`), so `tts.mjs` can recreate them.
