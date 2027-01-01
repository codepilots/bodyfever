// Body measurements from one frame of MediaPipe Pose Landmarker output.
// Pure functions, no DOM.
//
// `screen` is the normalised image landmarks with x multiplied by the frame's
// aspect ratio (so x and y share a unit). `world` is the 3D world landmarks
// (metres, hip-centred), used for joint angles so depth is taken into account.
// Screen y grows downwards. Distances are in torso lengths.

import { angleDeg } from "./geometry.js";

const IDX = {
  nose: 0, ear: [7, 8], shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16],
  hip: [23, 24], knee: [25, 26], ankle: [27, 28], heel: [29, 30], toe: [31, 32],
};

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const deg = (rad) => (rad * 180) / Math.PI;

function angle3(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)];
  const v = [c.x - b.x, c.y - b.y, (c.z ?? 0) - (b.z ?? 0)];
  const cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  return deg(Math.atan2(cross, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
}

/**
 * Wrap one frame. Every accessor throws HIDDEN if a landmark it needs is not
 * visible, so a game can never act on guessed joints.
 */
export const HIDDEN = Symbol("hidden");

export function readPose(screen, world = screen, minVisibility = 0.5) {
  const get = (list, name, side) => {
    const index = side === undefined ? IDX[name] : IDX[name][side];
    const point = list[index];
    if (!point || (screen[index]?.visibility ?? 0) < minVisibility) throw HIDDEN;
    return point;
  };
  const p = (name, side) => get(screen, name, side);
  const w = (name, side) => get(world, name, side);
  const midOf = (name) => mid(p(name, 0), p(name, 1));
  const torso = () => Math.max(dist(midOf("shoulder"), midOf("hip")), 1e-3);

  const pose = {
    p,
    torso,
    mid: midOf,
    // Joint angles in degrees (180 = straight).
    knee: (s) => angle3(w("hip", s), w("knee", s), w("ankle", s)),
    elbow: (s) => angle3(w("shoulder", s), w("elbow", s), w("wrist", s)),
    hipBend: (s) => angle3(w("shoulder", s), w("hip", s), w("knee", s)),
    // Upper arm away from the body: 0 = hanging, 180 = overhead.
    armRaise: (s) => angleDeg(p("hip", s), p("shoulder", s), p("elbow", s)),
    // Leg away from vertical, as seen by the camera.
    legSpread: (s) => {
      const hip = p("hip", s);
      const ankle = p("ankle", s);
      return deg(Math.atan2(Math.abs(ankle.x - hip.x), ankle.y - hip.y));
    },
    // Torso lean from vertical; the sign gives the direction.
    lean: () => {
      const s = midOf("shoulder");
      const h = midOf("hip");
      return deg(Math.atan2(s.x - h.x, h.y - s.y));
    },
    // Shoulder rotation about the vertical axis, from depth.
    twist: () => {
      const a = w("shoulder", 0);
      const b = w("shoulder", 1);
      return deg(Math.atan2((a.z ?? 0) - (b.z ?? 0), Math.abs(a.x - b.x)));
    },
    // Nose offset from between the ears, in ear widths: head turned left/right.
    headTurn: () => {
      const ears = midOf("ear");
      const width = Math.max(dist(p("ear", 0), p("ear", 1)), 0.05 * torso());
      return (p("nose").x - ears.x) / width;
    },
    // Tilt of the line through the ears.
    headTilt: () => {
      const a = p("ear", 0);
      const b = p("ear", 1);
      return deg(Math.atan2(a.y - b.y, Math.abs(a.x - b.x)));
    },
    // How far apart two matching joints are, in torso lengths.
    gap: (name) => dist(p(name, 0), p(name, 1)) / torso(),
    // Height of a above b, in torso lengths (positive = a is higher).
    above: (a, b) => (b.y - a.y) / torso(),
  };
  return pose;
}
