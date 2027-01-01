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
 * Wrap one frame. Accessors note any landmark that isn't visible in `missing`,
 * so a game can ignore that reading (never act on guessed joints) and say why.
 */
export function readPose(screen, world = screen, minVisibility = 0.5) {
  const missing = new Set();
  const visible = (index) => (screen[index]?.visibility ?? 0) >= pose.limit;
  const get = (list, name, side) => {
    const index = side === undefined ? IDX[name] : IDX[name][side];
    const point = list[index];
    if (!point || !visible(index)) missing.add(index);
    return point ?? { x: 0, y: 0, z: 0 };
  };
  const p = (name, side) => get(screen, name, side);
  const w = (name, side) => get(world, name, side);
  const midOf = (name) => mid(p(name, 0), p(name, 1));
  const torso = () => Math.max(dist(midOf("shoulder"), midOf("hip")), 1e-3);
  const worldDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
  const worldWidth = () => Math.max(worldDistance(w("shoulder", 0), w("shoulder", 1)), 1e-3);

  const reach = () => Math.max(1.4 * dist(p("shoulder", 0), p("shoulder", 1)), 1e-3);

  const pose = {
    missing,
    limit: minVisibility, // a move may accept less certain joints
    // Whether both joints of a pair can be seen, without noting them as missing.
    sees: (name) => IDX[name].every(visible),
    p,
    torso,
    mid: midOf,
    // Joint angles in degrees (180 = straight).
    knee: (s) => angle3(w("hip", s), w("knee", s), w("ankle", s)),
    elbow: (s) => angle3(w("shoulder", s), w("elbow", s), w("wrist", s)),
    // Arm extension relative to the shoulders, using depth for a punch towards camera.
    wristReach: (s) => worldDistance(w("wrist", s), w("shoulder", s)) / worldWidth(),
    wristForward: (s) => ((w("shoulder", s).z ?? 0) - (w("wrist", s).z ?? 0)) / worldWidth(),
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
      const width = Math.max(dist(p("ear", 0), p("ear", 1)), 0.01);
      return (p("nose").x - ears.x) / width;
    },
    // Tilt of the line through the ears.
    headTilt: () => {
      const a = p("ear", 0);
      const b = p("ear", 1);
      return deg(Math.atan2(a.y - b.y, Math.abs(a.x - b.x)));
    },
    // The next three don't need hips, so they work seated or close to the camera.
    // Their unit is an estimate of torso length from shoulder width.
    rise: (a, b) => (b.y - a.y) / reach(),
    span: (name) => dist(p(name, 0), p(name, 1)) / reach(),
    // Upper arm away from straight down, and shoulder line away from level
    // (positive = leaning towards the player's left).
    armAngle: (s) => {
      const shoulder = p("shoulder", s);
      return angleDeg({ x: shoulder.x, y: shoulder.y + 1 }, shoulder, p("elbow", s));
    },
    shoulderTilt: () => {
      const a = p("shoulder", 0);
      const b = p("shoulder", 1);
      return deg(Math.atan2(a.y - b.y, Math.abs(a.x - b.x)));
    },
    // How far the nose is off the middle of the shoulders, in shoulder widths.
    headOffset: () => (p("nose").x - midOf("shoulder").x) / (reach() / 1.4),
    // How far apart two matching joints are, in torso lengths.
    gap: (name) => dist(p(name, 0), p(name, 1)) / torso(),
    // Gap from shoulders up to ears, in shoulder widths (works without hips).
    neck: () => (midOf("shoulder").y - midOf("ear").y) / Math.max(dist(p("shoulder", 0), p("shoulder", 1)), 1e-3),
    // Height of a above b, in torso lengths (positive = a is higher).
    above: (a, b) => (b.y - a.y) / torso(),
    distance: (a, b) => dist(a, b) / reach(),
  };
  return pose;
}
