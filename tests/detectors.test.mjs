import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { angleDeg } from "../src/geometry.js";
import { createMoveDetector } from "../src/detectors.js";
import { readPose } from "../src/signals.js";
import { MOVES, isVideo } from "../src/moves.js";

const data = JSON.parse(readFileSync(new URL("../data/nhs-exercises.json", import.meta.url)));

/** A front-on standing figure. Index pairs are [left, right]. */
function standing() {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.15, z: 0, visibility: 0.95 }));
  const pair = (i, x, y) => {
    pose[i] = { x: 0.5 + x, y, z: 0, visibility: 0.95 };
    pose[i + 1] = { x: 0.5 - x, y, z: 0, visibility: 0.95 };
  };
  pair(7, 0.03, 0.15);
  pair(11, 0.08, 0.25);
  pair(13, 0.1, 0.37);
  pair(15, 0.11, 0.49);
  pair(23, 0.05, 0.5);
  pair(25, 0.05, 0.68);
  pair(27, 0.05, 0.86);
  pair(29, 0.05, 0.89);
  pair(31, 0.05, 0.89);
  return pose;
}

/** Both legs bent to a knee angle, by swinging the shins in depth. */
function knees(degrees) {
  const pose = standing();
  const bend = ((180 - degrees) * Math.PI) / 180;
  for (const i of [27, 28]) {
    pose[i].y = 0.68 + 0.18 * Math.cos(bend);
    pose[i].z = 0.18 * Math.sin(bend);
  }
  return pose;
}

function run(move, frames) {
  const detector = createMoveDetector(move);
  let out;
  frames.forEach((frame, i) => (out = detector.update(frame && readPose(frame), i * 100)));
  return out;
}

const twice = (frame) => [frame, frame];

test("angleDeg: straight line is 180, right angle is 90", () => {
  assert.ok(Math.abs(angleDeg({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }) - 180) < 1e-6);
  assert.ok(Math.abs(angleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }) - 90) < 1e-6);
});

test("every movement in the data file has a game", () => {
  for (const page of data.pages) {
    for (const { id } of page.exercises) {
      if (!isVideo(page.id, id)) assert.ok(MOVES[id], `no game for ${page.id}/${id}`);
    }
  }
});

test("every step of every move has a direction", () => {
  for (const [id, move] of Object.entries(MOVES)) {
    assert.equal(move.say?.length, move.steps?.length ?? 1, id);
  }
});

test("the direction follows the steps of a rep", () => {
  const detector = createMoveDetector(MOVES.squat);
  const step = (frame) => detector.update(readPose(frame), 0).step;
  twice(knees(175)).forEach(step);
  assert.equal(step(knees(175)), 0); // still asking to squat down
  assert.deepEqual(twice(knees(90)).map(step), [0, 1]); // now asking to stand up
  assert.deepEqual(twice(knees(175)).map(step), [1, 0]);
});

test("sit, stand, then tiptoes are three separate steps", () => {
  const detector = createMoveDetector(MOVES["sit-to-stand-with-calf-raise"]);
  const feed = (frame) => twice(frame).map((f) => detector.update(readPose(f), 0)).at(-1);
  const tiptoe = standing().map((l) => ({ ...l, y: l.y - 0.03 }));
  for (let i = 0; i < 3; i++) feed(standing()); // takes the starting height
  assert.equal(feed(knees(90)).step, 1); // sat: now stand up
  assert.equal(feed(standing()).step, 2); // stood: now tiptoes
  assert.equal(feed(tiptoe).progress, 1);
});

test("a hold asks for its first position until the player is in it", () => {
  const detector = createMoveDetector(MOVES["inner-thigh-stretch"]);
  assert.equal(detector.update(readPose(standing()), 0).needsFirst, true);
  const wide = standing();
  wide[27].x = 0.7;
  wide[28].x = 0.3;
  assert.equal(detector.update(readPose(wide), 100).needsFirst, false);
});

test("counts one squat per down -> up cycle", () => {
  const frames = [175, 120, 90, 90, 90, 130, 175, 175, 175].map(knees);
  assert.equal(run(MOVES.squat, frames).progress, 1);
});

test("a single-frame blip never scores", () => {
  assert.equal(run(MOVES.squat, [...twice(knees(175)), knees(90), ...twice(knees(175))]).progress, 0);
});

test("mid-range jitter never counts", () => {
  const frames = Array.from({ length: 40 }, (_, i) => knees(i % 2 ? 135 : 128));
  assert.equal(run(MOVES.squat, frames).progress, 0);
});

test("hidden joints are ignored", () => {
  const hidden = knees(90);
  for (const i of [25, 26]) hidden[i].visibility = 0.2;
  const out = run(MOVES.squat, [...twice(hidden), ...twice(knees(175))]);
  assert.equal(out.progress, 0);
});

test("a hold adds time only while the pose is held", () => {
  const flamingo = standing();
  flamingo[27].y = 0.7;
  const frames = [...Array(21).fill(flamingo), ...Array(20).fill(standing())];
  const out = run(MOVES["one-leg-stand"], frames);
  assert.ok(out.progress > 1.5 && out.progress < 2.1, `held ${out.progress}`);
});

test("a baseline move measures from where the player started", () => {
  const tiptoe = standing().map((l) => ({ ...l, y: l.y - 0.03 }));
  const frames = [...Array(6).fill(standing()), ...twice(tiptoe), ...twice(standing())];
  assert.equal(run(MOVES["calf-raises"], frames).progress, 1);
});

test("standing still scores nothing except on the stand-still game", () => {
  for (const [id, move] of Object.entries(MOVES)) {
    const out = run(move, Array(60).fill(standing()));
    if (id === "posture") assert.ok(out.done);
    else assert.equal(out.progress, 0, id);
  }
});

test("every move copes with nobody, or nothing visible", () => {
  const nothing = standing().map((l) => ({ ...l, visibility: 0 }));
  for (const [id, move] of Object.entries(MOVES)) {
    assert.equal(run(move, [null, nothing, nothing]).progress, 0, id);
  }
});
