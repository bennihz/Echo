# Echo demo runbook (Sunday morning)

## Before you leave the hotel network (needs internet)
- [ ] Recordings in place: `public/audio/stimuli/nwr/nwr0…nwr8.mp3` (and `public/audio/story/sample.mp3` if the story retell is on → `pnpm story:precompute`).
- [ ] `pnpm content:tts` done (or accept browser speech).
- [ ] **`pnpm build` after the last audio or code change.** `next start` only serves audio files that existed at build time.
- [ ] Scoring service has started once (models cached). Laptop charged, hotspot phone charged.

## Env values (`.env` = `.env.local`; `services/scoring/.env`)
| Variable | Pitch value | Note |
| --- | --- | --- |
| `PUBLIC_BASE_URL` | `https://<name>.trycloudflare.com` | changes every time cloudflared restarts |
| `DEMO_MODE` | `true` | enables `/demo`, jury card, demo date |
| `DEMO_CACHED_SCORING` | `false` | use the `/demo` toggle if scoring breaks (toggle resets on server restart) |
| `STORY_ENABLED` | `false` unless you show it | `true` adds an "Experimentell" link on result pages |
| `SCORING_URL` | `http://localhost:8000` | |
| Next telemetry | off | run `pnpm exec next telemetry disable` once (persists on the laptop) |
| `HF_HUB_OFFLINE` (scoring) | `1` | never contact the model hub at startup |
| `WHISPER_MODEL`, `MERGE_VOICING` (scoring) | `small`, `true` | |

## Start order (T-30 min)
1. All devices on the **hotspot**. Laptop, iPad and phone volume up, phone browser open.
2. Scoring: `cd services/scoring && .venv/bin/uvicorn main:app --port 8000` and wait for "allosaurus ready" and "whisper small ready".
3. Web: stop any `pnpm dev`, then `pnpm start` (port 3000; build first only if something changed).
4. Tunnel: `cloudflared tunnel --url http://localhost:3000` → copy the URL into `PUBLIC_BASE_URL` → restart `pnpm start` (no rebuild needed).
5. `pnpm preflight` until **no red**. Yellow is fine: browser-speech fallback, unverified translations.
6. Laptop: open `/demo` → **Reset**. The QR shows the tunnel URL and Emir is "re-check, provisional".
7. iPad: open the tunnel URL → *Sabine K.* → dashboard. Laptop tab 2: `docs/demo/backup-demo.webm`.
8. Between rehearsals: `/demo` → **Reset**. It also restores indicator set v1.0 and Lena's due follow-up.

## Stage mode, 60 seconds before the pitch (`docs/demo/STAGE.md`)
- [ ] `pnpm start` running (no scoring service needed). Logged in as Sabine K. in Chrome.
- [ ] `http://localhost:3000/stage` open on the projector screen, **F** for fullscreen, click once (the sound chip disappears).
- [ ] Top right says **Ready** (green). If not: **R**.
- [ ] Volume up; quick test: Space plays "tunabiku", then **R** to go back to the start.
- [ ] `docs/demo/stage-demo.mp4` open in a second tab as the fallback.
- [ ] Afterwards, before a live jury try-out: `/demo` → untick "Zwischengespeicherte KI-Vorschläge erzwingen" (live AI back on).

## If X fails
| Symptom | Do this |
| --- | --- |
| "KI nicht verfügbar" in the teacher bar | Say "the teacher always decides" and keep tapping. Restart uvicorn; suggestions come back without a reload. Or switch on cached scoring on `/demo` (seeded children only; the jury try-out stays live). |
| Phone can't open the QR / no signal | `/demo` → **"Emir: Skript-Antworten senden"**. The dashboard flips within 3 s. |
| Tunnel dead or URL changed | Restart cloudflared, update `PUBLIC_BASE_URL`, restart `pnpm start`, reset on `/demo`. Emergency: run child mode on the laptop itself (localhost counts as secure for the mic). |
| Emir already "refer", or numbers look wrong | `/demo` → Reset. |
| Settings still on v1.1 (Paul/Max amber) | `/settings` → restore v1.0, or Reset. |
| Web server crashed | `pnpm start` again. Sessions resume at the next item, parent submits retry automatically, open tabs recover. |
| No sound | Check volume and the mute switch. Without mp3s, browser speech reads everything; an mp3 added after the build needs `pnpm build`. |
| Parent sees "link not valid" | The token was reset. Show the new QR from `/demo`. |
| Everything is broken | Play `docs/demo/backup-demo.webm` and narrate. |

Code freeze: only fixes for issues found on the real devices.
