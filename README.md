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

## Credits

See [CREDITS.md](CREDITS.md) for third-party libraries, models and data sources with licences and attribution.

## Status

- 2027-01-01: project created, repo initialised. No application code yet.
- Name cleared 2027-01-01 (see vault note `Projects/Bodyfever/Overview.md`).

## Licence

MIT — see [LICENSE](LICENSE). Bundled third-party assets keep their own licences: MediaPipe (`@mediapipe/tasks-vision`, Apache-2.0), pose models (Apache-2.0). News text from Wikipedia is CC BY-SA 4.0 and is summarised/attributed, not redistributed.
