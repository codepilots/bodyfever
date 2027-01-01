// Records what the tracker saw and what the game made of it, for testing.
// Joint positions only: camera pictures are never recorded.

const MAX_FRAMES = 3600; // about two minutes, then a new part begins
const short = (n) => Math.round((n ?? 0) * 1e4) / 1e4;
const pack = (points, keys) => points?.flatMap((q) => keys.map((k) => short(q[k]))) ?? null;
const unpack = (flat, keys) => flat && Array.from({ length: flat.length / keys.length }, (_, i) =>
  Object.fromEntries(keys.map((k, n) => [k, flat[i * keys.length + n]])));
const SCREEN = ["x", "y", "z", "visibility"];
const WORLD = ["x", "y", "z"];

/** The landmarks of a recorded frame, in the shape MediaPipe gives them. */
export const landmarksOf = (frame) => ({ screen: unpack(frame.p, SCREEN), world: unpack(frame.w, WORLD) });

/** @param save called with each finished recording */
export function createRecorder(save) {
  let current = null, source = null, start = 0, closed = null;

  function finish(result) {
    const done = current;
    current = source = null;
    // Nothing to learn from an empty room.
    if (done?.frames.some((f) => f.p)) save({ ...done, result });
  }

  /**
   * @param key identifies one attempt: a new key starts a new recording
   * @param info what is being played, stored once
   */
  function add(key, info, { landmarks, world, out, now }) {
    if (key !== source) finish();
    if (!out || (out.done && (key === closed || !current))) return;
    if (!current) {
      current = { version: 1, when: new Date().toISOString(), ...info, frames: [] };
      source = key;
      closed = null;
      start = now;
    }
    const { step, side, progress, visible, counted, calibrating, stuck, amount, tip, missing } = out;
    current.frames.push({
      t: Math.round(now - start), p: pack(landmarks, SCREEN), w: pack(world, WORLD),
      out: { step, side, progress: short(progress), visible, counted, calibrating, stuck, amount: amount === undefined ? undefined : short(amount), tip, missing },
    });
    if (out.done) { closed = key; finish("done"); }
    else if (current.frames.length >= MAX_FRAMES) finish("continues");
  }

  return { add, finish };
}

/** Send recordings to the local test server, or keep them for download when there isn't one. */
export function createOutbox(onChange = () => {}, send = (body) =>
  fetch("/api/recording", { method: "POST", headers: { "Content-Type": "application/json" }, body })) {
  const kept = [];
  let saved = 0;
  return {
    kept,
    async save(recording) {
      let ok = false;
      try { ok = (await send(JSON.stringify(recording))).ok; } catch { /* Offline: keep it here. */ }
      if (ok) saved++;
      else {
        kept.push(recording);
        if (kept.length > 20) kept.shift();
      }
      onChange({ saved, kept: kept.length });
    },
  };
}
