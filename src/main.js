// Bodyfever prototype: webcam -> MediaPipe Pose Landmarker -> skeleton overlay
// -> squat detector -> HUD.

import { createPoseLandmarker } from "./pose.js";
import { createSquatDetector } from "./detectors.js";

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
  angle: $("angle"),
  person: $("person"),
  state: $("state"),
};

const detector = createSquatDetector();
let landmarker = null;
let poseModule = null;
let drawing = null;
let stream = null;
let rafId = 0;
let lastVideoTime = -1;
let starting = false;

els.start.addEventListener("click", start);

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
    stream = await getCameraStream();
    els.video.srcObject = stream;
    await els.video.play();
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

async function getCameraStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    const err = new Error("Camera API unavailable in this context");
    err.name = "UnsupportedError";
    throw err;
  }
  return navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
      facingMode: "user",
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
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const landmarks = result?.landmarks?.[0] ?? null;
  if (landmarks) {
    drawSkeleton(landmarks);
    const out = detector.update(landmarks);
    els.reps.textContent = String(detector.count);
    if (out.angle != null) els.angle.textContent = `${Math.round(out.angle)}°`;
    els.person.textContent = "PLAYER LOCKED";
    els.person.dataset.on = "1";
    els.state.textContent =
      out.state === "down" ? "DOWN — NOW STAND UP!" : out.state === "up" ? "STANDING" : "WAITING";
  } else if (result) {
    els.person.textContent = "NO PLAYER — STEP BACK";
    els.person.dataset.on = "0";
    els.state.textContent = "WAITING";
  }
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
