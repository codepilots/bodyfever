// Runs one move from moves.js over a stream of frames. No DOM.

// A condition must hold for this many frames in a row: never score off one frame.
const CONFIRM_FRAMES = 2;
const BASE_FRAMES = 5;
// For `follow` moves, per second: smoothing, and how fast the relaxed value is
// re-learned upwards (soon) and downwards (slowly, so a held shrug still counts).
const SMOOTH = 14;
const RELAX_UP = 4;
const RELAX_DOWN = 0.12;
const MAX_DT = 0.25; // a stalled frame can't add more hold time than this

export function createMoveDetector(move) {
  const sides = move.sides ? [0, 1] : [0];
  let progress; // reps scored, or seconds held
  let tracks; // per side: next step and frames it has been met
  let base;
  let samples;
  let smooth;
  let lastTime;
  let held;
  let nextSide; // which side to ask for next

  function reset() {
    progress = 0;
    tracks = sides.map(() => ({ step: 0, frames: 0 }));
    base = null;
    samples = [];
    smooth = null;
    lastTime = null;
    held = 0;
    nextSide = 0;
  }
  reset();

  // The side part-way through a rep, otherwise the other side from last time.
  const current = () => {
    const busy = tracks.findIndex((t) => t.step > 0);
    return busy >= 0 ? busy : nextSide;
  };

  let missing = new Set(); // joints that stopped the last frame being read

  const result = (visible, counted = false) => ({
    missing: visible ? [] : [...missing],
    side: current(),
    step: tracks[current()].step,
    holding: held > CONFIRM_FRAMES,
    visible,
    counted,
    progress: Math.min(progress, move.target),
    done: progress >= move.target,
    calibrating: Boolean(move.base) && !base,
  });

  function attempt(pose, fn) {
    pose.missing.clear();
    const value = fn();
    if (!pose.missing.size) return { visible: true, value };
    for (const i of pose.missing) missing.add(i);
    return { visible: false, value: false };
  }

  /** @param pose from readPose(), or null when nobody is in view. */
  function update(pose, timeMs) {
    const dt = lastTime === null ? 0 : Math.min((timeMs - lastTime) / 1000, MAX_DT);
    lastTime = timeMs;
    missing = new Set();
    if (!pose) {
      for (const t of tracks) t.frames = 0;
      held = 0;
      return result(false);
    }

    let delta = {};
    if (move.base) {
      const read = attempt(pose, () => {
        const ready = !move.baseWhen || move.baseWhen(pose);
        const values = Object.entries(move.base).map(([k, fn]) => [k, fn(pose)]);
        return { ready, values: Object.fromEntries(values) };
      });
      if (!read.visible) return result(false);
      const { ready, values } = read.value;
      if (!base) {
        if (ready) samples.push(values);
        if (samples.length >= BASE_FRAMES) {
          base = {};
          for (const key of Object.keys(values)) {
            base[key] = samples.reduce((sum, s) => sum + s[key], 0) / samples.length;
          }
        }
        return result(true);
      }
      if (move.follow) {
        smooth ??= { ...base };
        for (const key of Object.keys(values)) {
          smooth[key] += (values[key] - smooth[key]) * (1 - Math.exp(-SMOOTH * dt));
          const gap = smooth[key] - base[key];
          base[key] += gap * (1 - Math.exp(-(gap > 0 ? RELAX_UP : RELAX_DOWN) * dt));
          values[key] = smooth[key];
        }
      }
      for (const key of Object.keys(values)) delta[key] = values[key] - base[key];
    }

    if (move.hold) {
      const { visible, value } = attempt(pose, () => move.hold(pose, delta));
      held = value ? held + 1 : 0;
      if (held > CONFIRM_FRAMES) progress += dt;
      const first = move.first && !value ? attempt(pose, () => move.first.test(pose)) : null;
      return { ...result(visible), needsFirst: Boolean(first?.visible && !first.value) };
    }

    let anyVisible = false;
    let counted = false;
    const activeSides = move.alternate ? [nextSide] : sides;
    for (const side of activeSides) {
      const track = tracks[side];
      const { visible, value } = attempt(pose, () => move.steps[track.step](pose, delta, side));
      anyVisible ||= visible;
      track.frames = value ? track.frames + 1 : 0;
      if (track.frames < CONFIRM_FRAMES) continue;
      track.frames = 0;
      track.step += 1;
      if (track.step === move.steps.length) {
        track.step = 0;
        // Both sides finishing on the same frame is one movement, not two.
        if (!counted) progress += 1;
        counted = true;
        if (move.sides) nextSide = 1 - side;
      }
    }
    return result(anyVisible, counted);
  }

  return { update, reset };
}
