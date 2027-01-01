// Turns MediaPipe landmarks into directions for the avatar's skeleton.
// Pure (no three.js, no DOM). Output space: x right, y up, z towards viewer.
//
// With `mirror` (selfie view) the player's left side drives the avatar's right,
// so the figure moves like a reflection.

const PLAYER = { l: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, index: 19, hip: 23, knee: 25, ankle: 27, toe: 31 } };
PLAYER.r = Object.fromEntries(Object.entries(PLAYER.l).map(([k, v]) => [k, v + 1]));

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** @returns directions keyed by avatar bone; null = can't see it, so relax. */
export function avatarTargets(screen, world, mirror = true, minVisibility = 0.5) {
  const seen = (i) => (screen[i]?.visibility ?? 0) >= minVisibility;
  const at = (i) => [(mirror ? -1 : 1) * world[i].x, -world[i].y, -(world[i].z ?? 0)];
  const side = (avatarSide) => PLAYER[mirror ? (avatarSide === "l" ? "r" : "l") : avatarSide];
  const between = (from, to) => (seen(from) && seen(to) ? sub(at(to), at(from)) : null);

  const L = side("l");
  const R = side("r");
  const out = { bones: {}, hips: null, chest: null, head: null, hipX: null, inView: [], seated: false };

  // Which avatar bones the camera picture actually contains, for framing.
  const inPicture = (i) => seen(i) && screen[i].y > -0.05 && screen[i].y < 1.05;
  if (inPicture(0)) out.inView.push("Head");
  const JOINTS = { shoulder: "upperarm", elbow: "lowerarm", wrist: "hand", hip: "thigh", knee: "calf", ankle: "foot" };
  for (const s of ["l", "r"]) {
    for (const [joint, bone] of Object.entries(JOINTS)) {
      if (inPicture(side(s)[joint])) out.inView.push(`${bone}_${s}`);
    }
  }

  // Sitting: thighs point at the camera, so knees are nearly level with hips.
  if ([L.shoulder, R.shoulder, L.hip, R.hip, L.knee, R.knee].every(inPicture)) {
    const y = (a, b) => (screen[a].y + screen[b].y) / 2;
    out.seated = y(L.knee, R.knee) - y(L.hip, R.hip) < 0.5 * (y(L.hip, R.hip) - y(L.shoulder, R.shoulder));
  }

  if (seen(L.shoulder) && seen(R.shoulder)) {
    const shoulders = mid(at(L.shoulder), at(R.shoulder));
    const hipsSeen = seen(L.hip) && seen(R.hip);
    const up = hipsSeen ? sub(shoulders, mid(at(L.hip), at(R.hip))) : [0, 1, 0];
    out.chest = { across: sub(at(L.shoulder), at(R.shoulder)), up };
    out.hips = { across: hipsSeen ? sub(at(L.hip), at(R.hip)) : [1, 0, 0], up };
  }

  if (seen(0) && seen(L.ear) && seen(R.ear)) {
    const across = sub(at(L.ear), at(R.ear));
    const f = sub(at(0), mid(at(L.ear), at(R.ear)));
    // up = forward x across
    const up = [f[1] * across[2] - f[2] * across[1], f[2] * across[0] - f[0] * across[2], f[0] * across[1] - f[1] * across[0]];
    out.head = { across, up };
  }

  for (const s of ["l", "r"]) {
    const p = side(s);
    out.bones[`upperarm_${s}`] = between(p.shoulder, p.elbow);
    out.bones[`lowerarm_${s}`] = between(p.elbow, p.wrist);
    out.bones[`hand_${s}`] = between(p.wrist, p.index);
    out.bones[`thigh_${s}`] = between(p.hip, p.knee);
    out.bones[`calf_${s}`] = between(p.knee, p.ankle);
    out.bones[`foot_${s}`] = between(p.ankle, p.toe);
  }

  if (seen(L.hip) && seen(R.hip)) {
    const x = (screen[L.hip].x + screen[R.hip].x) / 2;
    out.hipX = (mirror ? 1 - x : x) - 0.5; // -0.5 (left edge) .. 0.5 (right edge)
  }
  return out;
}
