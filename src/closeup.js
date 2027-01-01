// A zoomed camera view of the part of the body being measured. It shows the joints the
// game is tracking, and a moving outline or target line for what it is waiting for.
// The picture is drawn from the local video and never leaves the device.

const arm = (s) => [11 + s, 13 + s, 15 + s];
const leg = (s) => [23 + s, 25 + s, 27 + s];
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a, b, t) => a + (b - a) * t;

/** Body sizes and directions for one frame. Points use the same unit for x and y. */
function measure(p) {
  const width = Math.max(dist(p[11], p[12]), 1e-3);
  const seesHips = [23, 24].every((i) => (p[i].visibility ?? 1) >= 0.5);
  const torso = seesHips ? Math.max(dist(mid(p[11], p[12]), mid(p[23], p[24])), 1e-3) : width * 1.4;
  // Which way "away from the body" is for each side.
  const out = (s) => Math.sign(p[11 + s].x - p[12 - s].x) || 1;
  return { width, torso, out, bone: width * 0.8 };
}

const armAt = (shoulder, out, size, [ex, ey], [wx, wy]) => {
  const elbow = { x: shoulder.x + out * ex * size, y: shoulder.y + ey * size };
  return [shoulder, elbow, { x: elbow.x + out * wx * size, y: elbow.y + wy * size }];
};
const bothArms = (from, to) => ({
  bones: () => [arm(0), arm(1)],
  // Step 0 moves from `from` to `to`; step 1 goes back again.
  goal: (p, { step }, t, m) => {
    const k = step === 1 ? 1 - t : t;
    const blend = (i) => from[i].map((v, n) => mix(v, to[i][n], k));
    return [0, 1].map((s) => armAt(p[11 + s], m.out(s), m.bone, blend(0), blend(1)));
  },
});
// A line to reach, at the exact height the detector is waiting for.
const height = (joints, toY, key) => ({
  bones: joints,
  line: (p, out, m) => {
    const name = key(out), { base, delta, goal } = out.watch;
    if (goal === undefined || base?.[name] === undefined) return null;
    return { goal: toY(p, base[name] + goal, m), now: toY(p, base[name] + (delta[name] ?? 0), m) };
  },
});

const curl = {
  bones: ({ side }) => [arm(side)],
  goal: (p, { side, step }, t, m) => {
    const bend = mix(8, 140, step ? 1 - t : t) * (Math.PI / 180);
    return [armAt(p[11 + side], m.out(side), m.bone, [0.1, 1], [Math.sin(bend), Math.cos(bend)])];
  },
};
const legs = (depth, apart = 0) => ({
  bones: () => [leg(0), leg(1)],
  goal: (p, { step }, t, m, last) => {
    const k = step === last ? 1 - t : t;
    return [0, 1].map((s) => {
      const ankle = { x: p[27 + s].x + m.out(s) * apart * m.torso, y: p[27 + s].y };
      const hip = { x: p[23 + s].x, y: ankle.y - m.torso * (1.55 - depth * k) };
      return [hip, { x: mix(hip.x, ankle.x, 0.5) + m.out(s) * depth * 0.45 * k * m.torso, y: mix(hip.y, ankle.y, 0.5) }, ankle];
    });
  },
});
const lean = {
  bones: () => [[11, 12]],
  goal: (p, { side, step }, t, m) => {
    const turn = (side ? -1 : 1) * 0.4 * (step ? 1 - t : t);
    const s = mid(p[11], p[12]), half = m.width / 2;
    const foot = { x: s.x, y: s.y + m.torso };
    const top = { x: foot.x + Math.sin(turn) * m.torso, y: foot.y - Math.cos(turn) * m.torso };
    const end = (k) => ({ x: top.x + k * half * Math.cos(turn), y: top.y + k * half * Math.sin(turn) });
    return [[foot, top], [end(-1), end(1)]];
  },
};
const lift = height(({ side }) => [leg(side)], (p, v, m) => -v * m.torso, ({ side }) => `knee${side}`);
const pull = bothArms([[0.8, 0.6], [0.1, -1]], [[0.35, -0.94], [0, -1]]);
const widePull = bothArms([[0.95, 0.3], [0.4, -0.9]], [[0.7, -0.7], [0.3, -0.95]]);
const touchTargets = [0, 11, 25, 31];
const touchView = {
  bones: ({ step }) => {
    const target = touchTargets[step];
    return [...[arm(0),arm(1)], ...(step===0?[[7,0,8]]:[[target],[target+1]])];
  },
  goal: (p, {step}, t, m) => [0,1].map(s => {
    const wrist=p[15+s], target=step===0?{x:p[0].x+m.out(s)*m.width*.25,y:p[0].y}:p[touchTargets[step]+s];
    const point={x:mix(wrist.x,target.x,t),y:mix(wrist.y,target.y,t)};
    return [wrist,point];
  }),
};
// Forward extension is measured in depth, which a flat close-up can't show.
// Mark the shoulder-height target and keep the active arm in view.
const punchView = {
  bones: ({side}) => [arm(side)],
  goal: (p,{side},t,m) => {
    const shoulder=p[11+side], span=m.width*.24;
    return [[{x:shoulder.x-span,y:shoulder.y},{x:shoulder.x+span,y:shoulder.y}]];
  },
};

const VIEWS = {
  "biceps-curls": curl,
  "calf-raises": height(() => [[11, 12]], (p, v, m) => v * m.torso, () => "low"),
  "shoulder-rolls": height(() => [[11, 12]], (p, v, m) => mid(p[7], p[8]).y + v * m.width, () => "neck"),
  "march-on-the-spot": lift,
  "hip-marching": lift,
  "knee-lifts": lift,
  squat: legs(0.75),
  "sit-to-stand": legs(0.75),
  "knee-bends": legs(0.35),
  "mini-squats": legs(0.25),
  "wide-squat": legs(0.6, 0.15),
  "pull-up": pull,
  "wide-pull-up": widePull,
  "sideways-bend": lean,
  "chest-stretch": bothArms([[0.3, 0.95], [0.1, 1]], [[1, 0], [1, 0]]),
  "upper-back-stretch": { bones: () => [arm(0), arm(1)] },
  posture: { bones: () => [[11, 12], [11, 23, 25, 27], [12, 24, 26, 28]] },
  "heel-digs": { bones: ({ side }) => [[...leg(side), 29 + side, 31 + side]] },
  "head-shoulders-knees-toes": touchView,
  punch: punchView,
};

/**
 * What to draw for this frame, or null if this move has no close-up.
 * @param points landmarks with x multiplied by the picture's aspect ratio
 */
export function closeup(id, points, out, t, last = 1) {
  const view = VIEWS[id.replace(/^seated-/, "")];
  if (!view || !points) return null;
  const m = measure(points);
  const bones = view.bones(out);
  const goal = view.goal?.(points, out, t, m, last) ?? [];
  const line = view.line && out.watch ? view.line(points, out, m) : null;
  // Frame the whole journey, so the picture doesn't pulse with the moving outline.
  const ends = view.goal ? [0, 1].flatMap((k) => view.goal(points, out, k, m, last).flat()) : [];
  const shown = [...bones.flat().map((i) => points[i]), ...ends];
  if (line) shown.push({ ...shown[0], y: line.goal }, { ...shown[0], y: line.now });
  const xs = shown.map((q) => q.x), ys = shown.map((q) => q.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(right - left, bottom - top, m.width * 0.9) * 1.35; // with room for the labels
  return { bones, goal, line, box: { x: (left + right) / 2, y: (top + bottom) / 2 + size * 0.05, size } };
}

/** Draws close-ups on a square canvas and decides when one is worth showing. */
export function createCloseup(canvas) {
  const ctx = canvas.getContext("2d");
  let box, until = 0, open = false, current;

  function hide() {
    canvas.hidden = true;
    open = false;
    box = null;
  }

  /** `stuck` opens the view. It closes shortly after a movement counts. */
  function update({ id, move, picture, landmarks, aspect, out, stuck, mirror, now }) {
    if (id !== current) { hide(); current = id; }
    if (stuck || move.small) { open = true; until = Infinity; }
    else if (open && (out.counted || out.holding) && until === Infinity) until = now + 1200;
    if (!open || now > until || !landmarks || out.calibrating) { if (now > until) open = false; canvas.hidden = true; return; }
    const points = landmarks.map((q) => ({ ...q, x: q.x * aspect }));
    // Move for most of the loop, then rest on the goal.
    const phase = Math.min(1, ((now / 1800) % 1) * 1.5);
    const plan = closeup(id, points, out, phase * phase * (3 - 2 * phase), (move.steps?.length ?? 1) - 1);
    if (!plan) return hide();
    canvas.hidden = false;
    box ??= { ...plan.box };
    for (const key of Object.keys(box)) box[key] += (plan.box[key] - box[key]) * 0.2;
    paint(plan, points, { picture, aspect, mirror, limit: move.see ?? 0.5, good: out.counted || out.holding || until !== Infinity });
  }

  function paint(plan, points, { picture, aspect, mirror, limit, good }) {
    const size = canvas.width, k = size / box.size;
    const X = (x) => (mirror ? -1 : 1) * (x - box.x) * k + size / 2;
    const Y = (y) => (y - box.y) * k + size / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#17112a";
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(X(0), Y(0));
    ctx.scale(mirror ? -k : k, k);
    ctx.drawImage(picture, 0, 0, aspect, 1);
    ctx.restore();
    ctx.lineCap = ctx.lineJoin = "round";
    const stroke = (list, color, width, dash = []) => {
      ctx.setLineDash(dash);
      for (const [c, w] of [["#17112a", width + 6], [color, width]]) {
        ctx.beginPath();
        list.forEach((q, i) => (i ? ctx.lineTo(X(q.x), Y(q.y)) : ctx.moveTo(X(q.x), Y(q.y))));
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.stroke();
      }
      ctx.setLineDash([]);
    };
    const level = (y) => [{ x: box.x - box.size * 0.44, y }, { x: box.x + box.size * 0.44, y }];
    const you = good ? "#49e9ff" : "#d8ff3e";
    for (const bones of plan.goal) stroke(bones, "#ff4fb8", 9, [14, 13]);
    if (plan.line) {
      stroke(level(plan.line.goal), "#ff4fb8", 6, [14, 13]);
      stroke(level(plan.line.now), you, 4);
    }
    for (const bones of plan.bones) {
      stroke(bones.map((i) => points[i]), you, 6);
      for (const i of bones) {
        const seen = (points[i].visibility ?? 0) >= limit;
        ctx.beginPath();
        ctx.arc(X(points[i].x), Y(points[i].y), 10, 0, Math.PI * 2);
        ctx.fillStyle = seen ? you : "#ff5763"; // red: the camera is unsure of this joint
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#17112a";
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#17112ae6";
    ctx.fillRect(0, size - 40, size, 40);
    ctx.font = "900 24px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = you;
    ctx.fillText("● YOU", 14, size - 19);
    if (plan.line || plan.goal.length) {
      ctx.fillStyle = "#ff4fb8";
      ctx.textAlign = "right";
      ctx.fillText("┅ GOAL", size - 14, size - 19);
      ctx.textAlign = "left";
    }
  }

  return { update, hide };
}
