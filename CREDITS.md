# Credits and sources

Third-party libraries, models and data sources used by Bodyfever, with their licences and attribution text. Update this file whenever a dependency or source is added (see `AGENTS.md`).

## Runtime data sources

### NHS Live Well — Exercise (exercise list)

- **What it is:** the exercise list used for microgame vocabulary — the reviewed NHS Live Well exercise pages (strength, balance, flexibility, sitting, and the Strength and Flex how-to videos). We store **names + links only** (36 entries) in `data/nhs-exercises.json`; guidance is linked out to the NHS page rather than republished.
- **Where:** <https://www.nhs.uk/live-well/exercise/> — fetched politely (5 page requests, 1.5 s apart) by `scripts/fetch-nhs-exercises.py`; robots.txt allows `/live-well/`.
- **Licence:** Open Government Licence v3.0 — <https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/>.
- **Attribution (required):** "Contains public sector information licensed under the Open Government Licence v3.0." Also stated in the app's start gate / footer.
- **Review status at fetch (2027-01-01):** strength reviewed 2024-02-28 (next 2027-02-28), sitting 2024-01-18 (next 2027-01-18), videos 2025-05-03 (next 2028-05-03); **balance (reviewed 2023-11-07, due 2026-11-07) and flexibility (reviewed 2023-11-20, due 2026-11-20) are past their next-review dates** — flagged in the JSON `reviewDue` fields.
- **No NHS images or video are used.**

### Wikipedia — Portal:Current events

- **What it is:** daily news summaries (editor-written bullets with source links) used as the "what's happening in the news" feed for microgame generation.
- **Where:** <https://en.wikipedia.org/wiki/Portal:Current_events> — fetched through the MediaWiki API (`https://en.wikipedia.org/w/api.php`, page `Portal:Current_events/YYYY_Month_D`).
- **Licence:** CC BY-SA 4.0 (Wikipedia text).
- **Attribution (required):** "Wikipedia contributors, CC BY-SA 4.0" with a link to the portal page. Any adapted text from the page must stay under CC BY-SA 4.0; the generated game content uses the headlines as topics, not verbatim reproduction.

### Wikimedia pageviews — top articles

- **What it is:** the most-read Wikipedia articles of the previous day, used as a topic spark alongside Current events.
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

### Gemini API (Google)

- **What it is:** runtime generation of microgame parameters from today's news (called server-side; the API key never ships in browser code).
- **Terms:** Google APIs Terms of Service / Gemini API terms — <https://ai.google.dev/gemini-api/terms>.

## Assets

No third-party images, audio or video assets are included in this repository.

For one-off development verification of the pose pipeline (not part of the app, not committed), a photo from Wikimedia Commons was used locally: "TRX exercise Squat 2.jpg" by PTPioneer, CC BY 2.0, <https://commons.wikimedia.org/wiki/File:TRX_exercise_Squat_2.jpg> (via <https://www.flickr.com/photos/182613284@N02/48834308796/>).

## Our own work

- **Code and documentation:** MIT — see `LICENSE`, © 2027 Autumn Thomson.

---

*Last updated: 2027-01-01.*
