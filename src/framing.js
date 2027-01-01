// Says what the player should change when the game can't see a joint it needs.
// Pure. `landmarks` are MediaPipe's normalised image landmarks (0..1 = in frame).
// Left and right are the player's own, and their left is towards image x = 1.

const PARTS = [
  ["HEAD", [0, 7, 8]],
  ["SHOULDERS", [11, 12]],
  ["ELBOWS", [13, 14]],
  ["HANDS", [15, 16, 19, 20]],
  ["HIPS", [23, 24]],
  ["KNEES", [25, 26]],
  ["FEET", [27, 28, 29, 30, 31, 32]],
];
const EDGE = 0.02;

const list = (words) => (words.length < 2 ? words[0] : `${words.slice(0, -1).join(", ")} AND ${words.at(-1)}`);

export function framingHint(missing, landmarks) {
  const parts = PARTS.filter(([, ids]) => ids.some((i) => missing.includes(i))).map(([name]) => name);
  if (!parts.length) return "";
  const points = missing.map((i) => landmarks[i]).filter(Boolean);
  const off = (test) => points.some(test);
  const low = off((p) => p.y > 1 - EDGE);
  const high = off((p) => p.y < EDGE);
  const leftOf = off((p) => p.x > 1 - EDGE);
  const rightOf = off((p) => p.x < EDGE);

  let fix = "CLEAR THE VIEW, FACE THE CAMERA, ADD LIGHT";
  if ((low && high) || (leftOf && rightOf)) fix = "STEP BACK";
  else if (low) fix = "STEP BACK OR TILT THE CAMERA DOWN";
  else if (high) fix = "STEP BACK OR TILT THE CAMERA UP";
  else if (leftOf) fix = "MOVE TO YOUR RIGHT";
  else if (rightOf) fix = "MOVE TO YOUR LEFT";
  return `CAN'T SEE YOUR ${list(parts)} — ${fix}`;
}
