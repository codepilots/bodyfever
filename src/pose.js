// Loads the MediaPipe Pose Landmarker runtime (pinned tasks-vision) and model.

import {
  VISION_BUNDLE_URL,
  VISION_WASM_URL,
  POSE_MODEL_URLS,
  DEFAULT_POSE_MODEL,
} from "./config.js";

/**
 * @returns {Promise<{module: object, landmarker: object, delegate: "GPU"|"CPU"}>}
 *   `module` is the dynamically imported tasks-vision bundle (PoseLandmarker, DrawingUtils, ...).
 */
export async function createPoseLandmarker({
  model = DEFAULT_POSE_MODEL,
  onLog = () => {},
} = {}) {
  onLog(`loading tasks-vision ${VISION_BUNDLE_URL}`);
  const module = await import(/* webpackIgnore: true */ VISION_BUNDLE_URL);
  const fileset = await module.FilesetResolver.forVisionTasks(VISION_WASM_URL);
  const modelAssetPath = POSE_MODEL_URLS[model] ?? POSE_MODEL_URLS[DEFAULT_POSE_MODEL];

  const build = (delegate) =>
    module.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    });

  try {
    const landmarker = await build("GPU");
    onLog("pose model ready (GPU delegate)");
    return { module, landmarker, delegate: "GPU" };
  } catch (err) {
    onLog(`GPU delegate failed (${err?.message || err}); falling back to CPU`);
    const landmarker = await build("CPU");
    onLog("pose model ready (CPU delegate)");
    return { module, landmarker, delegate: "CPU" };
  }
}
