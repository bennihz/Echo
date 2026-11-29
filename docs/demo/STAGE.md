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
Each Space starts the next beat; target total under 55 s (the recorded run is 43 s).

| Beat | Tablet / phone | What happens | Narration |
| --- | --- | --- | --- |
| ready | tablet | Child game, start screen | |
| 1a | tablet | Nonword game, item "tunabiku"; Echo says the word (prompt audio) | "This is Emir, four. He plays three short games on the kindergarten tablet. Echo says a made-up word, Emir repeats it, Echo listens sound by sound, and the teacher confirms." |
| 1b | tablet | A recorded child's answer ("tubiku") plays; the sound-by-sound alignment opens (enlarged); after a highlight the stage taps "Incorrect"; "Thank you!" | (continues) |
| 1c | tablet | Emir's real result: Re-check in 3 months, provisional; the why panel shows one sign (made-up words 3/8, threshold < 5) | "One warning sign: made-up words. One isn't enough, so Echo asks his parents." |
| 2a | phone | Parent check intro in German; the stage taps **Türkçe** | "His mum gets a link, picks Turkish, and every question is read aloud." |
| 2b | phone | Question 1 in Turkish; its audio plays | |
| 2c | phone | The scripted answers are tapped one by one, then Submit; thank-you screen (no result on the phone) | |
| 3a | tablet | The result updates to **Refer for assessment** | "Second sign: his first words came late, in Turkish too. Two signs: Echo suggests a doctor, and shows why." |
| 3b | tablet | Scroll to the why panel; both signs pulse (made-up words; late development in the home language) | |
| 4a | tablet | The family letter in Turkish; about 3 s of its audio; English subtitle from the English letter template | "His mum gets a letter in Turkish, with audio. The pediatrician gets one page." |
| 4b | tablet | One-page doctor summary, scaled to fit | |
| 4c | tablet | End card over the dashboard: "Play · Ask · Decide · Act: 10 minutes, every child" | |

What is real and what is staged:
- **Real:** every page, Emir's seeded data, the parent-check submit (same API as a real parent, so the engine runs), the route change, the why panel, the letter and the doctor summary.
- **Staged:** beat 1 is a write-free preview of the game, so Emir's seeded scores stay unchanged. The answer clip is synthetic (`scripts/tts.ts --stage`, generic text, no child data). The alignment shown is what `services/scoring/phones.py` returns for "tubiku" against "tunabiku"; the wav2vec2 recogniser hears the clip as t-oː-b-i-k-uː (ppc 0.63, also "incorrect").
- **Audio:** all audio plays from the stage page itself; the device frames are muted so nothing plays twice.

## Fallbacks
- **A beat hangs or fails:** it is skipped after 2 s (longer for 1b, 2c, 3a and 4a); a small "skipped" shows top right and Space keeps going. If the phone UI cannot be driven in 2c, the stage submits the same scripted answers through `heroSubmitScripted`, so steps 3 and 4 still show the real refer result.
- **Anything looks wrong:** press R, then 1 (or the number of the step you were on).
- **No sound:** click once on the page; the yellow "Click once to enable sound" chip must be gone. The beats never wait for audio.
- **Laptop or browser trouble:** play `docs/demo/stage-demo.mp4` (43 s, muted) and narrate over it.
- **After the stage:** cached scoring stays on until the server restarts. For a live jury try-out with real AI, untick "Force cached AI suggestions" ("Zwischengespeicherte KI-Vorschläge erzwingen") on `/demo` first. The teacher UI is set to English for the stage; the previous language comes back when you leave `/stage`.

## Known limits
- The doctor summary is German by design (it is for German pediatricians); its heading reads "Information für die Kinderarztpraxis".
- The Turkish letter audio for multilingual families (`letter_refer_multi`) was not generated (TTS quota). The stage plays the Turkish refer-letter clip `letter_refer.mp3`, while the letter page itself notes that the browser voice reads the letter.
- With `STORY_ENABLED=true` the result page shows an "Experimental: story retell" link; set it to `false` for the pitch.
