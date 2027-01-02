# Bodyfever

Silly WarioWare-style fitness microgames you play by moving in front of your webcam — with new games generated on the fly from today's news by the Gemini API.

## What this is

- **Input:** laptop webcam → [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) (`@mediapipe/tasks-vision@1.5.0`, Apache-2.0, WASM + WebGL GPU delegate). 33 landmarks per frame; squat / star-jump / punch detectors built on joint angles with hysteresis (state machines).
- **Output:** a stream of short (5–15 s) microgames — "hundreds of silly minigames" vocabulary — rendered in the browser and controlled by body movement.
- **The twist:** a short Gemini API agent loop reads today's stories (gathered from Wikipedia and chosen by a Gemini editor) and instantiates a new microgame from the template library for whatever is happening in the world.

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
npm run show          # make today's show now; add "-- world" for another feed
npm run costs         # tokens and price of today's Gemini requests, by model and job
npm run replay        # list test recordings; add "-- last" to step through the newest
npm run start:https  # self-signed HTTPS on port 8443, for testing from another device
npm run deploy:tailnet      # same server, shared with your own Tailscale devices on port 8446
npm run deploy:tailnet:off  # stop sharing
# Live daily programmes are saved in .cache/ (delete the file to ask Gemini again)
```

What's in the prototype (v0.1): webcam → MediaPipe Pose Landmarker (pinned `@mediapipe/tasks-vision@1.5.0`, `pose_landmarker_lite`) → live skeleton overlay → one short game for each of the 39 movements in `data/nhs-exercises.json`, plus the original head-shoulders-knees-toes and alternating air-punch party games (rep or hold, confirmed over several frames, visibility gate) → HUD with target and win state. Once the player is in frame the camera picture is replaced by a flat-coloured 3D avatar (three.js; CC0 Quaternius bodies) with bouncy preset hair; its starting body is guessed on-device (face-api) and can be changed. Arm and upper-body moves also have seated versions that need no hips in view. Video entries are linked out. Some moves can only be roughly detected with one webcam and say so on screen.

## Credits

See [CREDITS.md](CREDITS.md) for third-party libraries, models and data sources with licences and attribution.

## Status

- 2027-01-01: project created, repo initialised.
- 2027-01-01: v0.1 prototype — camera loop, pose landmarker, skeleton overlay, squat counter + unit tests (issue #1).
- Name checked 2027-01-01 (no live trademark found; descriptive phrase).

## Licence

MIT — see [LICENSE](LICENSE). Bundled third-party assets keep their own licences: MediaPipe (`@mediapipe/tasks-vision`, Apache-2.0), pose models (Apache-2.0), three.js (MIT), face-api (MIT), h264-mp4-encoder (MIT), Quaternius characters (CC0). Wikipedia summaries and their spoken adaptations remain under CC BY-SA 4.0.

## Daily edition

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` locally or configure that variable on the server. Keep it out of browser code. Serve the Node function at `GET /api/daily` alongside the static client. Both local start commands include it.

Each day starts with the stories (`api/reporter.js`). Our code asks Wikipedia for sentences dated in the last few days, yesterday's popular articles and the past week's "Did you know" facts. One call to `gemini-helium`, as editor, picks the best for every feed and writes a headline and a spoken line for each. A story with a name or number that is not in its source is refused. If there is no paper, popular topics and Current events are used instead.

Gemini (`gemini-3.5-flash-lite`, with `gemini-3.1-flash-lite` as backup) runs the newsroom as an agent loop (`api/newsroom.js`):

1. Topics come from Wikipedia. Word lists (`data/stoplist.json`, `data/profanity.json`) remove unsuitable ones, living people are left out, and Gemini then screens the rest by meaning.
2. The director calls tools: `get_headlines`, `list_templates`, `search_library`, `search_sounds`, `draw_art`, `add_game`, `remove_game` and `publish`. It picks a game template whose action suits each story (for `carry`, also where things are picked up and put down), writes the lines, and chooses a prop, a backdrop and sounds.
3. If nothing in the art library fits, `draw_art` asks Gemini to draw it as a short list of flat shapes in the house style (`api/style.js`). The director is shown a picture of the result and can ask for another.
4. Every tool checks its input, and refusals go back to the director to fix. Model output is only ever data and is never executed.

After the loop, `api/writer.js` makes one short call to a stronger model (`gemini-4-neon`, with `gemini-helium` as backup). It gets the finished games and their news summaries, and returns a win and a miss punchline, the full-screen ending for each, a comic-book sound for every rep and a surprise object that completes the joke. `gemini-helium` draws those objects in the same flat-shape format. Every line is checked for length and unsuitable words. If the call fails, the director's own lines are used. This happens once per saved show.

The art library is `data/library.json` (shipped, drawn by Gemini and checked by eye) plus every new drawing in the ignored `.cache/library/`. `gemini-helium` draws the props and backdrops, then looks at each prop and draws it again. New shows reuse only its drawings. Reviewed replacements retire the old library entries; cached shows display the updated art while the saved story, original drawing and speech stay in the archive. Shows are saved per UTC day and selected news feed, and the local server prepares the default mixed edition before anyone asks. No camera data is sent. Without a key, or if the loop fails, the game plays a labelled local edition with shipped art.

Saved shows stay in `.cache/` and are reused. When a feed has fewer than five suitable stories, Gemini makes games for the stories there are, and games from previous days fill the gaps with their own art. They are introduced as "From our archive". `GET /api/shows` lists the previous shows, and `GET /api/daily?day=YYYY-MM-DD&feed=…` (with the same `day` on `/api/speech`) serves one again. Past shows only build up on a host with a persistent disk.

### Highlight reel

`src/reel.js` films the last moments of each round and the player's reaction, then cuts a 9:16 video in the browser with the headline, the punchline and the score. It shows the avatar unless the player chooses their camera picture in Settings, where it can also be turned off. Browsers that cannot record AAC sound, which X insists on, get their MP4 from h264-mp4-encoder on the same device (`src/reel-recorder.js`). Nothing is uploaded. On phones the post buttons open the share sheet with the video attached. On computers they save the video, copy a caption and open X, Instagram, YouTube or TikTok, because websites cannot attach a video to a post there.

### Sound effects

The original cartoon sound effects in `assets/sounds/` were generated with OpenAI Sound for Bodyfever. The shared library in `data/sounds.js` describes each clip, tags it by subject and lists recommended effects for each game template and ending. Gemini's director can call `search_sounds` to discover effects for movements, sports, news, everyday objects, technology, transport, animals and weather. It selects a movement sound and may choose a different sound to introduce the headline. The punchline writer chooses effects for the endings. All choices are checked against the shipped library. The browser downloads only the effects needed for the current show and plays them at confirmed progress, titles and endings, including in highlight reels. Older shows and local editions use the template defaults. The original synthesized cues are available if an audio file cannot load.

Four original arcade reward sounds are driven by the player's rhythm. Consecutive moves on the beat sound progressively higher and more energetic, switching to a combo burst at three. Winning a round earns a victory flourish whose intensity grows with the number of timed moves, with a jackpot flourish when every target rep lands on the beat. Highlight reels replay the same feedback.

The audio clock schedules effects on musical subdivisions and compensates for each clip's attack. The visual clock accounts for the device's playback latency separately. When a track has a confidently detected major or minor key, original synthesized combo and victory notes follow its scale; otherwise the recorded arcade cues are used. Title impacts have a short lead-in fill, the final three beats have rising countdown ticks, and effects briefly duck the music through a separate gain stage. Thematic hit sounds vary slightly in pitch and pan gently with the position of their prop. Reels use the same beat grid, tuning and feedback.

The proposal catalogue is separate from the playable subset. Pass the JSON files keyed by filename without extension to `proposal(data, exerciseId, themeId)` in `src/catalogue.js` to expand any of the 2,550 original pitches. The playable combinations are in `data/minigames.json`.

## Spoken show

Play Daily Show enters fullscreen where supported. Use **Repeat** to hear the current round again, **Sound off** to mute, or **Exit show** to return to practice. The show introduces the news topic, challenge, exercise name and target before starting the timer. During play, spoken directions follow confirmed movement steps and repeat if progress stalls. The result closes the story. The avatar interacts with props using projected joints. Camera landmarks provide the same attachment points while the avatar loads.

The server uses Gemini 3.8 Flash-Lite TTS with the Kore voice for movement cues and news. Current Events summaries and article introductions come from Wikipedia contributors, CC BY-SA 4.0, shortened and adapted. For a popular article, the writer tells its story in one or two sentences from the introduction; a retelling with a name or number that is not in the source is refused, and two of the article's own sentences are read instead (`api/story.js`). Pages that are among the most read every week are left out, because they have no news behind them. The results include transcripts and source links. Local fallback editions contain movement cues only.

### Music

`api/track.js` asks Lyria 4, through the Gemini API, for one five-minute instrumental workout track per saved show, written from the lead story and its game. Each request costs about $0.10, so a server only makes them with `MAKE_TRACKS=yes`; on a host without a persistent disk, every restart would pay again. Tracks are kept in the ignored `.cache/music/` and served by `GET /api/track?feed=…`. Otherwise the show plays `assets/music/spare.mp3`, also made with Lyria. The music is AI-generated, and the reel says so.

`src/track.js` listens to the track in the browser to find its exact speed, first beat and loop, then runs the clock for the whole show. Rounds start on a beat, dodges and wait/go cues are counted in beats, props bounce in time, and titles, rep hits and reel cuts snap to the beat. Reps finished in time with the music earn an "On the beat" bonus (`src/groove.js`), which learns how late each device notices a movement. It is for show: it does not change who wins a round.

Serve both `GET /api/daily?feed=…` and `GET /api/speech?id=…&feed=…` with the same server environment. Only scripts from the day's programme can be synthesized. Lines that never change (directions, boss rounds and the local edition) are recorded once with `npm run speech` and shipped in `assets/speech/`. The rest of each day's lines are recorded a few at a time in one request, cut apart at the pauses, and listened back to by Gemini, so a show needs about four speech requests instead of forty. WAVs are keyed by model, voice, style and text. The server shares concurrent requests and reuses clips in memory and in the ignored `.cache/speech/` directory. Persistent reuse across restarts requires a writable persistent disk. Browser caching and Web Audio handle playback. Before the first round, the show downloads and decodes all introductions, directions and possible endings on the player's device. A second tap starts playback, and failed clips can be retried individually or played with the browser's fallback voice. If a clip is unavailable or late, the browser's speech synthesis reads the script when supported.

The fixed party-game cues were recorded with `npm run speech -- --model=gemini-3.8-flash-tts` when Flash-Lite TTS reached its quota, using the same Kore voice. The running app uses its usual speech model.


## Camera rotation

A webcam mounted on its side gives a taller view. The app tries the picture each way up, keeps the one where the player looks most complete and upright, and remembers it. **Settings → Camera → Camera rotation** can fix it instead.

## Recording moves for testing

Turn on **Settings → Testing → Record my moves** when a movement does not count. Each round is saved as joint positions and the game's judgement of every frame, never camera pictures. The local server keeps them in the ignored `.recordings/` folder (newest 200). `npm run replay` runs them through the current detector. The public app has no such endpoint, so there the recordings stay in the browser until you download them.

## Settings

Open **Settings** to choose Mixed news, World & oddities, Culture & entertainment, Sport, or Science & nature. One editor's run a day fills them all. Each feed has a separate saved daily edition. If the selected feed lacks five suitable stories or generation fails, the loading screen identifies the local fallback.

**Show length** is Quick (3 games), Standard (5 games) or Long. Each ends with a boss. Long plays the science, sport and culture feeds as three editions, with a skippable break between them. The first edition loads before play and the rest load during it. Games are ordered to vary the kind of movement, a story is never told twice in one show, and finishing early still prints a front page. **Past shows** on the main page plays a saved show from a previous day again.

**Reps per round** sets every target in the daily show, including the boss, from 2 to 5. Hold rounds use the same number of seconds. Rounds get longer to fit, up to 15 seconds. The games stay the same, but introductions that state a new target are recorded the first time they are needed.

`MAKE_SHOWS=no` stops the server making new shows: saved shows and past games still play, and `npm run show` makes one on request. Leave it on for the public app.

The news feed, show length, reps per round, avatar appearance, sound, camera, camera shape and zoom, practice move and practice mode are saved in browser local storage. Camera IDs and appearance choices stay on the device. The game's speech cache is shared across editions by clip content.
