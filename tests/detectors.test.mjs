import test from "node:test";
import assert from "node:assert/strict";
import { angleDeg } from "../src/geometry.js";
import { createSquatDetector, LM } from "../src/detectors.js";

/** Build a full 33-landmark pose where both legs sit at the same knee angle. */
function makePose(kneeDeg, { legVisibility = 0.95, rightVisibility = legVisibility } = {}) {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }));
  const knee = { x: 0.5, y: 0.6 };
  const ankle = { x: 0.5, y: 0.75 };
  const theta = (kneeDeg * Math.PI) / 180;
  const hip = {
    x: knee.x + Math.sin(theta) * 0.15,
    y: knee.y + Math.cos(theta) * 0.15,
  };
  const set = (i, p, vis) => (pose[i] = { x: p.x, y: p.y, z: 0, visibility: vis });
  set(LM.LEFT_HIP, hip, legVisibility);
  set(LM.LEFT_KNEE, knee, legVisibility);
  set(LM.LEFT_ANKLE, ankle, legVisibility);
  set(LM.RIGHT_HIP, hip, rightVisibility);
  set(LM.RIGHT_KNEE, knee, rightVisibility);
  set(LM.RIGHT_ANKLE, ankle, rightVisibility);
  return pose;
}

test("angleDeg: straight line is 180, right angle is 90", () => {
  assert.ok(Math.abs(angleDeg({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }) - 180) < 1e-6);
  assert.ok(Math.abs(angleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }) - 90) < 1e-6);
});

test("makePose helper produces the requested knee angle", () => {
  const pose = makePose(90);
  const a = angleDeg(pose[LM.LEFT_HIP], pose[LM.LEFT_KNEE], pose[LM.LEFT_ANKLE]);
  assert.ok(Math.abs(a - 90) < 0.01, `expected 90, got ${a}`);
});

test("counts one squat per down -> up cycle", () => {
  const det = createSquatDetector();
  const reported = [];
  for (const deg of [175, 170, 160, 140, 120, 95, 90, 90, 90, 100, 130, 150, 165, 172, 176, 180]) {
    reported.push(det.update(makePose(deg)));
  }
  assert.equal(det.count, 1);
  assert.equal(det.state, "up");
  assert.equal(reported.filter((r) => r.counted).length, 1);
});

test("mid-range jitter never counts and never resets the state", () => {
  const det = createSquatDetector();
  let counted = 0;
  for (let i = 0; i < 40; i++) {
    const out = det.update(makePose(i % 2 ? 135 : 128));
    if (out.counted) counted += 1;
  }
  assert.equal(counted, 0);
  assert.equal(det.count, 0);
  assert.equal(det.state, "unknown");
});

test("holding the bottom or the top does not double count", () => {
  const det = createSquatDetector();
  for (const deg of [175, 90, 90, 90, 90, 175, 175, 175]) det.update(makePose(deg));
  assert.equal(det.count, 1);
});

test("low visibility frames are ignored", () => {
  const det = createSquatDetector();
  det.update(makePose(175));
  const hidden = det.update(makePose(90, { legVisibility: 0.2 }));
  assert.equal(hidden.visible, false);
  assert.equal(det.state, "up");
  det.update(makePose(175));
  assert.equal(det.count, 0);
});

test("uses the more visible leg when the other is occluded", () => {
  const pose = makePose(90, { legVisibility: 0.1, rightVisibility: 0.95 });
  const det = createSquatDetector();
  const out = det.update(pose);
  assert.equal(out.visible, true);
  assert.ok(Math.abs(out.angle - 90) < 1);
});

test("short or missing landmark arrays are tolerated", () => {
  const det = createSquatDetector();
  assert.equal(det.update(null).visible, false);
  assert.equal(det.update([]).visible, false);
  assert.equal(det.count, 0);
});
