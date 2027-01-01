// Time advances only on usable camera frames. The detector still owns hysteresis.
export function createRound(game) {
  const {key,target,seconds,speed} = game;
  let elapsed=0, last=null, score=0, previous=0, flash=0, lastDuck=-1, grace=5;
  return (out,now)=>{
    const ready=out.visible && !out.calibrating;
    const dt=ready && last!==null ? Math.min((now-last)/1000,0.2) : 0;
    last=ready ? now : null;
    // A stuck player gets a few seconds to act on the tip. Timed games keep their beat.
    const wait=out.stuck && !["beat","dodge"].includes(key) ? Math.min(grace,dt) : 0;
    grace-=wait;
    elapsed+=dt-wait;
    const cycle=2.6-speed*0.2;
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
          // One exposure per cycle. Return upright to arm the next exposure.
          if(elapsed>=flash*cycle+cycle*0.75){
            if(out.step && out.progress>lastDuck) { score++; lastDuck=out.progress; }
            flash++;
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
