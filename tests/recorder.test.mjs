import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { createMoveDetector } from "../src/detectors.js";
import { MOVES } from "../src/moves.js";
import { createOutbox, createRecorder } from "../src/recorder.js";
import { readPose } from "../src/signals.js";
import { saveRecording } from "../scripts/recordings.mjs";
import { replay } from "../scripts/replay.mjs";

const aspect = 16 / 9;
function figure(up) {
  const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.15 - up, z: 0, visibility: 0.95 }));
  const pair = (i, x, y) => [0, 1].forEach((s) => (p[i + s] = { x: 0.5 + (s ? -x : x), y, z: 0, visibility: 0.95 }));
  pair(11, 0.05, 0.25 - up); pair(23, 0.03, 0.5 - up); pair(25, 0.03, 0.68); pair(27, 0.03, 0.86);
  return p;
}

/** Record calf raises the way the game does. */
function session(save, heights, key = {}) {
  const recorder = createRecorder(save), detector = createMoveDetector(MOVES["calf-raises"]);
  let out;
  heights.forEach((up, i) => {
    const landmarks = up === null ? null : figure(up);
    const points = landmarks?.map((l) => ({ ...l, x: l.x * aspect }));
    const now = 5000 + i * 33;
    out = detector.update(points ? readPose(points, landmarks) : null, now);
    recorder.add(key, { where: "practice", move: "calf-raises", target: 5, aspect, camera: "1280x720" }, { landmarks, world: landmarks, out, now });
  });
  return { recorder, out };
}
const raise = [...Array(10).fill(0.02), ...Array(15).fill(0)];

test("a recording replays to the same result", () => {
  const saved = [];
  const { recorder, out } = session((r) => saved.push(JSON.parse(JSON.stringify(r))), [...Array(20).fill(0), ...raise, null, ...raise]);
  assert.ok(out.progress >= 1);
  recorder.finish("stopped");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].result, "stopped");
  const frames = replay(saved[0]);
  assert.equal(frames.length, 71);
  assert.equal(frames.at(-1).out.progress, out.progress);
  for (const f of frames) assert.equal(f.out.step, f.then.step);
});

test("finished games are saved once, and an empty room is not saved", () => {
  const saved = [];
  session((r) => saved.push(r), [...Array(20).fill(0), ...Array(6).fill(raise).flat(), ...Array(50).fill(0)]);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].result, "done");
  session((r) => saved.push(r), Array(30).fill(null)).recorder.finish();
  assert.equal(saved.length, 1);
});

test("without a test server, recordings are kept for download", async () => {
  let state;
  const outbox = createOutbox((s) => (state = s), async () => ({ ok: false }));
  await outbox.save({ version: 1 });
  assert.deepEqual(state, { saved: 0, kept: 1 });
});

test("the test server stores only valid recordings", async (t) => {
  const path = await mkdtemp(join(tmpdir(), "bf-rec-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  const post = async (body, type = "application/json") => {
    let status;
    const req = Object.assign(Readable.from([Buffer.from(body)]), { method: "POST", headers: { "content-type": type } });
    await saveRecording(req, { writeHead: (s) => (status = s), end() {} }, pathToFileURL(path + "/"));
    return status;
  };
  const good = { version: 1, move: "squat", frames: [] };
  assert.equal(await post(JSON.stringify(good)), 204);
  assert.equal(await post(JSON.stringify(good), "text/plain"), 415);
  assert.equal(await post("{"), 400);
  assert.equal(await post(JSON.stringify({ ...good, move: "../../evil" })), 400);
  const [name, ...rest] = await readdir(path);
  assert.equal(rest.length, 0);
  assert.deepEqual(JSON.parse(await readFile(join(path, name))), good);
});
