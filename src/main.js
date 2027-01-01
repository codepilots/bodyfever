import { settings, saveSettings } from "./settings.js";
import { NEWS_FEEDS } from "./news-feeds.js";
import { LENGTHS } from "./programme.js";
import { movementCue, tipText } from "./guidance.js";
import { broadcast, currentRound, renderShow } from "./show.js";
// Bodyfever prototype: webcam -> MediaPipe Pose Landmarker -> skeleton overlay
// -> move detector -> HUD.

import { avatarTargets } from "./avatar-pose.js";
import { createAvatar, HAIR_STYLES } from "./avatar.js";
import { createBodyGuesser } from "./gender.js";
import { createPoseLandmarker } from "./pose.js";
import { framingHint } from "./framing.js";
import { createCloseup } from "./closeup.js";
import { createMoveDetector } from "./detectors.js";
import { createOutbox, createRecorder } from "./recorder.js";
import { HEAD_AND_SHOULDERS, MOVES, SEATED, isVideo } from "./moves.js";
import { createTurner, turnPicture } from "./rotation.js";
import { readPose } from "./signals.js";

const $ = (id) => document.getElementById(id);
const els = {
  stage: $("stage"),
  video: $("video"),
  canvas: $("overlay"),
  gate: $("gate"),
  start: $("start-btn"),
  gateStatus: $("gate-status"),
  gateError: $("gate-error"),
  reps: $("reps"),
  title: $("title"),
  hint: $("hint"),
  unit: $("unit"),
  moveSelect: $("move-select"),
  next: $("next-btn"),
  moveLink: $("move-link"),
  videoList: $("video-list"),
  person: $("person"),
  direction: $("direction"),
  avatar: $("avatar"),
  fix: $("fix"),
  offer: $("offer"),
  offerYes: $("offer-yes"),
  offerNo: $("offer-no"),
  offerSeated: $("offer-seated"),
  bodySelect: $("body-select"),
  hairSelect: $("hair-select"),
  hairColor: $("hair-color"),
  skinSelect: $("skin-select"),
  controls: $("camera-controls"),
  cameraField: $("camera-field"),
  cameraSelect: $("camera-select"),
  cameraShape: $("camera-shape"),
  rotation: $("camera-rotation"),
  cameraOff: $("camera-off"),
  settingsStart: $("settings-start"),
  settingsStatus: $("settings-camera-status"),
  settingsError: $("settings-camera-error"),
  zoomField: $("zoom-field"),
  zoom: $("zoom"),
};

const saved=settings();
const settingsDialog=$("settings-screen");
const feedSelect=$("news-feed");
feedSelect.replaceChildren(...Object.entries(NEWS_FEEDS).map(([id,label])=>new Option(label,id)));
feedSelect.value=saved.feed;
const lengthSelect=$("length-select");
lengthSelect.value=saved.length;
function updateShow(){
  const {feed,length}=saveSettings({feed:feedSelect.value,length:lengthSelect.value}), long=length==="long";
  $("feed-label").textContent=long?"Long show":NEWS_FEEDS[feed];
  $("length-label").textContent=LENGTHS[length].about;
  $("length-help").textContent=long?"Plays the science, sport and culture feeds, with a short break between them. You can finish early."
    :"The boss always comes last.";
  feedSelect.disabled=long;
}
feedSelect.addEventListener("change",updateShow);
lengthSelect.addEventListener("change",updateShow);
updateShow();
$("reps-select").value=saved.reps;
$("reps-select").addEventListener("change",()=>saveSettings({reps:$("reps-select").value}));
$("open-settings").onclick=()=>settingsDialog.showModal();
$("close-settings").onclick=()=>settingsDialog.close();
$("open-credits").onclick=()=>$("credits-screen").showModal();
$("close-credits").onclick=()=>$("credits-screen").close();

let detector = null;
let move = null;
let moveId = "";
let praiseUntil = 0;

// The camera shows until the player is in frame, then the avatar takes over.
const FRAMES_TO_SWITCH = 8;
const LOST_MS = 500; // long enough to ignore a flicker
let avatar = null;
let guessBody = null;
let guessedBody = null;
let guessing = false;
let framesInView = 0;
let lastSeen = 0; // last time everything the move needs was visible
let lastTick = 0;

// Offered when only head and shoulders have been in view for a while.
const CLOSE_UP_MS = 2500;
let closeSince = null;
let offerDeclined = false;
let allowed = Object.keys(MOVES);
const links = new Map(); // move id -> NHS page
let landmarker = null;
let poseModule = null;
let drawing = null;
let stream = null;
let rafId = 0;
let lastVideoTime = -1;
let starting = false;

els.start.addEventListener("click", start);
els.settingsStart.addEventListener("click", start);
els.hairSelect.replaceChildren(
  new Option("Match avatar", ""),
  ...HAIR_STYLES.map((s) => new Option(s[0].toUpperCase() + s.slice(1), s)),
);
els.bodySelect.value=saved.body;
els.hairSelect.value=saved.hair;
els.hairColor.value=saved.hairColor;
els.skinSelect.value=saved.skin;
for (const el of [els.bodySelect, els.hairSelect, els.hairColor, els.skinSelect]) {
  el.addEventListener("input",()=>{
    saveSettings({body:els.bodySelect.value,hair:els.hairSelect.value,
      hairColor:els.hairColor.value,skin:els.skinSelect.value});
    applyLook();
  });
}
els.moveSelect.addEventListener("change", () => selectMove(els.moveSelect.value));
els.next.addEventListener("click", () => {
  const others = allowed.filter((id) => id !== moveId);
  selectMove(others[Math.floor(Math.random() * others.length)]);
});
els.cameraSelect.addEventListener("change", switchCamera);
els.cameraShape.value = saved.cameraShape;

// The picture is turned upright before anything else sees it.
const turner = createTurner({ mode: saved.rotation, start: saved.turn, onChange: (turn) => {
  saveSettings({ turn });
  detector.reset();
  showTurn();
} });
const turnedCanvas = document.createElement("canvas");
const trialCanvas = document.createElement("canvas");
const blankCanvas = document.createElement("canvas");
blankCanvas.getContext("2d"); // a canvas needs a context before it can be read
let picture; // what the player is being tracked in: the video, or a turned copy
els.rotation.value = saved.rotation;
els.rotation.addEventListener("change", () => {
  saveSettings({ rotation: els.rotation.value });
  turner.set(els.rotation.value, turner.turn);
  detector.reset();
  showTurn();
});
function showTurn() {
  const words = { 0: "The picture is not turned.", 90: "The picture is turned 90° clockwise.", 180: "The picture is turned upside down.", 270: "The picture is turned 90° anticlockwise." };
  $("rotation-status").textContent = words[turner.turn];
}
showTurn();
els.cameraShape.addEventListener("change", () => {
  saveSettings({ cameraShape: els.cameraShape.value });
  if (els.stage.classList.contains("live")) switchCamera();
});
els.zoom.addEventListener("input", () => setZoom(Number(els.zoom.value)));

function applyLook() {
  const choice = els.bodySelect.value;
  const body = choice === "auto" ? (guessedBody ?? "female") : choice;
  els.bodySelect.options[0].text = guessedBody ? `Auto guess (${guessedBody})` : "Auto guess";
  avatar?.setLook({
    body,
    hair: els.hairSelect.value || (body === "female" ? "ponytail" : "short"),
    hairColor: els.hairColor.value,
    skinColor: els.skinSelect.value,
  });
}

// Both are optional extras: if either fails, the game carries on without it.
function loadAvatar() {
  if (avatar) return;
  createAvatar(els.avatar)
    .then((created) => {
      avatar = created;
      applyLook();
    })
    .catch((err) => console.warn("[bodyfever] avatar unavailable, keeping the camera view", err));
  createBodyGuesser()
    .then((guess) => (guessBody = guess))
    .catch((err) => console.warn("[bodyfever] body guess unavailable", err));
}

function tryGuess(landmarks) {
  if (!guessBody || guessedBody || guessing || els.bodySelect.value !== "auto") return;
  guessing = true;
  guessBody(picture, landmarks)
    .then((body) => {
      if (!body) return;
      guessedBody = body;
      applyLook();
    })
    .catch((err) => console.warn("[bodyfever] body guess failed", err))
    .finally(() => (guessing = false));
}

function showCamera() {
  framesInView = 0;
  els.stage.classList.remove("avatar-on");
}

els.offerYes.addEventListener("click", () => limitMoves(HEAD_AND_SHOULDERS));
els.offerSeated.addEventListener("click", () => limitMoves(SEATED));
els.offerNo.addEventListener("click", () => {
  offerDeclined = true;
  els.offer.hidden = true;
});
function limitMoves(ids) {
  allowed = ids;
  const mode=ids===SEATED?"seated":ids===HEAD_AND_SHOULDERS?"head":"all";
  $("practice-mode").value=mode;
  saveSettings({practiceMode:mode});
  els.offer.hidden = true;
  if(mode==="all") offerDeclined=false;
  markAllowed();
  if (!ids.includes(moveId)) selectMove(ids[0]);
}

function markAllowed() {
  for (const option of els.moveSelect.querySelectorAll("option")) {
    option.disabled = option.hidden = !allowed.includes(option.value);
  }
  for (const group of els.moveSelect.querySelectorAll("optgroup")) {
    group.hidden = [...group.children].every((o) => o.disabled);
  }
}

function checkCloseUp(landmarks) {
  const seen = (i) => (landmarks?.[i]?.visibility ?? 0) >= 0.5;
  const closeUp = seen(0) && seen(11) && seen(12) && !seen(23) && !seen(24);
  if (!closeUp) {
    closeSince = null;
    els.offer.hidden = true;
    return;
  }
  closeSince ??= performance.now();
  const limited = allowed.length < Object.keys(MOVES).length;
  els.offer.hidden = limited || offerDeclined || performance.now() - closeSince < CLOSE_UP_MS;
}

$("practice-mode").addEventListener("change",()=>{
  const mode=$("practice-mode").value;
  limitMoves(mode==="seated"?SEATED:mode==="head"?HEAD_AND_SHOULDERS:Object.keys(MOVES));
});
const initialMode=saved.practiceMode;
limitMoves(initialMode==="seated"?SEATED:initialMode==="head"?HEAD_AND_SHOULDERS:Object.keys(MOVES));
selectMove(allowed.includes(saved.practiceMove)?saved.practiceMove:allowed[0]);
loadMoveList().catch((err) => console.error("[bodyfever] move list failed", err));

function selectMove(id) {
  moveId = id;
  saveSettings({practiceMove:id});
  move = MOVES[id];
  detector = createMoveDetector(move);
  els.moveSelect.value = id;
  els.title.textContent = id.replaceAll("-", " ").toUpperCase();
  els.hint.textContent = move.rough ? `${move.hint} (rough detection)` : move.hint;
  els.unit.textContent = move.hold ? `OF ${move.target} SECONDS` : `OF ${move.target} REPS`;
  els.reps.textContent = "0";
  praiseUntil = 0;
  showCamera();
  els.fix.textContent = "";
  direct(movementCue(move,{step:0,side:0,needsFirst:Boolean(move.first),calibrating:Boolean(move.base)}).toUpperCase());
  els.moveLink.hidden = !links.has(id);
  if (links.has(id)) els.moveLink.href = links.get(id);
}

// Group the picker by NHS page; video entries become plain links.
async function loadMoveList() {
  const response = await fetch("data/nhs-exercises.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { pages } = await response.json();
  const groups = [];
  for (const page of pages) {
    const group = document.createElement("optgroup");
    group.label = page.title;
    for (const { id, name, url } of page.exercises) {
      if (isVideo(page.id, id)) {
        const item = document.createElement("li");
        const link = Object.assign(document.createElement("a"), { href: url, textContent: name });
        link.target = "_blank";
        link.rel = "noopener";
        item.append(link);
        els.videoList.append(item);
      } else if (!links.has(id)) {
        links.set(id, url);
        group.append(new Option(name, id));
      }
    }
    if (group.children.length) groups.push(group);
  }
  const party = document.createElement("optgroup");
  party.label = "Party moves";
  for (const id of ["head-shoulders-knees-toes", "punch"]) {
    const name = id.replaceAll("-", " ");
    party.append(new Option(name[0].toUpperCase() + name.slice(1), id));
  }
  groups.push(party);
  const seated = document.createElement("optgroup");
  seated.label = "Seated versions";
  for (const [id, move] of Object.entries(MOVES)) {
    if (!move.standing) continue;
    links.set(id, links.get(move.standing));
    const name = id.replaceAll("-", " ");
    seated.append(new Option(name[0].toUpperCase() + name.slice(1), id));
  }
  els.moveSelect.replaceChildren(...groups, seated);
  markAllowed();
  selectMove(moveId);
}

async function start() {
  if (starting) return;
  starting = true;
  for (const el of [els.start, els.settingsStart, els.cameraShape]) el.disabled = true;
  setGateError("");
  try {
    if (!landmarker) {
      setGateStatus("Loading pose model (first load downloads ~20 MB)…");
      const loaded = await createPoseLandmarker({
        onLog: (m) => console.log("[pose]", m),
      });
      landmarker = loaded.landmarker;
      poseModule = loaded.module;
      drawing = new poseModule.DrawingUtils(els.canvas.getContext("2d"));
    }
    setGateStatus("Requesting camera…");
    const device=settings().camera;
    try { await openCamera(device || undefined); }
    catch(err){
      if(!device || !["NotFoundError","OverconstrainedError"].includes(err.name)) throw err;
      await openCamera();
    }
    detector.reset();
    showCamera();
    loadAvatar();
    els.gate.hidden = true;
    els.cameraOff.hidden = true;
    els.stage.classList.add("live");
    lastVideoTime = -1;
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  } catch (err) {
    console.error("[bodyfever] start failed", err);
    setGateError(describeError(err));
    setGateStatus("Camera stays on this device.");
  } finally {
    starting = false;
    for (const el of [els.start, els.settingsStart, els.cameraShape]) el.disabled = false;
  }
}

async function openCamera(deviceId) {
  // Release the old camera first: many phones can only open one at a time.
  stream?.getTracks().forEach((t) => t.stop());
  stream = await getCameraStream(deviceId);
  els.video.srcObject = stream;
  await els.video.play();
  lastVideoTime = -1;
  await showCameraControls();
}

async function switchCamera() {
  const previous = stream?.getVideoTracks()[0]?.getSettings().deviceId;
  els.cameraSelect.disabled = els.cameraShape.disabled = true;
  try {
    await openCamera(els.cameraSelect.value);
  } catch (err) {
    console.error("[bodyfever] camera switch failed", err);
    try {
      await openCamera(previous);
    } catch (fallbackErr) {
      // Neither camera opens: go back to the start gate with a retry button.
      els.gate.hidden = false;
      els.cameraOff.hidden = false;
      els.stage.classList.remove("live");
      els.controls.hidden = true;
      cancelAnimationFrame(rafId);
      closeup.hide();
      setGateError(describeError(fallbackErr));
    }
  } finally {
    els.cameraSelect.disabled = els.cameraShape.disabled = false;
  }
}

async function showCameraControls() {
  const track = stream.getVideoTracks()[0];
  const cameraSettings = track.getSettings();
  // Another camera may be the other way up.
  const { camera, turn, rotation } = settings();
  turner.set(rotation, camera === (cameraSettings.deviceId ?? "") ? turn : 0);
  showTurn();

  // Selfie view is mirrored; a rear camera should not be.
  els.stage.classList.toggle("rear", cameraSettings.facingMode === "environment");

  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "videoinput" && d.deviceId,
  );
  els.cameraSelect.replaceChildren(
    ...cameras.map((d, i) => new Option(d.label || `Camera ${i + 1}`, d.deviceId)),
  );
  els.cameraSelect.value = cameraSettings.deviceId;
  saveSettings({camera:cameraSettings.deviceId ?? ""});
  els.cameraField.hidden = cameras.length===0;

  const zoom = track.getCapabilities?.().zoom;
  els.zoomField.hidden = !zoom || zoom.max <= zoom.min;
  if (!els.zoomField.hidden) {
    els.zoom.min = zoom.min;
    els.zoom.max = zoom.max;
    els.zoom.step = zoom.step || 0.1;
    const value=Math.min(zoom.max,Math.max(zoom.min,settings().zoom ?? zoom.min));
    els.zoom.value=value;
    await setZoom(Number(els.zoom.value));
  }

  els.controls.hidden = els.cameraField.hidden && els.zoomField.hidden;
}

async function setZoom(value) {
  try {
    await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: value }] });
    saveSettings({zoom:value});
  } catch (err) {
    console.warn("[bodyfever] zoom failed", err);
  }
}

async function getCameraStream(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    const err = new Error("Camera API unavailable in this context");
    err.name = "UnsupportedError";
    throw err;
  }
  // Phone sensors are 4:3, so 16:9 video can crop the view. Webcams are usually 16:9.
  const shape = settings().cameraShape;
  const fourThree = shape === "auto" ? matchMedia("(pointer: coarse)").matches : shape === "4:3";
  return navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: fourThree ? 1024 : 1280 },
      height: { ideal: fourThree ? 768 : 720 },
      aspectRatio: { ideal: fourThree ? 4 / 3 : 16 / 9 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
      zoom: true, // asks for zoom control; ignored by cameras without it
    },
    audio: false,
  });
}

function describeError(err) {
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera permission was denied. Allow camera access (padlock icon in the address bar) and press the button again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera found. Connect a webcam and press the button again.";
    case "NotReadableError":
      return "The camera is in use by another app. Close it and try again.";
    case "UnsupportedError":
      return "This browser can't access the camera here. Open the page over https:// or http://localhost in a modern browser.";
    default:
      return `Could not start: ${err?.message || err}`;
  }
}

function setGateStatus(text) {
  els.gateStatus.textContent = els.settingsStatus.textContent = text;
}

function setGateError(text) {
  els.gateError.textContent = els.settingsError.textContent = text;
}

const closeup = createCloseup($("closeup"));

// Movement recordings for testing: joint positions, never pictures.
const outbox = createOutbox(({ saved, kept }) => {
  $("record-status").textContent = [saved && `${saved} saved to the test server.`, kept && `${kept} ready to download.`].filter(Boolean).join(" ");
  $("record-download").hidden = !kept;
});
const recorder = createRecorder(outbox.save);
let recording = settings().record;
$("record-moves").checked = recording;
$("rec-sign").hidden = !recording;
$("record-moves").addEventListener("change", () => {
  recording = $("record-moves").checked;
  saveSettings({ record: recording });
  $("rec-sign").hidden = !recording;
  if (!recording) recorder.finish("stopped");
});
$("record-download").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(outbox.kept)], { type: "application/json" }));
  link.download = "bodyfever-moves.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
});

function record(key, info, landmarks, world, out, now) {
  if (!recording) return;
  const { width: w, height: h } = els.canvas;
  recorder.add(key, { ...info, aspect: w / h, camera: `${w}x${h}`, turn: turner.turn }, { landmarks, world, out, now });
}

let trackedPoints;
// Match object-fit:contain and the camera mirror while the model loads.
function cameraAnchors() {
  if (!trackedPoints) return null;
  const {clientWidth:w,clientHeight:h}=els.video;
  const {width:videoWidth,height:videoHeight}=els.canvas;
  if (!w || !h || !videoWidth || !videoHeight) return null;
  const scale=Math.min(w/videoWidth,h/videoHeight);
  const mirror=els.stage.classList.contains("rear")?1:-1;
  function point(i){
    const {x,y}=trackedPoints[i];
    return {x:.5+mirror*(x-.5)*videoWidth*scale/w,y:.5+(y-.5)*videoHeight*scale/h};
  }
  const left=point(23),right=point(24);
  return {Head:point(0),pelvis:{x:(left.x+right.x)/2,y:(left.y+right.y)/2},
    hand_l:point(15),hand_r:point(16),foot_l:point(27),foot_r:point(28),
    upperarm_l:point(11),upperarm_r:point(12)};
}

function loop() {
  rafId = requestAnimationFrame(loop);
  const now = performance.now();
  if (els.stage.classList.contains("avatar-on")) avatar.render((now - lastTick) / 1000);
  if (els.stage.classList.contains("on-air")) {
    renderShow(els.stage.classList.contains("avatar-on") ? avatar.anchors() : cameraAnchors(), now);
  }
  lastTick = now;
  const video = els.video;
  const canvas = els.canvas;
  if (video.readyState < 2 || video.videoWidth === 0) return;

  const ctx = canvas.getContext("2d");

  let result = null, landmarks = null;
  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    try {
      const turn = turner.next, trial = turn !== turner.turn;
      const source = turnPicture(video, turn, trial ? trialCanvas : turnedCanvas);
      result = landmarker.detectForVideo(turner.blank ? blankCanvas : source, performance.now());
      landmarks = result.landmarks?.[0] ?? null;
      const sideways = turn % 180 !== 0;
      const [width, height] = sideways ? [video.videoHeight, video.videoWidth] : [video.videoWidth, video.videoHeight];
      if (!turner.saw(landmarks, width / height, now)) return; // only trying out a turn
      picture = source;
      els.stage.classList.toggle("turned", turn !== 0);
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      ctx.clearRect(0, 0, width, height);
      // The video element can't be shown as it is, so its turned copy goes under the skeleton.
      if (turn) ctx.drawImage(source, 0, 0);
    } catch (err) {
      console.error("[bodyfever] detect error", err);
    }
  }

  if (!result) return; // same video frame as last time
  let pose = null;
  if (landmarks) {
    drawSkeleton(landmarks);
    const aspect = canvas.width / canvas.height;
    const screen = landmarks.map((l) => ({ ...l, x: l.x * aspect }));
    pose = readPose(screen, result.worldLandmarks?.[0] ?? screen);
  }
  trackedPoints=landmarks;
  const world = result.worldLandmarks?.[0];
  const game = currentRound();
  const round = broadcast(pose, performance.now(), landmarks, { source: picture, aspect: canvas.width / canvas.height });
  if (els.stage.classList.contains("on-air")) {
    updateView(landmarks, world, Boolean(landmarks) && (round?.visible ?? true));
    if (game && round) {
      record(game, { where: "show", game: game.title, key: game.key, move: game.move, target: game.target }, landmarks, world, round, now);
      if (game.won !== undefined) recorder.finish(game.won ? "won" : "missed");
    }
    return;
  }
  const out = detector.update(pose, performance.now());
  const inFrame = Boolean(landmarks) && out.visible;
  updateView(landmarks, result.worldLandmarks?.[0], inFrame || out.done);
  showProgress(out, Boolean(landmarks), landmarks);
  closeup.update({ id: moveId, move, picture, landmarks, out, now, stuck: out.stuck && !out.done,
    aspect: canvas.width / canvas.height, mirror: !els.stage.classList.contains("rear") });
  record(detector, { where: "practice", move: moveId, target: move.target }, landmarks, world, out, now);
  checkCloseUp(landmarks);
}

// Avatar while the move can see what it needs; camera when it can't.
function updateView(landmarks, world, inFrame) {
  const now = performance.now();
  if (landmarks && world) {
    tryGuess(landmarks);
    avatar?.setPose(avatarTargets(landmarks, world, !els.stage.classList.contains("rear")));
  }
  if (inFrame) {
    lastSeen = now;
    framesInView += 1;
    if (avatar && framesInView >= FRAMES_TO_SWITCH) els.stage.classList.add("avatar-on");
  } else {
    framesInView = 0;
    if (now - lastSeen > LOST_MS) showCamera();
  }
}

function showProgress(out, playerFound, landmarks) {
  els.person.textContent = playerFound ? "PLAYER LOCKED" : "NO PLAYER — STEP BACK";
  els.person.dataset.on = playerFound ? "1" : "0";
  els.reps.textContent = String(Math.floor(out.progress));
  if (out.counted) praiseUntil = performance.now() + 600;

  // While the avatar is still up, a brief dropout isn't worth shouting about.
  const flicker = (!playerFound || !out.visible) && els.stage.classList.contains("avatar-on");
  els.fix.textContent =
    out.visible && out.stuck && !out.done
      ? tipText(out).toUpperCase()
      : out.done || flicker || out.visible
      ? ""
      : playerFound
        ? framingHint(out.missing, landmarks)
        : "GET YOUR WHOLE BODY IN THE PICTURE";

  if (out.done) direct(move.hold ? "RELAX — YOU WIN!" : "YOU WIN!", "good");
  else if (flicker) return;
  else if (!playerFound) direct("STEP INTO VIEW", "warn");
  else if (!out.visible) direct("SHOW MORE OF YOU", "warn");
  else if (out.holding) direct(`HOLD IT! ${Math.ceil(move.target - out.progress)}`, "good");
  else direct(movementCue(move,out).toUpperCase(),out.calibrating?"warn":performance.now()<praiseUntil?"good":"");
}

function direct(text, tone = "") {
  // Only touch the DOM on change, so screen readers don't repeat it every frame.
  if (els.direction.textContent !== text) els.direction.textContent = text;
  els.direction.dataset.tone = tone;
}

function drawSkeleton(landmarks) {
  try {
    drawing.drawConnectors(landmarks, poseModule.PoseLandmarker.POSE_CONNECTIONS, {
      color: "#39ffb0",
      lineWidth: 4,
    });
    drawing.drawLandmarks(landmarks, {
      color: "#ffffff",
      fillColor: "#ffffff",
      radius: 3,
    });
  } catch (err) {
    console.warn("[bodyfever] draw error", err);
  }
}
