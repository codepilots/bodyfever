// Pure geometry helpers. No DOM or MediaPipe imports so they unit-test under node.

/**
 * Interior angle at vertex b, in degrees, between vectors b->a and b->c.
 * Uses atan2(|cross|, dot) to stay stable at the extremes (unlike acos).
 * Works on any {x, y} points (normalized image coords or world coords).
 */
export function angleDeg(a, b, c) {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const cross = Math.abs(abx * cby - aby * cbx);
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}
