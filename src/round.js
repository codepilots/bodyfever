// Time advances only on usable camera frames. The detector still owns hysteresis.
// Parts of one dodge: the warning starts, the prop is overhead, and it has gone.
// A recorded player needed up to a second to get down after the warning.
export const DODGE={warn:0.25,over:0.65,gone:0.86};

/** Seconds from one cue to the next. */
export function cycleTime({key,target,seconds,speed}){
  if(key!=="dodge") return 2.6-speed*0.2;
  // Always leave one spare dodge before time runs out.
  return Math.max(2.2,Math.min(3.2-speed*0.2,seconds/(target+1)));
}

export function createRound(game) {
  const {key,target,seconds} = game;
  let elapsed=0, last=null, score=0, previous=0, dodged=-1, lastDuck=-1, grace=5;
  const cycle=cycleTime(game);
  return (out,now)=>{
    const ready=out.visible && !out.calibrating;
    const dt=ready && last!==null ? Math.min((now-last)/1000,0.2) : 0;
    last=ready ? now : null;
    // A stuck player gets a few seconds to act on the tip. Timed games keep their beat.
    const wait=out.stuck && !["beat","dodge"].includes(key) ? Math.min(grace,dt) : 0;
    grace-=wait;
    elapsed+=dt-wait;
    const phase=(elapsed%cycle)/cycle;
    const green=phase>=0.35;
    const delta=Math.max(0,out.progress-previous);
    previous=out.progress;
    if(ready) {
      switch(key){
        case "beat":
          if(green && out.counted) score++;
          break;
        case "dodge":
          // Down at any time while it passes is a dodge. Stand up again to arm the next one.
          if(out.step && out.progress>lastDuck && phase>=DODGE.over && phase<DODGE.gone && dodged!==Math.floor(elapsed/cycle)){
            score++;
            lastDuck=out.progress;
            dodged=Math.floor(elapsed/cycle);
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
