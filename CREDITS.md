# Credits and sources

Third-party libraries, models and data sources used by Bodyfever, with their licences and attribution text. Update this file whenever a dependency or source is added (see `AGENTS.md`).

## Runtime data sources

### NHS Live Well — Exercise (exercise list)

- **What it is:** the exercise list used for microgame vocabulary — the reviewed NHS Live Well exercise pages: strength, balance, flexibility, sitting, the **warm-up routine** (`how-to-warm-up-before-exercising`) and **stretch routine** (`how-to-stretch-after-exercising`), the Strength and Flex how-to videos, and the Fitness Studio video series (aerobic videos; strength and resistance / "Body Blast"). We store **names, links and short dose phrases only** (57 entries) in `data/nhs-exercises.json`; instructions are linked out to the NHS page rather than republished.
- **Where:** <https://www.nhs.uk/live-well/exercise/> — fetched politely (9 page requests, 1.5 s apart) by `scripts/fetch-nhs-exercises.py`; robots.txt allows `/live-well/`.
- **Licence:** Open Government Licence v3.0 — <https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/>.
- **Attribution (required):** "Contains public sector information licensed under the Open Government Licence v3.0." Also stated on the app's Credits screen.
- **Review status at fetch (2027-01-01):** warm-up page 2026-12-08 (next 2029-12-08), stretch page 2026-03-16, video pages 2026-12-08 (next 2029-12-08), Strength & Flex videos 2025-05-03 (next 2028-05-03), strength 2024-02-28 (next 2027-02-28), sitting 2024-01-18 (next 2027-01-18); **balance (reviewed 2023-11-07, due 2026-11-07) and flexibility (reviewed 2023-11-20, due 2026-11-20) are past their next-review dates** — flagged in the JSON `reviewDue` fields.
- **No NHS images or video are used.**

### Sport England / campaigns — reviewed, not used

- Sport England's website terms of use: "All rights reserved… All material on this website is copyright of Sport England. Material on the site may be reproduced free of charge… for research, private study and personal non-commercial use" — not an open licence, so its exercise/campaign content is **not** used; we may only link to it.
- "This Girl Can" and "We Are Undefeatable" (We Are Undefeatable is led by the Richmond Group charities with National Lottery funding from Sport England) similarly publish no open licence and a restricted brand toolkit — not used.

### Wikipedia — Portal:Current events

- **What it is:** daily news summaries (editor-written bullets with source links) used as the "what's happening in the news" feed for microgame generation.
- **Where:** <https://en.wikipedia.org/wiki/Portal:Current_events> — fetched through the MediaWiki API (`https://en.wikipedia.org/w/api.php`, page `Portal:Current_events/YYYY_Month_D`).
- **Licence:** CC BY-SA 4.0 (Wikipedia text).
- **Attribution (required):** "Wikipedia contributors, CC BY-SA 4.0" with a link to the portal page. Any adapted text from the page must stay under CC BY-SA 4.0; short text excerpts and spoken adaptations remain under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The results link to the portal and Wikipedia articles used for descriptions of trending topics.

### Wikimedia pageviews — top articles

- **What it is:** the most-read Wikipedia articles of the previous day, used to find articles with recent news.

### Wikipedia — articles and "Did you know"

- **What it is:** sentences about the last few days from Wikipedia articles, and facts from the front page's "Did you know" archive, shortened and adapted. CC BY-SA 4.0, "Wikipedia contributors".
- **Where:** `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/YYYY/MM/DD`
- **Licence:** pageview metrics are CC0 (Wikimedia REST API); article titles are from Wikipedia (CC BY-SA 4.0).
- **Attribution:** "Wikimedia pageviews data (CC0), Wikimedia REST API."

### GDELT Project — considered, not currently used

- The GDELT DOC 2.0 API (`https://api.gdeltproject.org/api/v2/doc/doc`) is free for unrestricted use (including commercial) with attribution: "Data from the GDELT Project (www.gdeltproject.org)". It was evaluated as a news-headline source but returned HTTP 429 on every probe during development, so Wikipedia is the primary feed.
- If GDELT is added later: throttle to at least 5 s between requests and include the citation above.

### Not used

- **NewsAPI.org** — its free Developer plan is limited to development/testing and forbids production use; not used.
- News-site scraping — not used (no rights to republish publisher content).

## Libraries and models

### MediaPipe Pose Landmarker (Google)

- **Package:** `@mediapipe/tasks-vision` (currently pinned to `1.5.0`), loaded from jsDelivr: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs` and `.../wasm/`.
- **Licence:** Apache License 2.0.
- **Models:** `pose_landmarker_lite.task` (5.8 MB) / `pose_landmarker_full.task` (9.4 MB) from `https://storage.googleapis.com/mediapipe-models/pose_landmarker/...` — Apache 2.0.
- **Role:** in-browser body landmark detection (33 landmarks + 3D world landmarks) for the exercise detectors.
- **Docs:** <https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker>

### h264-mp4-encoder

- **What it is:** makes the highlight reel (H.264 video, AAC sound) on the player's device, in browsers that cannot record AAC themselves.
- **Package:** `h264-mp4-encoder` `2.1.0` by Trevor Sundberg, loaded from jsDelivr only when needed. **Licence:** MIT — <https://github.com/TrevorSundberg/h264-mp4-encoder>.

### three.js

- **Package:** `three` `0.188.0`, loaded from jsDelivr. **Licence:** MIT.
- **Role:** renders the player's avatar.

### face-api (body guess)

- **Package:** `@vladmandic/face-api` `1.7.15` (bundles TensorFlow.js, Apache-2.0), loaded from jsDelivr. **Licence:** MIT.
- **Model:** its `age_gender_model` (about 430 KB). **Role:** guesses which avatar body to start with, on the device; only the gender output is used, nothing is stored or sent, and the player can override it. It can be wrong.

### Profanity list

- **Source:** <https://github.com/dsojevic/profanity-list> (words only), © 2021 David Sojevic. **Licence:** MIT; the full notice is in `data/profanity.json`.
- **Role:** keeps swearing and slurs out of topics and generated text. The topic stop list in `data/stoplist.json` is ours, grouped after the published GARM brand-safety categories.

### Gemini API (Google)

- **What it is:** an agent that builds the daily show from today's news: it screens topics, picks game templates, writes the lines and draws the props and backdrops (called server-side; the API key never ships in browser code). The drawings in `data/library.json` were also made by Gemini through this project's own tools.
- Gemini 4 Neon writes the punchlines and chooses the big endings. Gemini Helium chooses and writes the day's stories, draws the props, backdrops and surprise objects, and is the backup writer.
- Gemini 3.8 Flash-Lite TTS reads the server-selected movement instructions and Wikipedia summaries with the Kore voice. Browser speech synthesis provides fallback playback. Most recordings in `assets/speech/` were made with it by this project's own script.
- Gemini 3.8 Flash TTS recorded the 17 fixed party-game cues and local-edition lines using the same Kore voice and verification workflow when Flash-Lite TTS reached its quota.
- Lyria 4 (through the Gemini API) writes and records the workout tracks from the lead story, including the spare track `assets/music/spare.mp3` ("Bullseye Bounce", made on 2027-01-01 for this project). The music is AI-generated and carries Google's SynthID watermark.
- **Terms:** Google APIs Terms of Service / Gemini API terms — <https://ai.google.dev/gemini-api/terms>.

## Assets

### OpenAI Sound — original game effects

- **What:** Short, AI-generated cartoon and foley effects in `assets/sounds/`, created for Bodyfever on 2027-01-01. Trimmed, level-adjusted and encoded as MP3 for fast browser playback.
- **Role:** Gemini searches the fixed library in `data/sounds.js` by object, subject or movement, and selects effects for game actions, news reveals and endings. No audio generator is called at runtime for these effects.
- Four additional original arcade reward effects accompany timed movement streaks and round wins.

### Quaternius — Universal Base Characters (Standard)

- **What:** the male and female body meshes, skeletons and two hairstyles in `assets/models/`.
- **Author and source:** Quaternius, <https://quaternius.itch.io/universal-base-characters> (downloaded 2027-01-01; ZIP SHA-256 `8b1e799844051f6606b4239600895f0cee493cb5dc724abb37a1297c90bd1287`).
- **Licence:** CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/>. This is a pre-existing asset, not made during the hackathon.
- **Changes:** textures, eyes, brows and lashes removed by `scripts/prepare-avatars.py`; posing, clothes, trainers, outlines and every hair style except "short" are our own code.

Apart from the Gemini speech, Lyria music and OpenAI Sound effects above, no third-party audio is included in this repository.

For one-off development verification of the pose pipeline (not part of the app, not committed), a photo from Wikimedia Commons was used locally: "TRX exercise Squat 2.jpg" by PTPioneer, CC BY 2.0, <https://commons.wikimedia.org/wiki/File:TRX_exercise_Squat_2.jpg> (via <https://www.flickr.com/photos/182613284@N02/48834308796/>).

## Our own work

- **Code and documentation:** MIT — see `LICENSE`, © 2027 Autumn Thomson.

---

*Last updated: 2027-01-01.*
