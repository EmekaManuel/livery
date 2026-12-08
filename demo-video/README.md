# Livery demo video

`final-demo.mp4` is the 3-minute demo: 1920x1080, 30 fps, H.264 and AAC, about 2 minutes 53 seconds, with an English subtitle track (`final-demo.srt` is the same text).

The picture is real. The four scenes, the owner console and the explorer page are screen recordings of the working product on Concordium testnet, recorded on 2026-12-08. Nothing is mocked, and no result text is edited.

| File | What it is |
|---|---|
| `final-demo.mp4` | The finished video (not in git; see below) |
| `final-demo.srt` | Subtitles |
| `storyboard.md` | Every beat with start time, what is on screen, and where the footage came from |
| `voiceover-script.md` | The narration, line by line |
| `assets/cards.html` | Source of all title cards and lower-third captions |
| `assets/cards/` | Rendered PNGs of the cards and captions |
| `assets/vo/` | Narration text (`.txt`) and audio (`.wav`) |
| `scripts/` | Everything that makes the video, see "Rebuild" |

## What is real and what is edited

- **Real:** the playground scenes (buy, overspend, impersonate, stolen key), the pause and resume in the owner console, the live site and evidence page, and the CCDExplorer page of the impersonation proof. The buy, overspend and impersonate scenes each made real testnet transactions (a payment, an incident, a proof), and the explorer shot is the proof transaction from the impersonate scene.
- **Sped up, and labelled on screen:** waits for the chain (SPED UP badge, 2x to 6x). A paid call takes 10 to 14 seconds on testnet.
- **Synthesized:** the voice (macOS `say`, voice Daniel) and the music bed (`scripts/music.mjs`, original, no samples). A human voice would be better; see `voiceover-script.md`.
- **Recorded locally:** the playground server and the console ran on the author's machine against the same testnet contracts as the hosted playground, but with the repo's own scout agent (1771) instead of the hosted playground's throwaway agent. The hosted playground runs the same code. The owner console is not public, so it can only be shown this way.
- **Not shown:** `REVOKED`. A revoke is permanent, so it was not done on the live agent. It is on the evidence page, which the video does show.

## Rebuild

Needs Node 22 or later, Chrome, `ffmpeg` and `ffprobe`, and macOS for the voice. The footage step also needs the playground (`PORT=8099 node --import tsx demo/playground.ts` from the repo root) and the console (`apps/console`, port 4023) running with funded testnet keys. Each recording makes about a dozen testnet transactions.

```sh
cd demo-video
npm install                  # playwright-core only; it drives your installed Chrome
node scripts/record.mjs      # records assets/footage/*.webm and marks.json (about 4 minutes)
node scripts/events.mjs      # reads event times from the footage itself (a corner beacon)
node scripts/cards.mjs       # renders title cards and captions
# narration: edit assets/vo/*.txt, then for each file:
#   say -v Daniel -r 160 -o x.aiff -f x.txt && ffmpeg -i x.aiff -ar 48000 -ac 1 x.wav
node scripts/build.mjs       # renders segments, music, effects, mixes, writes final-demo.mp4 and .srt
```

The seller files an incident or a proof once an hour per badge and offence. Restart the playground before a take, or the overspend and impersonate scenes will not show a transaction link.

## Why the video is not in git

It is a 13 MB binary and changes with every cut. Upload it (YouTube, Loom or similar) and put the link in the main README and the submission form.
