// Exercise detectors. Pure functions over MediaPipe Pose Landmarker output
// (33 normalized landmarks with x, y, z, visibility). No DOM dependencies.

import { angleDeg } from "./geometry.js";

export const LM = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
};

function minVis(landmarks, indices) {
  let v = 1;
  for (const i of indices) {
    const l = landmarks[i];
    if (!l) return 0;
    v = Math.min(v, l.visibility ?? 0);
  }
  return v;
}

/**
 * Squat rep counter.
 *
 * Measures the hip-knee-ankle angle on whichever leg is more visible:
 *   standing ("up")   : angle >= standAngle
 *   bottom   ("down") : angle <= bottomAngle
 * A rep is counted when the player returns to standing after having reached
 * the bottom (down -> up transition), so mid-range jitter never scores.
 */
export function createSquatDetector({
  standAngle = 160,
  bottomAngle = 100,
  minVisibility = 0.5,
  smoothing = 0.5,
} = {}) {
  let state = "unknown"; // "unknown" | "up" | "down"
  let count = 0;
  let lastAngle = null;
  let smoothed = null;

  function reset() {
    state = "unknown";
    count = 0;
    lastAngle = null;
    smoothed = null;
  }

  function update(landmarks) {
    if (!Array.isArray(landmarks) || landmarks.length < 33) {
      return { counted: false, angle: lastAngle, state, visible: false };
    }
    const leftVis = minVis(landmarks, [LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE]);
    const rightVis = minVis(landmarks, [LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE]);
    const useLeft = leftVis >= rightVis;
    const vis = useLeft ? leftVis : rightVis;
    if (vis < minVisibility) {
      return { counted: false, angle: lastAngle, state, visible: false };
    }
    const [hip, knee, ankle] = useLeft
      ? [LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE]
      : [LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE];
    const raw = angleDeg(landmarks[hip], landmarks[knee], landmarks[ankle]);
    smoothed = smoothed === null ? raw : smoothed + smoothing * (raw - smoothed);
    lastAngle = smoothed;

    let counted = false;
    if (lastAngle >= standAngle) {
      if (state === "down") {
        count += 1;
        counted = true;
      }
      state = "up";
    } else if (lastAngle <= bottomAngle) {
      state = "down";
    }
    return { counted, angle: lastAngle, state, visible: true };
  }

  return {
    update,
    reset,
    get state() {
      return state;
    },
    get count() {
      return count;
    },
    get angle() {
      return lastAngle;
    },
  };
}
