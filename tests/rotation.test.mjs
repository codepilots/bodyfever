import test from "node:test";
import assert from "node:assert/strict";
import { createTurner, uprightness } from "../src/rotation.js";

const aspect = (turn) => (turn % 180 ? 9 / 16 : 16 / 9);

/** An upright person, then seen with the picture `off` degrees wrong. */
function person(off = 0, visibility = 0.9) {
  const a = aspect(off), r = (off * Math.PI) / 180;
  const at = (x, y) => ({ x: (x * Math.cos(r) - y * Math.sin(r)) / a + 0.5, y: x * Math.sin(r) + y * Math.cos(r) + 0.5, visibility });
  const p = Array.from({ length: 33 }, () => at(0, -0.24));
  const pair = (i, x, y) => { p[i] = at(x, y); p[i + 1] = at(-x, y); };
  pair(11, 0.06, -0.18); pair(23, 0.04, 0); pair(25, 0.04, 0.12); pair(27, 0.04, 0.24);
  return p;
}

/** Run frames for a camera that needs `needed`. `look` gives what the tracker reports. */
function watch(turner, needed, frames, look, from = 0) {
  let played = 0;
  for (let i = 0; i < frames; i++) {
    const turn = turner.next;
    if (turner.saw(look((turn - needed + 360) % 360, i), aspect(turn), from + i * 33)) played++;
  }
  return played;
}
// Sideways people are found less often and less clearly.
const camera = (off, i) => (off === 0 ? person() : i % 3 ? null : person(off, 0.6));

test("every mounting is found, and reported once", () => {
  for (const needed of [0, 90, 180, 270]) {
    const changes = [];
    const turner = createTurner({ onChange: (t) => changes.push(t) });
    watch(turner, needed, 200, camera);
    assert.equal(turner.turn, needed);
    assert.deepEqual(changes, needed ? [needed] : []);
  }
});

test("once settled, play is not interrupted", () => {
  const turner = createTurner({ start: 90 });
  watch(turner, 90, 60, camera);
  assert.equal(watch(turner, 90, 600, camera, 2000), 600);
});

test("an empty room or a player who walks off changes nothing", () => {
  const turner = createTurner({ start: 90 });
  watch(turner, 90, 60, camera);
  watch(turner, 90, 900, () => null, 2000);
  assert.equal(turner.turn, 90);
});

test("only head and shoulders is enough", () => {
  const turner = createTurner();
  watch(turner, 270, 300, (off) => person(off).map((l, i) => (i > 12 ? { ...l, visibility: 0.1 } : l)));
  assert.equal(turner.turn, 270);
});

test("bending over does not count as a sideways camera", () => {
  const bent = person();
  for (const i of [0, 11, 12]) Object.assign(bent[i], { x: bent[i].x + 0.1, y: 0.48 });
  assert.ok(uprightness(bent, aspect(0)).good);
  assert.ok(!uprightness(person(90), aspect(90)).good);
});

test("a fixed setting is never overridden", () => {
  const turner = createTurner({ mode: "180" });
  assert.equal(watch(turner, 0, 300, camera), 300);
  assert.equal(turner.turn, 180);
});
