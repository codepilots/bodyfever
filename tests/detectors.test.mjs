import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { angleDeg } from "../src/geometry.js";
import { createMoveDetector } from "../src/detectors.js";
import { avatarTargets } from "../src/avatar-pose.js";
import { framingHint } from "../src/framing.js";
import { readPose } from "../src/signals.js";
import { HEAD_AND_SHOULDERS, MOVES, SEATED, isVideo } from "../src/moves.js";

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

test("sit, stand, tiptoes, then heels down are four separate steps", () => {
  const detector = createMoveDetector(MOVES["sit-to-stand-with-calf-raise"]);
  const feed = (frame) => twice(frame).map((f) => detector.update(readPose(f), 0)).at(-1);
  const tiptoe = standing().map((l) => ({ ...l, y: l.y - 0.03 }));
  for (let i = 0; i < 3; i++) feed(standing()); // takes the starting height
  assert.equal(feed(knees(90)).step, 1); // sat: now stand up
  assert.equal(feed(standing()).step, 2); // stood: now tiptoes
  const raised=feed(tiptoe);
  assert.equal(raised.step,3);
  assert.equal(raised.progress,0);
  assert.equal(feed(standing()).progress,1);
});

test("a hold asks for its first position until the player is in it", () => {
  const detector = createMoveDetector(MOVES["inner-thigh-stretch"]);
  assert.equal(detector.update(readPose(standing()), 0).needsFirst, true);
  const wide = standing();
  wide[27].x = 0.7;
  wide[28].x = 0.3;
  assert.equal(detector.update(readPose(wide), 100).needsFirst, false);
});

test("the avatar mirrors the player and relaxes hidden limbs", () => {
  const pose = standing();
  pose[13] = { x: 0.75, y: 0.25, z: 0, visibility: 0.95 }; // left arm straight out
  pose[28].visibility = 0.1;
  const world = pose.map((l) => ({ ...l, x: l.x - 0.5, y: l.y - 0.5 }));
  const mirrored = avatarTargets(pose, world, true);
  assert.ok(mirrored.bones.upperarm_r[0] < -0.1, "shows on the screen's left");
  assert.equal(mirrored.bones.calf_l, null);
  assert.ok(avatarTargets(pose, world, false).bones.upperarm_l[0] > 0.1);
});

test("names the hidden joints and how to get them in frame", () => {
  const cut = standing();
  for (const i of [27, 28]) Object.assign(cut[i], { y: 1.1, visibility: 0.1 });
  const out = run(MOVES.squat, [cut]);
  assert.equal(out.visible, false);
  assert.equal(framingHint(out.missing, cut), "CAN'T SEE YOUR FEET — STEP BACK OR TILT THE CAMERA DOWN");
  assert.match(framingHint([15], Object.assign(standing(), { 15: { x: 1.05, y: 0.5 } })), /HANDS — MOVE TO YOUR RIGHT/);
  assert.equal(framingHint([], cut), "");
});

test("head-and-shoulders moves play with nothing else in view", () => {
  const close = standing();
  close.forEach((l, i) => {
    if (![0, 7, 8, 11, 12].includes(i)) l.visibility = 0.1;
  });
  for (const id of HEAD_AND_SHOULDERS) {
    const out = run(MOVES[id], Array(8).fill(close));
    assert.equal(out.visible, true, `${id} needs ${out.missing}`);
  }
});

test("seated versions sit alongside the standing ones", () => {
  for (const [id, move] of Object.entries(MOVES)) {
    if (move.standing) assert.ok(MOVES[move.standing] && MOVES[move.standing] !== move, id);
  }
  assert.ok(MOVES["biceps-curls"] && MOVES["seated-biceps-curls"]);
});

test("seated moves never need hips or legs", () => {
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const upper = [0, 7, 8, 11, 12, 13, 14, 15, 16];
  // Random poses, so that every branch of every condition gets evaluated.
  const poses = Array.from({ length: 2000 }, () =>
    standing().map((l, i) => ({ x: random(), y: random(), z: random() - 0.5, visibility: upper.includes(i) ? 1 : 0 })),
  );
  for (const id of SEATED) {
    const move = MOVES[id];
    const tests = [...(move.steps ?? [move.hold]), ...Object.values(move.base ?? {}), move.first?.test].filter(Boolean);
    for (const frame of poses) {
      const pose = readPose(frame);
      for (const check of tests) for (const side of [0, 1]) check(pose, { neck: 0 }, side);
      assert.deepEqual([...pose.missing], [], id);
    }
  }
});

test("the avatar is told what is in the picture and when the player sits", () => {
  const world = (pose) => pose.map((l) => ({ ...l, x: l.x - 0.5, y: l.y - 0.5 }));
  const close = standing();
  close.forEach((l, i) => i > 16 && Object.assign(l, { visibility: 0.1 }));
  const upper = avatarTargets(close, world(close));
  assert.ok(upper.inView.includes("Head") && !upper.inView.some((n) => n.startsWith("thigh")));
  assert.equal(upper.seated, false);

  const sat = standing();
  for (const i of [25, 26]) sat[i].y = 0.55;
  assert.equal(avatarTargets(sat, world(sat)).seated, true);
  assert.equal(avatarTargets(standing(), world(standing())).seated, false);
});

test("shoulder rolls count modest shrugs, even if the start was tense", () => {
  let seed = 7;
  const noise = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 0.002;
  // `lift` is in shoulder widths (0.16 in this figure); frames are 33 ms apart.
  const shrug = (lift) => {
    const pose = standing();
    for (const i of [7, 8, 11, 12]) pose[i].y += noise();
    for (const i of [11, 12]) pose[i].y -= lift * 0.16;
    return pose;
  };
  const play = (lifts) => {
    const detector = createMoveDetector({ ...MOVES["shoulder-rolls"], target: 99 });
    let out;
    lifts.forEach((lift, i) => (out = detector.update(readPose(shrug(lift)), i * 33)));
    return out.progress;
  };
  const hold = (lift, seconds) => Array(Math.round(seconds * 30)).fill(lift);
  const three = [0, 1, 2].flatMap(() => [...hold(0.08, 0.7), ...hold(0, 0.7)]);
  assert.equal(play([...hold(0, 1), ...three]), 3);
  assert.equal(play([...hold(0.08, 0.4), ...hold(0, 1), ...three]), 3, "started tense");
  assert.equal(play(hold(0, 30)), 0, "sitting still");
  assert.equal(play([...hold(0, 1), ...hold(0.02, 1), ...hold(0, 1)]), 0, "a breath");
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
  const frames = [...Array(6).fill(standing()), ...twice(tiptoe), ...Array(3).fill(standing())];
  assert.equal(run(MOVES["calf-raises"], frames).progress, 1);
});

test("head, shoulders, knees and toes counts one whole verse, in order", () => {
  const hands = (y, elbowX = 0.14) => {
    const pose = standing();
    for (const [i, side] of [[15, 1], [16, -1]]) Object.assign(pose[i], { x: 0.5 + side * 0.07, y });
    for (const [i, side] of [[13, 1], [14, -1]]) Object.assign(pose[i], { x: 0.5 + side * elbowX, y: (y + 0.25) / 2 + 0.07 });
    return pose;
  };
  const [head, shoulders, knees, toes] = [0.15, 0.25, 0.68, 0.8].map((y) => hands(y));
  const verse = (...poses) => run(MOVES["head-shoulders-knees-toes"], poses.flatMap(twice)).progress;
  assert.equal(verse(head, shoulders, knees, toes), 1);
  assert.equal(verse(head, knees, shoulders, toes), 0, "out of order");
  assert.equal(verse(standing(), standing(), standing(), standing()), 0);
  assert.equal(verse(hands(0.01), shoulders, knees, toes), 0, "reaching over the head is insufficient");
  const hidden=toes.map(p=>({...p})); hidden[31].visibility=0;
  assert.equal(verse(head, shoulders, knees, hidden), 0, "a hidden foot cannot complete the verse");
  const wide=knees.map(p=>({...p})); wide[15].x=.95; wide[16].x=.05;
  assert.equal(verse(head, shoulders, wide, toes), 0, "hands at knee height but away from the knees");
});

test("a punch is a bent arm thrown straight at shoulder height, then the other arm", () => {
  const arms = (left, right) => {
    const pose = standing();
    for (const [i, straight, side] of [[0, left, 1], [1, right, -1]]) {
      const x = 0.5 + side * 0.08;
      // Straight: towards the camera. Bent: elbow down, fist back by the chin.
      Object.assign(pose[13 + i], { x, y: straight ? 0.255 : 0.36, z: straight ? -0.12 : -0.02 });
      Object.assign(pose[15 + i], { x, y: 0.26, z: straight ? -0.24 : -0.03 });
    }
    return pose;
  };
  const play = (...poses) => run(MOVES.punch, poses.flatMap(twice)).progress;
  assert.equal(play(arms(false, false), arms(true, false)), 1);
  assert.equal(play(arms(false, false), arms(true, false), arms(false, false), arms(false, true)), 2);
  assert.equal(play(standing(), standing()), 0, "arms hanging");
  assert.equal(play(arms(false,false),arms(true,false),arms(false,false),arms(true,false)),1,"same arm twice");
  const from=arms(false,false), to=arms(true,false);
  const slow=Array.from({length:26},(_,i)=>from.map((point,j)=>{
    const end=to[j], amount=i/25;
    return {...point,x:point.x+(end.x-point.x)*amount,y:point.y+(end.y-point.y)*amount,z:point.z+(end.z-point.z)*amount};
  }));
  assert.equal(run(MOVES.punch,[...twice(from),...slow,...twice(to)]).progress,0,"a slow reach is not a punch");
  const sideways=arms(true,false); Object.assign(sideways[13],{x:.70,z:0}); Object.assign(sideways[15],{x:.82,z:0});
  assert.equal(play(from,sideways),0,"a side stretch is not a forward punch");
  assert.equal(run(MOVES.punch,[...twice(from),null,...twice(to)]).progress,0,"an unseen stroke cannot score");
});

test("standing still scores nothing except on the stand-still game", () => {
  for (const [id, move] of Object.entries(MOVES)) {
    const out = run(move, Array(60).fill(standing()));
    if (id === "posture" || id === "seated-posture") assert.ok(out.done);
    else assert.equal(out.progress, 0, id);
  }
});

test("every move copes with nobody, or nothing visible", () => {
  const nothing = standing().map((l) => ({ ...l, visibility: 0 }));
  for (const [id, move] of Object.entries(MOVES)) {
    assert.equal(run(move, [null, nothing, nothing]).progress, 0, id);
  }
});

test("leg extension counts only after the named leg bends back",()=>{
  const detector=createMoveDetector(MOVES["leg-extension"]);
  let now=0;
  const feed=(left,right)=>{
    const pose={missing:new Set(),knee:side=>side?right:left};
    detector.update(pose,now+=100);
    return detector.update(pose,now+=100);
  };
  assert.equal(feed(90,90).step,0);
  assert.equal(feed(90,175).step,0);
  assert.equal(feed(175,90).step,1);
  assert.equal(feed(175,90).progress,0);
  const finished=feed(90,90);
  assert.equal(finished.progress,1);
  assert.equal(finished.side,1);
});

test("heel-to-toe and neck rotation include the return positions",()=>{
  for(const [id,values,poseFor] of [
    ["heel-to-toe-walk",[.15,0,-.15,0],v=>({p:(name,side)=>({y:side?v:0}),above:(a,b)=>b.y-a.y})],
    ["neck-rotation",[.45,0,-.45,0],v=>({headTurn:()=>v})]
  ]){
    const detector=createMoveDetector(MOVES[id]);
    let now=0;
    for(let i=0;i<values.length;i++){
      const pose={missing:new Set(),...poseFor(values[i])};
      detector.update(pose,now+=100);
      const out=detector.update(pose,now+=100);
      assert.equal(out.step,(i+1)%values.length,id);
      assert.equal(out.progress,i===values.length-1?1:0,id);
    }
  }
});
