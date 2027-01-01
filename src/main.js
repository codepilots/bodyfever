import { broadcast } from "./show.js";
// Bodyfever prototype: webcam -> MediaPipe Pose Landmarker -> skeleton overlay
// -> move detector -> HUD.

import { createPoseLandmarker } from "./pose.js";
import { createMoveDetector } from "./detectors.js";
import { MOVES, isVideo } from "./moves.js";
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
  controls: $("camera-controls"),
  cameraField: $("camera-field"),
  cameraSelect: $("camera-select"),
  zoomField: $("zoom-field"),
  zoom: $("zoom"),
};

let detector = null;
let move = null;
let moveId = "";
let praiseUntil = 0;
const links = new Map(); // move id -> NHS page
let landmarker = null;
let poseModule = null;
let drawing = null;
let stream = null;
let rafId = 0;
let lastVideoTime = -1;
let starting = false;

els.start.addEventListener("click", start);
els.moveSelect.addEventListener("change", () => selectMove(els.moveSelect.value));
els.next.addEventListener("click", () => {
  const others = Object.keys(MOVES).filter((id) => id !== moveId);
  selectMove(others[Math.floor(Math.random() * others.length)]);
});
els.cameraSelect.addEventListener("change", switchCamera);
els.zoom.addEventListener("input", () => setZoom(Number(els.zoom.value)));

selectMove("squat");
loadMoveList().catch((err) => console.error("[bodyfever] move list failed", err));

function selectMove(id) {
  moveId = id;
  move = MOVES[id];
  detector = createMoveDetector(move);
  els.moveSelect.value = id;
  els.title.textContent = id.replaceAll("-", " ").toUpperCase();
  els.hint.textContent = move.rough ? `${move.hint} (rough detection)` : move.hint;
  els.unit.textContent = move.hold ? `OF ${move.target} SECONDS` : `OF ${move.target} REPS`;
  els.reps.textContent = "0";
  praiseUntil = 0;
  direct(move.first?.say ?? move.say[0].replace("{side}", "LEFT"));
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
  els.moveSelect.replaceChildren(...groups);
  selectMove(moveId);
}

async function start() {
  if (starting) return;
  starting = true;
  els.start.disabled = true;
  els.gateError.textContent = "";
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
    await openCamera();
    detector.reset();
    els.gate.hidden = true;
    els.stage.classList.add("live");
    lastVideoTime = -1;
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  } catch (err) {
    console.error("[bodyfever] start failed", err);
    els.gateError.textContent = describeError(err);
    setGateStatus("Camera stays on this device.");
  } finally {
    starting = false;
    els.start.disabled = false;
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
  els.cameraSelect.disabled = true;
  try {
    await openCamera(els.cameraSelect.value);
  } catch (err) {
    console.error("[bodyfever] camera switch failed", err);
    try {
      await openCamera(previous);
    } catch (fallbackErr) {
      // Neither camera opens: go back to the start gate with a retry button.
      els.gate.hidden = false;
      els.stage.classList.remove("live");
      els.controls.hidden = true;
      cancelAnimationFrame(rafId);
      els.gateError.textContent = describeError(fallbackErr);
    }
  } finally {
    els.cameraSelect.disabled = false;
  }
}

async function showCameraControls() {
  const track = stream.getVideoTracks()[0];
  const settings = track.getSettings();

  // Selfie view is mirrored; a rear camera should not be.
  els.stage.classList.toggle("rear", settings.facingMode === "environment");

  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "videoinput" && d.deviceId,
  );
  els.cameraSelect.replaceChildren(
    ...cameras.map((d, i) => new Option(d.label || `Camera ${i + 1}`, d.deviceId)),
  );
  els.cameraSelect.value = settings.deviceId;
  els.cameraField.hidden = cameras.length < 2;

  const zoom = track.getCapabilities?.().zoom;
  els.zoomField.hidden = !zoom || zoom.max <= zoom.min;
  if (!els.zoomField.hidden) {
    els.zoom.min = zoom.min;
    els.zoom.max = zoom.max;
    els.zoom.step = zoom.step || 0.1;
    els.zoom.value = zoom.min; // start as wide as the camera goes
    await setZoom(zoom.min);
  }

  els.controls.hidden = els.cameraField.hidden && els.zoomField.hidden;
}

async function setZoom(value) {
  try {
    await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: value }] });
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
  return navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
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
  els.gateStatus.textContent = text;
}

function loop() {
  rafId = requestAnimationFrame(loop);
  const video = els.video;
  const canvas = els.canvas;
  if (video.readyState < 2 || video.videoWidth === 0) return;

  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    els.stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  }

  let result = null;
  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    try {
      result = landmarker.detectForVideo(video, performance.now());
    } catch (err) {
      console.error("[bodyfever] detect error", err);
    }
  }

  const ctx = canvas.getContext("2d");
  if (result) ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!result) return; // same video frame as last time
  const landmarks = result.landmarks?.[0] ?? null;
  let pose = null;
  if (landmarks) {
    drawSkeleton(landmarks);
    const aspect = canvas.width / canvas.height;
    const screen = landmarks.map((l) => ({ ...l, x: l.x * aspect }));
    pose = readPose(screen, result.worldLandmarks?.[0] ?? screen);
  }
  broadcast(pose, performance.now());
  showProgress(detector.update(pose, performance.now()), Boolean(landmarks));
}

function showProgress(out, playerFound) {
  els.person.textContent = playerFound ? "PLAYER LOCKED" : "NO PLAYER — STEP BACK";
  els.person.dataset.on = playerFound ? "1" : "0";
  els.reps.textContent = String(Math.floor(out.progress));
  if (out.counted) praiseUntil = performance.now() + 600;

  if (out.done) direct("YOU WIN!", "good");
  else if (!playerFound) direct("STEP INTO VIEW", "warn");
  else if (!out.visible) direct("SHOW MORE OF YOU", "warn");
  else if (out.calibrating) direct(move.ready ?? "STAND STILL", "warn");
  else if (performance.now() < praiseUntil) direct("NICE!", "good");
  else if (out.holding) direct(`HOLD IT! ${Math.ceil(move.target - out.progress)}`, "good");
  else if (out.needsFirst) direct(move.first.say);
  else direct(move.say[out.step].replace("{side}", out.side ? "RIGHT" : "LEFT"));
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
