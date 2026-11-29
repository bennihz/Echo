# Stage mode (`/stage`): the 50-second live demo

`/stage` walks through Echo's real screens with the real data, the real decision engine and the real pages: the teacher app on a tablet frame (left) and Emir's parent check on a phone frame (right). No video, no mocks. It needs only `localhost`, not the scoring service (cached scoring is forced) and not the internet. Demo mode only (`DEMO_MODE=true`), like `/demo`.

## Setup (five lines)
1. `pnpm build && pnpm start` (production build; port 3000). The scoring service is not needed.
2. Chrome on the laptop, mirrored to the projector at 1920×1080 (1280×720 also works). Volume up.
3. Open `http://localhost:3000/login` → **Sabine K.**, then `http://localhost:3000/stage`. The page resets the demo on load.
4. Press **F** (fullscreen) and click once anywhere to enable sound. The top right shows **Ready** in green.
5. If it shows red ("Not ready – press R"), press **R**. Keep `docs/demo/stage-demo.mp4` open in a second tab as the fallback.

## Keys
| Key | Action |
| --- | --- |
| Space or → | Next beat |
| ← | Previous beat (view only; taps and the submit are not replayed) |
| 1 – 4 | Jump to the start of Play / Ask / Decide / Act (jumping to 3 or 4 submits the parent answers first if needed) |
| R | Reset (demo data, a fresh parent-check token for Emir, frames reloaded, audio stopped; about 0.2 s) |
| H | Hide or show captions |
| F | Fullscreen |
| M | Live microphone in beat 1b instead of the recorded answer (off by default; with cached scoring the chip then shows "AI not available") |

## Beats and narration
Everything on screen is English (teacher app, parent phone, letter, doctor summary). Each Space starts the next beat; target total under 55 s (the recorded run is 48 s including 3 s on the dashboard).

| Beat | Device | What happens | Narration |
| --- | --- | --- | --- |
| ready | tablet | The group dashboard (26 children, each with a status chip: on track, needs more German, re-check, refer; Emir is "Re-check, provisional, parent check pending") | "This is the teacher's view of one Kita group: every child gets a clear status and a next step. Let's look at Emir, four. He plays three short games on the kindergarten tablet." |
| 1a | tablet | Made-up-word game, item "tunabiku": Echo says the word (`public/audio/stimuli/nwr/nwr6.mp3`) | "Echo says a made-up word…" |
| 1b | tablet | Emir's answer plays (`public/audio/stage/answer-tubiku.mp3`); the enlarged sound-by-sound alignment opens; "Incorrect" glows and is tapped; "Thank you!" | "…Emir repeats it, Echo listens sound by sound, and the teacher confirms." |
| 1c | tablet | Picture game: Echo says "Die Katze ist unter dem Stuhl" (caption gives the English); Emir taps one of four pictures; "Thank you!" | "In the picture game he hears a sentence and taps the matching picture." |
| 1d | tablet | Emir's real result: Re-check in 3 months, provisional; one sign (made-up words 3/8, threshold < 5) | "One warning sign: made-up words. One isn't enough, so Echo asks his parents." |
| 2a | phone | Parent check opens in English; Start is tapped; question 1 (no automatic read-aloud on stage) | "His mum gets a link on her phone, in one of five languages." |
| 2b | phone | The scripted answers are tapped one by one, then Submit; thank-you screen (no result on the phone) | "Ten short questions, then a thank-you. The phone never shows a result." |
| 3a | tablet | The result updates to **Refer for assessment** | "Second sign: his first words came late, in his home language too. Two signs: Echo suggests a doctor…" |
| 3b | tablet | Scroll to the why panel; both signs pulse | "…and shows why." |
| 4a | tablet | The family letter in English; about 3 s of its audio | "His mum gets a letter she can read and listen to." |
| 4b | tablet | One-page doctor summary (English for the stage via `?lang=en`; German is the default) | "The pediatrician gets one page." |
| 4c | tablet | End card over the dashboard (now Refer 2, Re-check 1, no parent check pending: compare with the opening) | "Play, Ask, Decide, Act: ten minutes, every child." |

What is real and what is staged:
- **Real:** every page, Emir's seeded data, the parent-check submit (same API as a real parent, so the engine runs), the route change, the why panel, the letter and the doctor summary.
- **Staged:** beat 1 is a write-free preview of two games, so Emir's seeded scores stay unchanged. The alignment shown is what `services/scoring/phones.py` returns for "tubiku" against "tunabiku".
- **Audio:** all audio plays from the stage page itself; the device frames are muted, so nothing plays twice. The picture-game sentence is German (the games screen German); the caption translates it.

## Re-recording the two nonword clips
- **Echo's prompt** ("tunabiku", the app voice): `zsh scripts/record-nwr.sh nwr6`, listen, then `zsh scripts/record-nwr.sh nwr6 keep`.
- **Emir's answer** ("tubiku", a child dropping the middle syllable): `zsh scripts/record-nwr.sh answer`, then `zsh scripts/record-nwr.sh answer keep`. This replaces the TTS clip and removes its TTS cache entry, so `scripts/tts.ts` never overwrites it.
- Then `pnpm build` and restart `pnpm start` (`next start` serves only files that existed at build time).

## Fallbacks
- **A beat hangs or fails:** it is skipped after 2 s (longer for 1b, 1c, 2b, 3a and 4a); a small "skipped" shows top right and Space keeps going. If the phone UI cannot be driven in 2b, the stage submits the same scripted answers through `heroSubmitScripted`, so steps 3 and 4 still show the real refer result.
- **Anything looks wrong:** press R, then 1 (or the number of the step you were on).
- **No sound:** click once on the page; the yellow "Click once to enable sound" chip must be gone. The beats never wait for audio.
- **Laptop or browser trouble:** play `docs/demo/stage-demo.mp4` (48 s, muted) and narrate over it.
- **After the stage:** cached scoring stays on until the server restarts. For a live jury try-out with real AI, untick "Force cached AI suggestions" ("Zwischengespeicherte KI-Vorschläge erzwingen") on `/demo` first. The teacher UI is set to English for the stage; the previous language comes back when you leave `/stage`.

## Known limits
- With `STORY_ENABLED=true` the result page shows an "Experimental: story retell" link; set it to `false` for the pitch.
- The Turkish parent flow is skipped for now (`parentLocale` in `content/stage.json`; set it to `tr` to open the phone in Turkish).
