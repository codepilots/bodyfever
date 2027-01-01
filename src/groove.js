// The "on the beat" bonus. A rep is only noticed a moment after the body makes it: the camera,
// the pose model and the detector all take time, and every device is different. So the delay is
// learned from the player. Keep a steady time with the music and the judge settles on it.
const WINDOW=.2;            // beats either side that still count
const LAG=.15, MIN=.05, MAX=.35; // seconds

export function createGroove(clock){
  let lag=LAG, seen=0, streak=0, total=0;
  return {
    get total(){ return total; },
    reset(){ streak=total=0; }, // the delay belongs to the device, so it is kept
    /** A new round starts a new streak. */
    round(){ streak=0; },
    /** A rep was counted at `now`. Returns how many in a row were on the beat, or 0. */
    judge(now){
      const beat=60/clock.bpm, at=clock.beats(now)-lag/beat, off=at-Math.round(at);
      lag=Math.min(MAX,Math.max(MIN,lag+off*beat*(seen++?.35:.8))); // the first rep teaches the most
      if(Math.abs(off)>WINDOW) return streak=0;
      total++;
      return ++streak;
    }
  };
}
