import {MOVES} from "./moves.js";

const REPEAT=3000;
const framing=["Step into view","Step back","Stand still"];

// The same short words drive both the banner and the voice.
const stepsByMove={
  "march-on-the-spot":["Lift {side}","Drop {side}"],
  "upper-back-stretch":["Hug a ball"],
  "wide-pull-up":["Reach wide","Pull down"],
  "pull-up":["Reach up","Pull down"],
  "wide-squat":["Feet wide","Squat down","Stand up"],
  "calf-raises":["Tiptoes","Heels down"],
  "biceps-curls":["Lower {side}","Curl {side}"],
  "heel-digs":["{side} heel out","Foot back"],
  "knee-lifts":["{side} knee up","Foot down"],
  "mini-squats":["Dip","Stand up"],
  "knee-bends":["Bend knees","Stand up"],
  "chest-stretch":["Arms wide"],
};

function phrase(step,side){
  const words=step.replace("{side}",side?"right":"left").toLowerCase();
  return words[0].toUpperCase()+words.slice(1);
}

function steps(game){
  return stepsByMove[game.move] ?? MOVES[game.move].say;
}

export function stepDirections(game){
  if(game.key==="dodge") return ["Stand up","Duck"];
  const cues=steps(game).flatMap(step=>[phrase(step,0),phrase(step,1)]);
  if(game.key==="beat" || MOVES[game.move].hold) cues.push("Hold");
  return [...new Set(cues)];
}

export function directions(game){ return [...framing,...stepDirections(game)]; }

function direction(game,out,s,found){
  if(!s.ready) return out.calibrating?framing[2]:found?framing[1]:framing[0];
  if(out.holding) return "Hold";
  if(game.key==="dodge") return s.phase<.32 || s.phase>.77?"Stand up":"Duck";
  const sequence=steps(game);
  // Leave time to react before the scoring window closes.
  if(game.key==="beat" && out.step===sequence.length-1 && (!s.green || s.phase>.8)) return "Hold";
  return phrase(sequence[out.step],out.side);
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
