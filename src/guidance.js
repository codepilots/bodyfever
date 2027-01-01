import {MOVES} from "./moves.js";

const REPEAT=3000;
const framing=["Step into view","Step back","Stand still"];

// Practice and daily play use the same movement instructions.
function phrase(step,side){
  const words=step.replace("{side}",side?"right":"left").toLowerCase();
  return words[0].toUpperCase()+words.slice(1);
}

export function stepDirections(game){
  const move=MOVES[game.move];
  const cues=game.key==="dodge"
    ? ["Stand up","Duck","Hold"]
    : move.say.flatMap(step=>[phrase(step,0),phrase(step,1)]);
  if(move.first) cues.push(phrase(move.first.say));
  if(game.key==="beat" || move.hold) cues.push("Hold");
  return [...new Set(cues)];
}

export function directions(game){
  const ready=MOVES[game.move].ready;
  return [...new Set([...framing,...(ready?[phrase(ready)]:[]),...stepDirections(game)])];
}

export function movementCue(move,out){
  if(out.calibrating) return phrase(move.ready ?? "Stand still");
  if(out.holding) return "Hold";
  if(out.needsFirst && move.first) return phrase(move.first.say);
  return phrase(move.say[out.step],out.side);
}

function direction(game,out,s,found){
  const move=MOVES[game.move];
  if(!s.ready){
    if(!found) return framing[0];
    if(out.visible===false) return framing[1];
    return out.calibrating?movementCue(move,out):framing[1];
  }
  if(game.key==="dodge"){
    if(s.phase<.32 || s.phase>.77) return "Stand up";
    return out.step>0?"Hold":"Duck";
  }
  // Leave time to react before the scoring window closes.
  if(game.key==="beat" && out.step===move.say.length-1 && (!s.green || s.phase>.8)) return "Hold";
  return movementCue(move,out);
}

// Speak each transition once. Give the player time to respond before repeating.
export function createGuide(game){
  let lostAt, last="", spokenAt=0;
  return (out,s,found,now)=>{
    if(s.done) return {};
    const cue=direction(game,out,s,found);
    if(!s.ready){
      lostAt??=now;
      if(now-lostAt<1500) return {cue};
    } else lostAt=undefined;
    if(cue===last && (out.holding || now-spokenAt<REPEAT)) return {cue};
    last=cue;
    spokenAt=now;
    return {cue,say:cue};
  };
}
