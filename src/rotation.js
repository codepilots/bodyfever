// Finds which way up the camera is. The tracker reads a sideways picture badly, and its
// idea of "up" can't be trusted there, so each turn is tried and the best one is kept.
// Turns are degrees clockwise that make the picture upright.

export const TURNS = [0, 90, 270, 180];
const KEY = [0, 11, 12, 23, 24, 25, 26, 27, 28];
const LOWER = [[27, 28], [25, 26], [23, 24]];
const SETTLE = 4; // frames for the tracker to find the player again after a turn
const SAMPLE = 6; // frames scored for each turn
const LOST = 2000; // how long a bad picture lasts before trying the others
const FOUND = 0.25;
const SURE = 0.6;
const CLEAR = 0.8; // good enough to stop looking
const MARGIN = 0.1;

/** 0 to 1: how much of a person is in view, and how upright they are. */
export function uprightness(landmarks, aspect) {
  if (!landmarks) return { score: 0, good: false };
  const seen = (i) => {
    const { x, y, visibility = 0 } = landmarks[i];
    return visibility >= 0.5 && x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05;
  };
  const mid = (a, b) => ({ x: ((landmarks[a].x + landmarks[b].x) / 2) * aspect, y: (landmarks[a].y + landmarks[b].y) / 2 });
  if (!seen(11) || !seen(12)) return { score: 0, good: false };
  // Measure down to the lowest joints in view, so bending over still looks upright.
  const low = LOWER.find((pair) => pair.every(seen));
  const from = low ? mid(11, 12) : mid(0, 0), to = low ? mid(...low) : mid(11, 12);
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const upright = Math.max(0, (to.y - from.y) / length);
  return { score: upright * (KEY.filter(seen).length / KEY.length), good: upright > 0.5 };
}

/**
 * Decides which turn to use for each frame.
 * @param onChange called with the new turn when automatic detection settles on one
 */
export function createTurner({ mode = "auto", start = 0, onChange = () => {} } = {}) {
  let turn, auto, sure, trial, badSince, wait, notBefore, rival;

  function set(nextMode, from = 0) {
    auto = nextMode === "auto";
    turn = auto ? from : Number(nextMode);
    sure = false; // check once whenever the camera or setting changes
    trial = badSince = rival = null;
    wait = LOST;
    notBefore = 0;
  }
  set(mode, start);

  const begin = () => (trial = { order: [turn, ...TURNS.filter((t) => t !== turn)], at: 0, frames: 0, scores: [0, 0, 0, 0] });

  function finish(now) {
    const best = trial.scores.indexOf(Math.max(...trial.scores));
    const { order, scores } = trial;
    trial = badSince = null;
    notBefore = now + wait;
    wait = Math.min(wait * 2, 8000);
    if (scores[best] < FOUND) { rival = null; return; } // nobody there
    if (best === 0 || scores[best] < scores[0] + MARGIN) { sure = true; rival = null; return; }
    // A faint match has to win twice, in case the player was just walking in.
    if (scores[best] < SURE && rival !== order[best]) { rival = order[best]; notBefore = now; return; }
    turn = order[best];
    sure = true;
    rival = null;
    onChange(turn);
  }

  return {
    set,
    /** The turn being played with. */
    get turn() { return turn; },
    /** The turn to apply to the next frame: not always the one in play. */
    get next() { return trial ? trial.order[trial.at] : turn; },
    /** Show the tracker an empty picture first, or it keeps following where the player was. */
    get blank() { return Boolean(trial) && trial.frames === 0; },
    /** Report what was found with `next`. Returns true if the frame can be played. */
    saw(landmarks, aspect, now) {
      if (!auto) return true;
      const { score, good } = uprightness(landmarks, aspect);
      if (trial) {
        if (++trial.frames > SETTLE) trial.scores[trial.at] += score / SAMPLE;
        if (trial.frames >= SETTLE + SAMPLE) {
          const clear = trial.scores[trial.at] >= CLEAR;
          trial.at++;
          trial.frames = 0;
          if (clear || trial.at === trial.order.length) finish(now);
        }
        return false;
      }
      if (good && sure) { badSince = null; wait = LOST; return true; }
      badSince ??= now;
      if (now >= notBefore && ((!sure && landmarks) || now - badSince > LOST)) begin();
      return true;
    },
  };
}

/** Draw `video` turned onto `canvas`, and return the canvas. With no turn, the video itself is fine. */
export function turnPicture(video, turn, canvas) {
  if (!turn) return video;
  const { videoWidth: w, videoHeight: h } = video;
  const [width, height] = turn % 180 ? [h, w] : [w, h];
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const c = canvas.getContext("2d");
  c.setTransform(1, 0, 0, 1, width / 2, height / 2);
  c.rotate((turn * Math.PI) / 180);
  c.drawImage(video, -w / 2, -h / 2);
  return canvas;
}
