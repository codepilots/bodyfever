// One game per movement. Ids match data/nhs-exercises.json.
//
// A rep move is a list of `steps` that must each be met, in order, to score 1.
// A hold move is a `hold` test that must stay true for `seconds` in total.
// `base` measurements are compared with where the player started (`d`).
// `follow: true` smooths them and keeps re-learning the relaxed (highest) value,
// for movements too small to trust a single starting measurement.
// `sides: true` runs the move separately for the left (0) and right (1) side.
// `alternate: true` requires the prompted side to finish before switching.
// `rough: true` marks moves a single webcam can only approximate.
//
// Hints are our own short game prompts, not NHS instructions.

const reps = (hint, steps, extra = {}) => ({ hint, steps, target: 5, ...extra });
const hold = (hint, test, extra = {}) => ({ hint, hold: test, target: 5, ...extra });

// A step made of checks can say how close the player is and what to change.
// more/less: read a number that should pass `limit`. `rest` is its value before moving.
// `limit` and `rest` can be functions of the player's own measurements (`d`).
// keep: something that must simply be true.
const value = (x, d) => (typeof x === "function" ? x(d) : x);
const more = (read, limit, rest, tip) => ({
  near: (m, d, s) => (read(m, d, s) - value(rest, d)) / (value(limit, d) - value(rest, d)), tip, limit, rest,
});
const less = more;
const keep = (test, tip) => ({ near: (...a) => (test(...a) ? 1 : 0), tip, strict: true });
const checks = (...list) => Object.assign((...a) => list.every((c) => c.near(...a) >= 1), { checks: list });

const both = (fn) => fn(0) && fn(1);
const either = (fn) => fn(0) || fn(1);
const mean = (fn) => (fn(0) + fn(1)) / 2;

const lowest = (fn) => Math.min(fn(0), fn(1));
const highest = (fn) => Math.max(fn(0), fn(1));

// Straight legs rarely read as 180 degrees: it depends on the camera and the player. So
// standing is learned (`d.rest`), and bends are judged against it.
const straightLegs = { rest: { read: (m) => mean(m.knee), start: 170, lowest: 140 } };
const standing = (d) => d.rest;
const dipped = (limit) => (d) => Math.min(limit, d.rest - 13);
const stood = (limit) => (d) => Math.min(limit, d.rest - 7);

const kneeBend = (hint, down, up, extra, tip = "Squat lower") =>
  reps(hint, [
    checks(less((m) => mean(m.knee), dipped(down), standing, tip)),
    checks(more((m) => mean(m.knee), stood(up), dipped(down), "Stand up straight")),
  ], { ...straightLegs, ...extra });

// A knee coming up, measured against where it started.
const kneeRaise = (hint, rise, extra) =>
  reps(hint, [
    checks(more((m, d, s) => d[`knee${s}`], rise, 0, "Knee higher")),
    checks(less((m, d, s) => d[`knee${s}`], rise / 3, rise, "Foot right down")),
  ], {
    sides: true,
    alternate: true,
    other: "Other leg",
    base: {
      knee0: (m) => -m.p("knee", 0).y / m.torso(),
      knee1: (m) => -m.p("knee", 1).y / m.torso(),
    },
    ...extra,
  });

// `up` and `gap` are "above" and "gap" standing, "rise" and "span" seated.
const pullDown = (hint, minGap, extra, up = "above", gap = "gap") =>
  reps(
    hint,
    [
      checks(
        more((m) => lowest((s) => m[up](m.p("wrist", s), m.p("shoulder", s))), 0.5, -0.8, "Reach higher"),
        more((m) => lowest(m.elbow), 140, 60, "Straighten your arms"),
      ),
      checks(
        less((m) => highest(m.elbow), 100, 165, "Pull lower"),
        keep((m) => both((s) => m[up](m.p("wrist", s), m.p("shoulder", s)) > -0.2), "Hands by your shoulders"),
        keep((m) => m[gap]("wrist") > minGap, "Hands wider"),
      ),
    ],
    extra,
  );

const pressUp = (hint, up = "above") =>
  reps(hint, [
    (m) => mean(m.elbow) < 100 && both((s) => Math.abs(m[up](m.p("wrist", s), m.p("shoulder", s))) < 0.5),
    (m) => mean(m.elbow) > 150,
  ]);

// `raise` is "armRaise" standing, "armAngle" seated. A curl towards the camera
// never looks fully bent, and a hanging arm never looks fully straight.
const armCurl = (raise) =>
  reps("Curl it up!", [
    checks(
      less((m, d, s) => m.elbow(s), 100, 150, "Bend your elbow more"),
      keep((m, d, s) => m[raise](s) < 60, "Tuck your elbow in"),
    ),
    checks(more((m, d, s) => m.elbow(s), 130, 100, "Straighten your arm")),
  ], { sides: true, alternate: true, other: "Other arm", see: 0.3 });

const sideLean = (measure, out, back) =>
  reps("Lean like a palm tree!", [
    checks(more((m, d, s) => m[measure]() * (s ? -1 : 1), out, 0, "Lean further")),
    checks(less((m) => Math.abs(m[measure]()), back, out, "Back up straight")),
  ], { sides: true, alternate: true, other: "Other side" });

const openArms = (raise) =>
  hold("Open those arms wide!", checks(
    keep((m) => both((s) => m[raise](s) > 70 && m[raise](s) < 115), "Arms level with your shoulders"),
    more((m) => lowest(m.elbow), 140, 60, "Straighten your arms"),
  ), { first: { say: "ARMS WIDE", test: (m) => both((s) => m[raise](s) > 70 && m[raise](s) < 115) } });

const shoulderHeight = { height: (m) => -m.mid("shoulder").y / m.torso() };
const hipPosition = { x: (m) => m.mid("hip").x / m.torso() };

export const MOVES = {
  // Strength
  "sit-to-stand": kneeBend("Sit down, then stand up!", 115, 155),
  "mini-squats": kneeBend("Little dips!", 145, 163, {}, "Bend your knees more"),
  "calf-raises": reps("Up on your toes!", [
    checks(less((m, d) => d.low, -0.05, 0, "Higher on your toes")),
    checks(more((m, d) => d.low, -0.022, -0.05, "Heels right down")),
  ], {
    // How low the shoulders are. Feet are too small, and too often hidden, to measure.
    base: { low: (m) => m.mid("shoulder").y / m.torso() },
    follow: true, // standing flat is the lowest, relaxed position
    jump: 0.3, // a bigger change means the player moved, so start measuring again
    steady: (m) => !m.sees("knee") || !m.sees("ankle") || mean(m.knee) > 148,
    steadyTip: "Keep your legs straight",
    small: true, // too small to see on the avatar, so always show the close-up
  }),
  "sideways-leg-lift": reps(
    "Kick out to the side!",
    [(m, d, s) => m.legSpread(s) > 25 && m.knee(s) > 145, (m, d, s) => m.legSpread(s) < 12],
    { sides: true, alternate: true },
  ),
  "leg-extension": reps(
    "Sit, then straighten a leg!",
    [(m, d, s) => m.knee(s) > 155, (m, d, s) => m.knee(s) < 120],
    { sides: true, alternate: true, rough: true },
  ),
  "wall-press-up": pressUp("Push the wall away!"),
  "biceps-curls": armCurl("armRaise"),

  // Balance
  "sideways-walking": reps("Shuffle side to side!", [(m, d) => d.x > 0.4, (m, d) => d.x < -0.4], {
    base: hipPosition,
    target: 3,
  }),
  "simple-grapevine": reps(
    "Cross your feet, then step apart!",
    [(m) => (m.p("ankle", 0).x - m.p("ankle", 1).x) * (m.p("hip", 0).x - m.p("hip", 1).x) < 0, (m) => m.gap("ankle") > 0.5],
    { rough: true },
  ),
  "heel-to-toe-walk": reps(
    "Tightrope walk!",
    [
      (m) => m.above(m.p("ankle", 0), m.p("ankle", 1)) > 0.08,
      (m) => Math.abs(m.above(m.p("ankle", 0), m.p("ankle", 1))) < 0.04,
      (m) => m.above(m.p("ankle", 1), m.p("ankle", 0)) > 0.08,
      (m) => Math.abs(m.above(m.p("ankle", 0), m.p("ankle", 1))) < 0.04,
    ],
    { rough: true },
  ),
  "one-leg-stand": hold(
    "Flamingo! One foot up!",
    (m) => Math.abs(m.above(m.p("ankle", 0), m.p("ankle", 1))) > 0.25,
  ),
  "step-up": reps("Step up, step down!", [(m, d) => d.height > 0.15, (m, d) => d.height < 0.05], {
    base: shoulderHeight,
    rough: true,
  }),

  // Flexibility
  "neck-rotation": reps("Look left, look right!", [
    (m) => m.headTurn() > 0.3,
    (m) => Math.abs(m.headTurn()) < 0.12,
    (m) => m.headTurn() < -0.3,
    (m) => Math.abs(m.headTurn()) < 0.12,
  ], {
    target: 3,
  }),
  "neck-stretch": hold("Ear towards shoulder!", (m) => Math.abs(m.headTilt()) > 18),
  "sideways-bend": sideLean("lean", 15, 6),
  "calf-stretch": hold(
    "Big step back, front knee bent!",
    (m) => m.gap("ankle") > 0.4 && either((s) => m.knee(s) < 155 && m.knee(1 - s) > 160),
    { rough: true, first: { say: "STEP ONE FOOT BACK", test: (m) => m.gap("ankle") > 0.4 } },
  ),

  // Sitting
  "chest-stretch": openArms("armRaise"),
  "upper-body-twist": reps(
    "Twist your shoulders!",
    [(m, d, s) => m.twist() * (s ? -1 : 1) > 25, (m) => Math.abs(m.twist()) < 10],
    { sides: true, alternate: true, rough: true },
  ),
  "hip-marching": kneeRaise("Sit and march!", 0.15),
  "ankle-stretch": hold(
    "Sit, leg out, point your toes!",
    (m) => either((s) => m.knee(s) > 150 && m.above(m.p("ankle", s), m.p("ankle", 1 - s)) > 0.15),
    { rough: true },
  ),

  // Warm-up
  "march-on-the-spot": kneeRaise("March!", 0.2, { target: 10 }),
  "heel-digs": reps(
    "Dig those heels!",
    [
      checks(
        more((m, d, s) => m.above(m.p("toe", s), m.p("heel", s)), 0.06, 0, "Toes up"),
        more((m, d, s) => m.knee(s), 150, 100, "Straighten your leg"),
      ),
      checks(less((m, d, s) => m.above(m.p("toe", s), m.p("heel", s)), 0.02, 0.06, "Foot flat")),
    ],
    { sides: true, alternate: true, rough: true, other: "Other leg" },
  ),
  "knee-lifts": kneeRaise("Knees up!", 0.45),
  "shoulder-rolls": reps("Shrug and roll!", [
    checks(less((m, d) => d.neck, -0.05, 0, "Shrug higher")),
    checks(more((m, d) => d.neck, -0.022, -0.05, "Drop your shoulders")),
  ], {
    base: { neck: (m) => m.neck() },
    follow: true, // a long neck is the relaxed position
    small: true,
    rough: true,
  }),
  "knee-bends": kneeBend("Bend those knees!", 135, 162, {}, "Bend your knees more"),

  // Party moves: our own, not from the exercise pages.
  // Hands are judged by the wrists, against the player's own joints.
  "head-shoulders-knees-toes": reps(
    "Head, shoulders, knees and toes!",
    [
      checks(keep((m) => both((s) => m.rise(m.p("wrist", s), m.p("shoulder", s)) > 0.2 && m.distance(m.p("wrist", s), m.p("nose")) < 0.55), "Hands on head")),
      checks(keep((m) => both((s) => m.distance(m.p("wrist", s), m.p("shoulder", s)) < 0.35 && m.elbow(s) < 100), "Touch shoulders")),
      checks(keep((m) => both((s) => m.distance(m.p("wrist", s), m.p("knee", s)) < 0.4), "Hands on knees")),
      checks(keep((m) => both((s) => m.rise(m.p("wrist", s), m.p("knee", s)) < -0.35 && m.distance(m.p("wrist", s), m.p("toe", s)) < 0.55), "Reach for toes")),
    ],
    // A whole verse takes longer than one rep of anything else.
    { target: 2, seconds: 15, rough: true },
  ),
  // The elbow angle uses depth, so a punch straight at the camera counts.
  "punch": reps(
    "Punch!",
    [
      checks(keep((m, d, s) => m.elbow(s) < 80 && m.wristReach(s) < 0.85 && Math.abs(m.rise(m.p("wrist", s), m.p("shoulder", s))) < 0.5, "Fist up")),
      checks(
        keep((m,d,s) => m.elbow(s) > 140, "Straighten your arm"),
        keep((m,d,s) => m.wristReach(s) > 0.95 && m.wristForward(s) > 0.35 && Math.abs(m.rise(m.p("wrist", s), m.p("shoulder", s))) < 0.5, "Punch forward"),
      ),
    ],
    { sides: true, alternate: true, other: "Other arm", target: 6, rough: true,
      motion: {measure:(m,s)=>m.wristReach(s), travel:0.3, speed:1.1, tip:"Punch a little quicker"} },
  ),

  // Stretches
  "buttock-stretch": hold("Hug a knee to your chest!", (m) => either((s) => m.hipBend(s) < 80), { rough: true }),
  "hamstring-stretch": hold("Straight legs, fold forward!", (m) => mean(m.hipBend) < 135 && mean(m.knee) > 150, {
    rough: true, first: { say: "STRAIGHT LEGS", test: (m) => mean(m.knee) > 150 },
  }),
  "inner-thigh-stretch": hold(
    "Wide feet, lean to one side!",
    (m) => m.gap("ankle") > 1 && either((s) => m.knee(s) < 150 && m.knee(1 - s) > 160),
    { first: { say: "FEET WIDE APART", test: (m) => m.gap("ankle") > 1 } },
  ),
  "thigh-stretch": hold("Heel to bottom!", (m) => either((s) => m.knee(s) < 60 && m.knee(1 - s) > 155)),

  // Strength and Flex videos
  posture: hold("Stand tall like royalty!", checks(
    keep((m) => Math.abs(m.lean()) < 5, "Stop leaning"),
    keep((m) => mean(m.knee) > 150, "Straighten your legs"),
  )),
  "standing-press-up": pressUp("Push-ups, but standing!"),
  squat: kneeBend("Squat!", 100, 160),
  "upper-back-stretch": hold(
    "Hug a giant beach ball!",
    checks(
      keep((m) => both((s) => Math.abs(m.above(m.p("wrist", s), m.p("shoulder", s))) < 0.35), "Hands at chest height"),
      less((m) => m.gap("wrist"), 0.3, 1.2, "Hands closer together"),
    ),
    { rough: true, first: { say: "HANDS IN FRONT", test: (m) => both((s) => Math.abs(m.above(m.p("wrist", s), m.p("shoulder", s))) < 0.35) } },
  ),
  "tricep-stretch": hold(
    "Scratch your own back!",
    (m) => either((s) => m.above(m.p("elbow", s), m.p("shoulder", s)) > 0.3 && m.elbow(s) < 60),
    { first: { say: "ELBOW UP", test: (m) => either((s) => m.above(m.p("elbow", s), m.p("shoulder", s)) > 0.3) } },
  ),
  "wide-squat": reps(
    "Feet wide, squat!",
    [
      checks(more((m) => m.gap("ankle"), 0.75, 0.3, "Feet wider")),
      checks(
        keep((m) => m.gap("ankle") > 0.65, "Feet wider"),
        less((m) => mean(m.knee), 120, standing, "Squat lower"),
      ),
      checks(more((m) => mean(m.knee), stood(155), 120, "Stand up straight")),
    ],
    { rest: { ...straightLegs.rest, until: 1 } }, // the bend is the second step
  ),
  "pull-up": pullDown("Pull yourself up (bar imaginary)!", 0, { rough: true }),
  "bench-dip": reps(
    "Hands behind, dip!",
    [
      (m) => mean(m.elbow) < 110 && both((s) => m.above(m.p("wrist", s), m.p("shoulder", s)) < -0.3),
      (m) => mean(m.elbow) > 155 && both((s) => m.above(m.p("wrist", s), m.p("shoulder", s)) < -0.5),
    ],
    { rough: true },
  ),
  "wide-pull-up": pullDown("Wide grip, pull!", 1.4, { rough: true }),
  "sit-to-stand-with-calf-raise": reps(
    "Sit, stand, tiptoes!",
    [
      (m) => mean(m.knee) < 115,
      (m, d) => mean(m.knee) > 155 && d.height < 0.03,
      (m, d) => mean(m.knee) > 155 && d.height > 0.07,
      (m, d) => mean(m.knee) > 155 && d.height < 0.03,
    ],
    // The starting height must be taken standing, not sitting.
    { base: shoulderHeight, baseWhen: (m) => mean(m.knee) > 155, rough: true },
  ),
};

// Big on-screen directions: one per step for rep moves, one for holds.
// A hold with a `first` position asks for that until the player is in it.
// {side} becomes LEFT or RIGHT (the player's own left and right).
const SAY = {
  "head-shoulders-knees-toes": ["HANDS ON HEAD", "TOUCH SHOULDERS", "HANDS ON KNEES", "REACH FOR TOES"],
  "punch": ["{side} FIST UP", "PUNCH {side}"],
  "sit-to-stand": ["SIT DOWN", "STAND UP"],
  "mini-squats": ["DIP", "STAND UP"],
  "calf-raises": ["TIPTOES", "HEELS DOWN"],
  "sideways-leg-lift": ["{side} LEG OUT", "{side} LEG IN"],
  "leg-extension": ["STRAIGHTEN {side} LEG", "BEND {side} KNEE"],
  "wall-press-up": ["BEND YOUR ARMS", "PUSH AWAY"],
  "biceps-curls": ["CURL {side} ARM", "LOWER {side} ARM"],
  "sideways-walking": ["STEP LEFT", "STEP RIGHT"],
  "simple-grapevine": ["CROSS YOUR FEET", "STEP APART"],
  "heel-to-toe-walk": ["LIFT LEFT FOOT", "DROP LEFT FOOT", "LIFT RIGHT FOOT", "DROP RIGHT FOOT"],
  "one-leg-stand": ["ONE FOOT UP"],
  "step-up": ["STEP UP", "STEP DOWN"],
  "neck-rotation": ["LOOK LEFT", "FACE FRONT", "LOOK RIGHT", "FACE FRONT"],
  "neck-stretch": ["EAR TO SHOULDER"],
  "sideways-bend": ["LEAN {side}", "BACK TO MIDDLE"],
  "calf-stretch": ["BEND YOUR FRONT KNEE"],
  "chest-stretch": ["STRAIGHTEN ARMS"],
  "upper-body-twist": ["TWIST {side}", "FACE FRONT"],
  "hip-marching": ["LIFT {side} KNEE", "DROP {side} FOOT"],
  "ankle-stretch": ["LEG OUT, POINT TOES"],
  "march-on-the-spot": ["LIFT {side}", "DROP {side}"],
  "heel-digs": ["{side} HEEL OUT", "{side} FOOT BACK"],
  "knee-lifts": ["LIFT {side} KNEE", "DROP {side} FOOT"],
  "shoulder-rolls": ["SHOULDERS UP", "SHOULDERS DOWN"],
  "knee-bends": ["BEND KNEES", "STAND UP"],
  "buttock-stretch": ["KNEE TO CHEST"],
  "hamstring-stretch": ["LEAN FORWARD"],
  "inner-thigh-stretch": ["BEND ONE KNEE"],
  "thigh-stretch": ["HEEL TO BOTTOM"],
  posture: ["STAND TALL"],
  "standing-press-up": ["BEND YOUR ARMS", "PUSH AWAY"],
  squat: ["SQUAT DOWN", "STAND UP"],
  "upper-back-stretch": ["HANDS TOGETHER"],
  "tricep-stretch": ["HAND DOWN YOUR BACK"],
  "wide-squat": ["FEET WIDE", "SQUAT DOWN", "STAND UP"],
  "pull-up": ["REACH UP", "PULL DOWN"],
  "bench-dip": ["HANDS BACK, DIP", "PUSH UP"],
  "wide-pull-up": ["REACH WIDE", "PULL DOWN"],
  "sit-to-stand-with-calf-raise": ["SIT DOWN", "STAND UP", "TIPTOES", "HEELS DOWN"],
};
for (const [id, say] of Object.entries(SAY)) MOVES[id].say = say;
MOVES["hip-marching"].ready = "SIT STILL";
MOVES["sit-to-stand-with-calf-raise"].ready = "STAND STILL";

/** Moves that only need the head and shoulders, for players close to the camera. */
export const HEAD_AND_SHOULDERS = ["neck-rotation", "neck-stretch", "upper-body-twist", "shoulder-rolls"];

// Seated versions of arm and upper-body moves: same idea, but measured from the
// shoulders and arms only, so they need no hips. The standing ones stay as above.
const seatedHands = (m, s) => m.rise(m.p("wrist", s), m.p("shoulder", s));

export const SEATED_VARIANTS = {
  "sideways-bend": sideLean("shoulderTilt", 12, 5),
  posture: hold(
    "Tall like royalty!",
    (m) => Math.abs(m.shoulderTilt()) < 4 && Math.abs(m.headOffset()) < 0.12,
    { say: ["SIT TALL"] },
  ),
  "biceps-curls": armCurl("armAngle"),
  "chest-stretch": openArms("armAngle"),
  "upper-back-stretch": hold(
    "Hug a giant beach ball!",
    (m) => m.span("wrist") < 0.3 && both((s) => Math.abs(seatedHands(m, s)) < 0.35),
    { rough: true, first: { say: "HANDS IN FRONT", test: (m) => both((s) => Math.abs(seatedHands(m, s)) < 0.35) } },
  ),
  "tricep-stretch": hold(
    "Scratch your own back!",
    (m) => either((s) => m.rise(m.p("elbow", s), m.p("shoulder", s)) > 0.3 && m.elbow(s) < 60),
  ),
  "press-up": pressUp("Push it away!", "rise"),
  "pull-up": pullDown("Pull yourself up (bar imaginary)!", 0, { rough: true }, "rise", "span"),
  "wide-pull-up": pullDown("Wide grip, pull!", 1.4, { rough: true }, "rise", "span"),
  "bench-dip": reps(
    "Hands behind, dip!",
    [
      (m) => mean(m.elbow) < 110 && both((s) => seatedHands(m, s) < -0.3),
      (m) => mean(m.elbow) > 155 && both((s) => seatedHands(m, s) < -0.5),
    ],
    { rough: true },
  ),
};
// Each seated version says the same as its standing one unless set above.
const SAME_AS = { "press-up": "standing-press-up" };
for (const [id, move] of Object.entries(SEATED_VARIANTS)) {
  move.say ??= MOVES[SAME_AS[id] ?? id].say;
  move.standing = SAME_AS[id] ?? id;
  MOVES[`seated-${id}`] = move;
}

/** Moves that need only head, shoulders and arms, so they work sitting down. */
export const SEATED = [...HEAD_AND_SHOULDERS, ...Object.keys(SEATED_VARIANTS).map((id) => `seated-${id}`)];

/** Entries in the data file that are videos to watch, not moves to detect. */
export const isVideo = (pageId, id) =>
  pageId === "aerobic-videos" || pageId === "strength-videos" || (pageId === "videos" && id === "warm-up");
