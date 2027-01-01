// Runs one move from moves.js over a stream of frames. No DOM.

// A condition must hold for this many frames in a row: never score off one frame.
const CONFIRM_FRAMES = 2;
const BASE_FRAMES = 5;
// For `follow` moves, per second: smoothing, and how fast the relaxed value is
// re-learned upwards (soon) and downwards (slowly, so a held shrug still counts).
const SMOOTH = 14;
const RELAX_UP = 4;
const RELAX_DOWN = 0.12;
// A player who is stuck gets a tip, then an easier target, down to about two thirds
// of the full movement. Returning to the start is eased less, so one rep stays one rep.
const STUCK = 2.5;
const EASE = [[4, 0.2], [8, 0.35]];
const EASE_BACK = 0.4;
// How fast, and from how far away, a learned resting value is lowered.
const REST_DOWN = 1.5;
const REST_RANGE = 25;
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
  let stuck; // seconds in view since the last step was met
  let ease;
  let rest; // for `rest` moves: the learned value when the player is not moving
  let delta; // change from the starting measurements
  let reading; // how close this frame came, and what would fix it

  function reset() {
    progress = 0;
    tracks = sides.map(() => ({ step: 0, frames: 0 }));
    base = null;
    samples = [];
    smooth = null;
    lastTime = null;
    held = 0;
    nextSide = 0;
    stuck = 0;
    ease = 0;
    reading = {};
    delta = {};
    rest = move.rest?.start;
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
    // 0 to 1: how much of the movement has been seen. Undefined if the move can't say.
    amount: visible ? reading.amount : undefined,
    // The numbers behind the judgement, for the close-up view.
    watch: visible ? { base, delta, goal: reading.goal } : undefined,
    tip: visible ? reading.tip : undefined,
    stuck: visible && stuck > STUCK && Boolean(reading.tip),
    visible,
    counted,
    progress: Math.min(progress, move.target),
    done: progress >= move.target,
    calibrating: Boolean(move.base) && !base,
  });

  function attempt(pose, fn) {
    pose.missing.clear();
    pose.limit = move.see ?? 0.5;
    const value = fn();
    if (!pose.missing.size) return { visible: true, value };
    for (const i of pose.missing) missing.add(i);
    return { visible: false, value: false };
  }

  /** Judge one step or hold: is it met, how close is it, and what is most wrong? */
  function judge(test, pose, delta, side, allowance) {
    if (!test.checks) return { met: test(pose, delta, side) };
    let worst;
    for (const check of test.checks) {
      const near = check.near(pose, delta, side);
      const needed = check.strict ? 1 : 1 - allowance;
      const amount = Math.max(0, Math.min(1, near / needed));
      if (!worst || amount < worst.amount) worst = { amount, tip: check.tip };
    }
    const [{ limit, rest }] = test.checks;
    const goal = typeof limit !== "number" || typeof rest !== "number" ? undefined : rest + (limit - rest) * (1 - allowance);
    return { met: worst.amount >= 1, amount: worst.amount, goal, tip: worst.amount >= 1 ? undefined : worst.tip };
  }

  /** @param pose from readPose(), or null when nobody is in view. */
  function update(pose, timeMs) {
    const dt = lastTime === null ? 0 : Math.min((timeMs - lastTime) / 1000, MAX_DT);
    lastTime = timeMs;
    missing = new Set();
    reading = {};
    if (!pose) {
      for (const t of tracks) {
        t.frames = 0;
        if (move.motion) {
          t.step = 0;
          t.motion = null;
        }
      }
      held = 0;
      return result(false);
    }

    delta = {};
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
      if (move.steady && !move.steady(pose)) {
        // Not a fair reading, so don't judge it or learn from it.
        stuck += dt;
        reading = { amount: 0, tip: move.steadyTip };
        return result(true);
      }
      if (move.jump && Object.keys(values).some((key) => Math.abs(values[key] - base[key]) > move.jump)) {
        base = { ...values };
        smooth = { ...values };
        for (const t of tracks) Object.assign(t, { step: 0, frames: 0 });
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

    if (move.rest) {
      const { visible, value } = attempt(pose, () => move.rest.read(pose));
      // Learn a lower value only between reps: part-way through one, the player is bending.
      const between = tracks[0].step <= (move.rest.until ?? 0) && value > rest - REST_RANGE;
      if (visible && (value > rest || between)) rest += (value - rest) * (1 - Math.exp(-(value > rest ? RELAX_UP : REST_DOWN) * dt));
      rest = Math.max(rest, move.rest.lowest);
      delta.rest = rest;
    }

    if (move.hold) {
      const { visible, value: seen } = attempt(pose, () => judge(move.hold, pose, delta, 0, ease));
      const value = visible && seen.met;
      if (visible) {
        reading = seen;
        stuck = value ? 0 : stuck + dt;
        for (const [after, amount] of EASE) if (stuck > after) ease = Math.max(ease, amount);
      }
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
      const allowance = track.step === move.steps.length - 1 ? ease * EASE_BACK : ease;
      let { visible, value: seen } = attempt(pose, () => judge(move.steps[track.step], pose, delta, side, allowance));
      let reach;
      if (move.motion) {
        if (visible) {
          const measured = attempt(pose, () => move.motion.measure(pose, side));
          visible = measured.visible;
          reach = measured.value;
        }
        if (!visible) {
          track.step = track.frames = 0;
          track.motion = null;
          continue;
        }
        if (track.step > 0) {
          const stroke = track.motion, seconds = (timeMs - stroke.time) / 1000;
          // A gap cannot turn an unseen extension into a fast movement.
          if (seconds > MAX_DT) {
            track.step = track.frames = 0;
            track.motion = null;
            continue;
          }
          const extension = reach - stroke.last;
          if (reach <= stroke.start + 0.07) {
            stroke.start = reach;
            stroke.fastTravel = 0;
          } else if (seconds > 0 && extension / seconds >= move.motion.speed) stroke.fastTravel += extension;
          stroke.last = reach;
          stroke.time = timeMs;
          if (seen.met && (reach - stroke.start < move.motion.travel || stroke.fastTravel < move.motion.travel * 0.6)) {
            seen = { met: false, amount: 0.65, tip: move.motion.tip };
          }
        }
      }
      const value = visible && seen.met;
      if (visible && (!anyVisible || (seen.amount ?? 0) > (reading.amount ?? 0))) reading = seen;
      anyVisible ||= visible;
      track.frames = value ? track.frames + 1 : 0;
      if (track.frames < CONFIRM_FRAMES) continue;
      track.frames = 0;
      track.step += 1;
      if (move.motion && track.step === 1) track.motion = { start: reach, last: reach, time: timeMs, fastTravel: 0 };
      stuck = 0;
      if (track.step === move.steps.length) {
        track.step = 0;
        if (move.motion) track.motion = null;
        // Both sides finishing on the same frame is one movement, not two.
        if (!counted) progress += 1;
        counted = true;
        if (move.sides) nextSide = 1 - side;
      }
    }
    if (anyVisible && !counted) {
      stuck += dt;
      for (const [after, amount] of EASE) if (stuck > after) ease = Math.max(ease, amount);
      // Doing the move with the wrong arm or leg looks like doing nothing, so say so.
      if (move.other && tracks[nextSide].step === 0 && (reading.amount ?? 1) < 0.5) {
        const wrong = attempt(pose, () => judge(move.steps[0], pose, delta, 1 - nextSide, ease));
        if (wrong.visible && wrong.value.met) reading = { ...reading, tip: move.other };
      }
    }
    return result(anyVisible, counted);
  }

  return { update, reset };
}
