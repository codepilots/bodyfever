import {MOVES} from "./moves.js";

const STALL=2; // seconds of usable frames without a new step
const REPEAT=3000;
const framing=["Step into view","Step back","Stand still"];

function phrase(step,side){
  const words=step.replace("{side}",side?"RIGHT":"LEFT").toLowerCase();
  return words[0].toUpperCase()+words.slice(1);
}

// Only the fixed cues used by this edition can be synthesized.
export function stepDirections(game){
  const steps=MOVES[game.move].say;
  const cues=steps.flatMap(step=>[phrase(step,0),phrase(step,1)]);
  if(game.key==="beat") cues.push("Wait for green");
  if(game.key==="dodge") cues.push("Duck","Stand up");
  if(MOVES[game.move].hold) cues.push("Hold it");
  return [...new Set(cues)];
}

export function directions(game){ return [...framing,...stepDirections(game)]; }

function direction(game,out,s,found){
  if(!s.ready) return out.calibrating?framing[2]:found?framing[1]:framing[0];
  if(out.holding) return "Hold it";
  if(game.key==="dodge") return s.phase<.32 || s.phase>.77?"Stand up":"Duck";
  const steps=MOVES[game.move].say;
  if(game.key==="beat" && !s.green && out.step===steps.length-1) return "Wait for green";
  return phrase(steps[out.step],out.side);
}

// Once a player needs help, keep guiding through the round. Starting a new
// round creates a fresh guide, so news never competes with a movement cue.
export function createGuide(game){
  let guided=false, previous, changedAt=0, lostAt, last="", spokenAt=0, score=0, scoredAt=0;
  return (out,s,found,now)=>{
    if(s.done) return {};
    const cue=direction(game,out,s,found);
    if(!s.ready){
      lostAt??=now;
      if(now-lostAt<1500) return {};
      guided=true;
    } else {
      lostAt=undefined;
      const step=out.side+":"+out.step;
      if(step!==previous || out.counted || out.holding) changedAt=s.elapsed;
      previous=step;
      // A mistimed rep advances the detector without advancing these games.
      if(s.progress>score) scoredAt=s.elapsed;
      score=s.progress;
      const mistimed=["beat","dodge"].includes(game.key) && s.elapsed-scoredAt>=3;
      if(s.elapsed-changedAt>=STALL || mistimed) guided=true;
    }
    if(!guided) return s.elapsed-changedAt>=.75?{warm:cue}:{};
    if(cue===last && now-spokenAt<REPEAT) return {guided};
    last=cue;
    spokenAt=now;
    return {guided,say:cue};
  };
}
