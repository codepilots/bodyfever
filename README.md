# Bodyfever

Silly WarioWare-style fitness microgames you play by moving in front of your webcam — with new games generated on the fly from today's news by the Gemini API.

## What this is

- **Input:** laptop webcam → [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) (`@mediapipe/tasks-vision@1.5.0`, Apache-2.0, WASM + WebGL GPU delegate). 33 landmarks per frame; squat / star-jump / punch detectors built on joint angles with hysteresis (state machines).
- **Output:** a stream of short (5–15 s) microgames — "hundreds of silly minigames" vocabulary — rendered in the browser and controlled by body movement.
- **The twist:** a short Gemini API agent loop reads today's news (Wikipedia Current Events + trending topics) and instantiates a new microgame from the template library for whatever is happening in the world.

## Hackathon

Built for **Build the future with the Gemini API: New Year Virtual Hackathon** (Google DeepMind & Cerebral Valley), 2026-12-31 09:00 PT → 2027-01-10 23:59 PT (2027-01-11 07:59 UTC).

Requirements this project must satisfy:
- calls the **Gemini API at runtime** (verified by judges — the news → minigame loop is that call)
- **public repo + live app URL** judges can test immediately, no paywall (webcam needs HTTPS)
- 1–2 minute demo video; 150-char pitch; 150–300 word Gemini-usage writeup
- new work built during the build window only

Avoid-list framing: pitch it as a **game** ("WarioWare-style microgame collection controlled by body movement"), never a sports analyser, fitness coach, form checker or image analyser — those are on the hackathon's "Projects to Avoid" list.

## Data sources

- **News topics:** Wikipedia [Portal:Current events](https://en.wikipedia.org/wiki/Portal:Current_events) (CC BY-SA 4.0) and Wikimedia pageviews top list (CC0) — keyless, permissive, verified reachable 2027-01-01. Credit line required: Wikipedia contributors, CC BY-SA 4.0.
- GDELT DOC API was considered (unrestricted use, citation) but returned HTTP 429 on every probe; not used as primary.
- NewsAPI.org free tier: avoided — terms forbid production/staging use.

## Run locally

No build step — ES modules and a Node.js 22.13+ server. Camera access requires `https://` or `http://localhost`.

```bash
npm start          # Node.js local server on port 8000
# open http://localhost:8000 and press START CAMERA
npm test           # unit tests for the detectors (node --test)
npm run start:https  # self-signed HTTPS on port 8443, for testing from another device
npm run deploy:tailnet      # same server, shared with your own Tailscale devices on port 8446
npm run deploy:tailnet:off  # stop sharing
# Live daily programmes are saved in .cache/ (delete the file to ask Gemini again)
```

What's in the prototype (v0.1): webcam → MediaPipe Pose Landmarker (pinned `@mediapipe/tasks-vision@1.5.0`, `pose_landmarker_lite`) → live skeleton overlay → one short game for each of the 39 movements in `data/nhs-exercises.json` (rep or hold, confirmed over several frames, visibility gate) → HUD with target and win state. Once the player is in frame the camera picture is replaced by a flat-coloured 3D avatar (three.js; CC0 Quaternius bodies) with bouncy preset hair; its starting body is guessed on-device (face-api) and can be changed. Arm and upper-body moves also have seated versions that need no hips in view. Video entries are linked out. Some moves can only be roughly detected with one webcam and say so on screen.

## Credits

See [CREDITS.md](CREDITS.md) for third-party libraries, models and data sources with licences and attribution.

## Status

- 2027-01-01: project created, repo initialised.
- 2027-01-01: v0.1 prototype — camera loop, pose landmarker, skeleton overlay, squat counter + unit tests (issue #1).
- Name checked 2027-01-01 (no live trademark found; descriptive phrase).

## Licence

MIT — see [LICENSE](LICENSE). Bundled third-party assets keep their own licences: MediaPipe (`@mediapipe/tasks-vision`, Apache-2.0), pose models (Apache-2.0), three.js (MIT), face-api (MIT), Quaternius characters (CC0). Wikipedia summaries and their spoken adaptations remain under CC BY-SA 4.0.

## Daily edition

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` locally or configure that variable on the server. Keep it out of browser code. Serve the Node function at `GET /api/daily` alongside the static client. Both local start commands include it.

Gemini 3.6 Flash directs five games at runtime. The server supplies filtered Wikipedia Current events snippets and recent Wikimedia pageview titles. Gemini chooses a source label, news theme, compatible rule and move, speed and target for each game. The server validates the entire selection, rejects repeats and joins it to local characters, props and outcomes. No camera data is sent. Editions are cached per process by UTC day. Missing keys, unavailable feeds or rejected responses produce a labelled rotating local edition.

The proposal catalogue is separate from the playable subset. Pass the JSON files keyed by filename without extension to `proposal(data, exerciseId, themeId)` in `src/catalogue.js` to expand any of the 2,550 original pitches. The playable combinations are in `data/minigames.json`.

## Spoken show

Play Daily Show enters fullscreen where supported. Use **Repeat** to hear the current round again, **Sound off** to mute, or **Exit show** to return to practice. The show introduces the news topic, challenge, exercise name and target before starting the timer. During play, spoken directions follow confirmed movement steps and repeat if progress stalls. The result closes the story. The avatar interacts with props using projected joints. Camera landmarks provide the same attachment points while the avatar loads.

The server uses Gemini 3.8 Flash-Lite TTS with the Kore voice for movement cues and news. Current Events summaries and short article introductions or descriptions come from Wikipedia contributors, CC BY-SA 4.0. Pageview topics are identified as trending. The results include transcripts and source links. Local fallback editions contain movement cues only.

Serve both `GET /api/daily` and `GET /api/speech?id=…` with the same server environment. Only scripts from the day's programme can be synthesized. WAVs are keyed by model, voice, style and text. The server shares concurrent requests and reuses clips in memory and in the ignored `.cache/speech/` directory. Persistent reuse across restarts requires a writable persistent disk. Browser caching and Web Audio handle playback. Before the first round, the show downloads and decodes all introductions, directions and possible endings on the player's device. A second tap starts playback, and failed clips can be retried individually or played with the browser's fallback voice. If a clip is unavailable or late, the browser's speech synthesis reads the script when supported.
