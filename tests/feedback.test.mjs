import test from "node:test";
import assert from "node:assert/strict";
import { closeup } from "../src/closeup.js";
import { createMoveDetector } from "../src/detectors.js";
import { createGuide, tips } from "../src/guidance.js";
import { MOVES } from "../src/moves.js";
import { createRound } from "../src/round.js";
import { readPose } from "../src/signals.js";

/** Front-on figure. `arms` are elbow angles [left, right]; `up` lifts everything but the feet. */
function figure({ arms = [170, 170], up = 0, shift = 0 } = {}) {
  const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.15, z: 0, visibility: 0.95 }));
  const pair = (i, x, y) => [0, 1].forEach((s) => (p[i + s] = { x: 0.5 + (s ? -x : x), y, z: 0, visibility: 0.95 }));
  pair(7, 0.03, 0.15); pair(11, 0.08, 0.25); pair(13, 0.08, 0.37); pair(15, 0.08, 0.49);
  pair(23, 0.05, 0.5); pair(25, 0.05, 0.68); pair(27, 0.05, 0.86); pair(29, 0.05, 0.89); pair(31, 0.05, 0.89);
  arms.forEach((angle, s) => {
    const a = ((180 - angle) * Math.PI) / 180;
    Object.assign(p[15 + s], { y: 0.37 + 0.12 * Math.cos(a), z: -0.12 * Math.sin(a) });
  });
  return p.map((q, i) => ({ ...q, y: q.y - (i < 27 ? up : 0) + shift }));
}

function play(id, frames, detector = createMoveDetector(MOVES[id])) {
  let out;
  let now = 0;
  for (const [count, options] of frames) for (let i = 0; i < count; i++) out = detector.update(readPose(figure(options)), (now += 33));
  return out;
}

test("a curl counts without folding the arm right up or locking it straight", () => {
  const out = play("biceps-curls", [[5, {}], [5, { arms: [72, 170] }], [5, { arms: [142, 170] }]]);
  assert.equal(out.progress, 1);
  assert.equal(out.side, 1);
});

test("curling the wrong arm says so", () => {
  const out = play("biceps-curls", [[5, {}], [100, { arms: [170, 50] }]]);
  assert.equal(out.progress, 0);
  assert.equal(out.tip, "Other arm");
  assert.ok(out.stuck);
});

test("a stuck player gets a tip, then an easier target, but standing still never counts", () => {
  const small = { arms: [115, 170] };
  const early = play("biceps-curls", [[5, {}], [100, small]]);
  assert.equal(early.step, 0);
  assert.equal(early.tip, "Bend your elbow more");
  assert.ok(early.amount > 0.6 && early.amount < 1);
  assert.equal(play("biceps-curls", [[5, {}], [300, small]]).step, 1);
  assert.equal(play("biceps-curls", [[900, {}]]).progress, 0);
  assert.equal(play("calf-raises", [[900, {}]]).progress, 0);
});

test("small calf raises count, and moving about does not break them", () => {
  const raise = [[10, { up: 0.02 }], [15, {}]];
  assert.equal(play("calf-raises", [[20, {}], ...raise, ...raise]).progress, 2);
  const moved = { shift: 0.1 };
  assert.equal(play("calf-raises", [[20, {}], [40, moved], [10, { ...moved, up: 0.02 }], [15, moved]]).progress, 1);
});

test("the tip is shown and spoken, and the clock waits a few seconds for it", () => {
  const game = { key: "inflate", move: "biceps-curls", target: 2, seconds: 9, speed: 2 };
  const guide = createGuide(game), advance = createRound(game);
  const out = { visible: true, progress: 0, step: 0, side: 0, stuck: true, amount: 0.8, tip: "Bend your elbow more" };
  const s = advance(out, 0);
  guide(out, s, true, 0);
  const help = guide(out, s, true, 3500);
  assert.equal(help.tip, "Nearly! Bend your elbow more");
  assert.equal(help.say, "Bend your elbow more");
  for (let now = 100; now <= 4000; now += 100) assert.equal(advance(out, now).left, 9);
  let end;
  for (let now = 4100; now <= 15000; now += 100) end = advance(out, now);
  assert.ok(end.done, "the wait is limited");
});

test("every move with tips has a close-up, aimed at what is measured", () => {
  for (const id of Object.keys(MOVES)) {
    if (!tips(id).length) continue;
    const steps = MOVES[id].steps?.length ?? 1;
    for (let step = 0; step < steps; step++) {
      const plan = closeup(id, figure(), { side: 0, step }, 0.5, steps - 1);
      assert.ok(plan?.box.size > 0, id);
      assert.ok(plan.goal.flat().every((q) => Number.isFinite(q.x + q.y)), id);
    }
  }
  const out = play("calf-raises", [[20, {}]]);
  const plan = closeup("calf-raises", figure(), out, 0);
  assert.ok(plan.line.goal < plan.line.now, "the goal line is above the shoulders");
  assert.ok(Math.abs(plan.line.now - 0.25) < 0.005, "the line sits on the shoulders");
});

/** Feed plain knee angles to a squat-like move, 30 frames a second. */
function knees(id, parts) {
  const detector = createMoveDetector({ ...MOVES[id], target: Infinity });
  let now = 0, out, at;
  for (const [seconds, angle] of parts) {
    const from = at ?? angle;
    for (let i = 1; i <= seconds * 30; i++) {
      at = from + (angle - from) * Math.min(1, i / 10); // a third of a second to get there
      out = detector.update({ missing: new Set(), knee: () => at, gap: () => 1 }, (now += 33));
    }
  }
  return out.progress;
}

test("squats count however straight the camera thinks standing legs are", () => {
  // A real player read about 160 degrees standing, and no mini squat counted.
  for (const stand of [152, 160, 172]) {
    for (const id of ["mini-squats", "knee-bends", "squat", "wide-squat"]) {
      assert.equal(knees(id, [[1.5, stand], [1, 80], [1, stand], [1, 80], [1, stand]]), 2, `${id} at ${stand}`);
    }
  }
});

test("standing, swaying or staying down is not a squat", () => {
  for (const id of ["mini-squats", "knee-bends", "squat"]) {
    assert.equal(knees(id, [[3, 160], [1, 155], [1, 161], [1, 154], [1, 160]]), 0, id);
    assert.equal(knees(id, [[2, 165], [6, 95]]), 0, id);
  }
});
