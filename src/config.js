// Pinned third-party asset URLs. Bump VISION_VERSION in one place only.
export const VISION_VERSION = "1.5.0";

export const VISION_BUNDLE_URL =
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/vision_bundle.mjs`;
export const VISION_WASM_URL =
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/wasm`;

export const POSE_MODEL_URLS = {
  lite: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task",
  full: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
};

export const DEFAULT_POSE_MODEL = "lite";

// Avatar renderer (three.js, MIT). index.html maps the bare "three" import.
export const THREE_URL = "three";
export const GLTF_LOADER_URL = "three/addons/loaders/GLTFLoader.js";

// On-device body guess (face-api, MIT).
export const FACE_API_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.esm.js";
export const FACE_MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";
