import {SPARE,createClock} from "./track.js";

// Time advances only on usable camera frames. The detector still owns hysteresis.
// Parts of one dodge: the warning starts, the prop is overhead, and it has gone.
// A recorded player needed up to a second to get down after the warning.
// In six beats: the warning on one, launch on three, overhead on four.
export const DODGE={warn:0.18,over:0.62,gone:0.86};
export const GREEN=0.25; // one beat to wait, three to go

/** Beats from one cue to the next, so that every cue lands on the music. */
export function cycleBeats({key,target,seconds},bpm=SPARE.bpm){
  if(key!=="dodge") return 4;
  // Leave one spare dodge before time runs out. Never quicker than a player can get down.
  return seconds/(target+1)>=6*60/bpm?6:5;
}

export function createRound(game,clock=createClock()) {
  const {key,target,seconds} = game;
  let elapsed=0, last=null, score=0, previous=0, dodged=-1, lastDuck=-1, grace=5;
  let origin=null, place=0;
  const cycle=cycleBeats(game,clock.bpm);
  return (out,now)=>{
    const ready=out.visible && !out.calibrating;
    const dt=ready && last!==null ? Math.min((now-last)/1000,0.2) : 0;
    last=ready ? now : null;
    // A stuck player gets a few seconds to act on the tip. Timed games keep their beat.
    const wait=out.stuck && !["beat","dodge"].includes(key) ? Math.min(grace,dt) : 0;
    grace-=wait;
    elapsed+=dt-wait;
    if(ready){
      // The cues wait for a lost player, then come back in on a beat.
      const beat=clock.beats(now);
      if(origin===null || beat-origin-place>.5+dt*clock.bpm/60) origin=Math.ceil(beat-place-.05);
      place=Math.max(0,beat-origin);
    }
    const phase=(place%cycle)/cycle, turn=Math.floor(place/cycle);
    const green=phase>=GREEN;
    const delta=Math.max(0,out.progress-previous);
    previous=out.progress;
    if(ready) {
      switch(key){
        case "beat":
          if(green && out.counted) score++;
          break;
        case "dodge":
          // Down at any time while it passes is a dodge. Stand up again to arm the next one.
          if(out.step && out.progress>lastDuck && phase>=DODGE.over && phase<DODGE.gone && dodged!==turn){
            score++;
            lastDuck=out.progress;
            dodged=turn;
          }
          break;
        case "balance":
          score=out.holding ? score+dt : 0;
          break;
        case "charge":
          score=Math.max(0,score-dt*0.15)+(out.counted?1.35:0);
          break;
        default:
          score+=delta;
      }
    }
    const won=score>=target-0.00001;
    return {ready,phase,green,won,done:won || elapsed>=seconds,
      progress:Math.min(1,score/target),left:Math.max(0,seconds-elapsed),elapsed};
  };
}
