import {MOVES} from "./moves.js";

/** The player's reps per round, or 0 to keep the numbers the show picked. */
export function repsChoice(value){
  const reps=Number(value);
  return [2,3,4,5].includes(reps)?reps:0;
}
// Extra reps get extra time, up to the 15 seconds a microgame may last.
const withReps=(game,reps)=>reps
  ?{...game,target:reps,seconds:Math.min(15,game.seconds+3*Math.max(0,reps-game.target))}:game;

// The server and browser share the same running order, including both boss moves.
export function lineup(show) {
  const spare=["march-on-the-spot","biceps-curls","shoulder-rolls","calf-raises",
    "mini-squats","sideways-bend","knee-lifts"].filter(id=>!show.games.some(g=>g.move===id));
  return [...show.games,...spare.slice(0,2).map((move,i)=>({
    key:"boss",title:"Stop the press",backdrop:show.press,seconds:7,
    speed:3,move,target:2,topic:"Boss • "+(i+1)+"/2",goal:"Jam the headline machine",
    success:i?"Press stopped!":"One gear left!",failure:"The printer eats your lunch."
  }))].map(game=>withReps(game,repsChoice(show.reps)))
    .map(game=>MOVES[game.move].seconds>game.seconds?{...game,seconds:MOVES[game.move].seconds}:game);
}

const actions={
  squat:"Squat down and stand up", "mini-squats":"Dip and stand up",
  "wide-squat":"Feet wide. Squat and rise", "calf-raises":"Rise onto tiptoes and lower",
  "knee-bends":"Bend your knees and stand", "knee-lifts":"Lift and lower alternate knees",
  "biceps-curls":"Curl and lower alternate arms", "shoulder-rolls":"Lift and lower your shoulders",
  "pull-up":"Reach up and pull down", "wide-pull-up":"Reach wide and pull down",
  "march-on-the-spot":"Lift and drop alternate feet", "heel-digs":"Tap each heel forward and bring it back",
  "sideways-bend":"Lean to each side and return to the middle",
  "upper-body-twist":"Twist your shoulders to each side and face front",
  "neck-rotation":"Look left, then right",
  "sideways-walking":"Shuffle side to side", "simple-grapevine":"Cross your feet, then step apart",
  "chest-stretch":"Open both arms wide and straighten them", "upper-back-stretch":"Hold hands together out front",
  posture:"Stand tall",
  "head-shoulders-knees-toes":"Touch your head, shoulders, knees and toes. Bend your knees if you like",
  "punch":"Punch forward with each arm in turn",
  "sideways-leg-lift":"Kick each leg out to the side", "one-leg-stand":"Stand on one foot",
  "neck-stretch":"Tip your ear to your shoulder", "wall-press-up":"Push both hands away from your chest"
};
export function instruction(game) {
  if(game.key==="dodge") return "Duck, hold for the flash, then stand up.";
  const move=MOVES[game.move];
  const sequence=[...(move.first?[move.first.say]:[]),...move.say];
  const sides=move.sides?["left","right"]:["left"];
  const action=actions[game.move] ?? sides.flatMap(side=>
    sequence.map(step=>step.replace("{side}",side).toLowerCase())
  ).join(", then ");
  const timing=game.key==="beat"?" Hold when asked, then finish on the next cue.":
    game.key==="charge"?" Keep moving to charge the battery.":move.hold?" Hold until the target.":"";
  return action[0].toUpperCase()+action.slice(1)+"."+timing;
}

export function exerciseName({move}){
  const name=move.replaceAll("-"," ");
  return name[0].toUpperCase()+name.slice(1);
}

export function announcement(game){
  const name=exerciseName(game);
  const unit=MOVES[game.move].hold?"seconds":
    game.move==="march-on-the-spot"?"steps":game.key==="dodge"?"dodges":game.key==="charge"?"bars":"reps";
  const amount=game.target+" "+unit;
  return (game.key==="boss"?"Boss! ":"")+name+". "+amount+". "+instruction(game);
}

// Fictional prompts address the player. The sourced sentence stays intact.
const stories={
  launch:["Launch that headline into orbit!", "Headline in orbit!", "Grounded by gravity."],
  press:["Print the front page!", "Hot off the press!", "Paper jam!"],
  dodge:["Dodge the press cameras!", "No photos today!", "You're on the front page!"],
  inflate:["Blow up the headline balloon!", "A sky-high story!", "There goes the air."],
  smash:["Break this story through the wall!", "Breaking news!", "The wall wins."],
  reel:["Reel in that headline!", "What a scoop!", "The story got away."],
  freeze:["Freeze the news clock!", "Time stands still!", "The story thawed."],
  balance:["Balance the editor’s crown!", "Crowned editor!", "The crown rolls away."],
  beat:["Give this story a beat!", "Right on beat!", "The drummer got lost."],
  race:["Beat the snail to the newsroom!", "First with the news!", "Scooped by a snail!"],
  charge:["Power the newsroom!", "We're live!", "Lights out!"],
  carry:["Deliver the morning edition!", "Special delivery!", "Lost in the post!"],
  stack:["Stack the morning edition!", "A towering story!", "Timber!"],
  twist:["Wring that story dry!", "Squeezed dry!", "Still soggy."],
  step:["Step up to the story!", "Reached the top!", "One step short."],
  wave:["Ride the wave to the top!", "Surf's up!", "Wiped out!"],
  kick:["Boot that story out of here!", "Straight off the page!", "Fresh air kick!"],
  flamingo:["Flamingo time! Keep the story dry!", "Dry as toast!", "Splashdown!"],
  eavesdrop:["Tilt in and catch the gossip!", "You heard it first!", "The line went dead."],
  shove:["Shove that giant story off stage!", "Cleared the desk!", "Still in the way."],
  singalong:["Head to toes with that story!", "Word perfect!", "Lost the tune."],
  punch:["Punch that headline into shape!", "Knockout news!", "Saved by the bell."],
  boss:["Stop the headline machine!", "Gear stopped!", "The press rolls on!"]
};

// Topic matches give the same mechanic a different joke on different days.
const specials=[
  ["launch",/\b(grapes?|fruit|berries)\b/i,["Send the fruit into orbit!", "Fruit in space!", "Fruit salad on the runway!"]],
  ["beat",/\b(pop group|band|dance|music|song|steps)\b/i,["Join the band and keep the beat!", "Encore!", "The band missed the bus!"]],
  ["stack",/\b(dickens|writer|novel|book|author)\b/i,["Stack a pancake per chapter!", "A bestseller!", "A sticky ending!"]],
  ["freeze",/\b(midnight|new year|countdown)\b/i,["Freeze the clock before midnight!", "Midnight can wait!", "Too late. Happy New Year!"]],
  ["charge",/\b(paris|fashion|runway)\b/i,["Light up the catwalk!", "The runway is glowing!", "Fashion blackout!"]]
];

export function bulletin(game,summary=""){
  const special=specials.find(([key,pattern])=>key===game.key && pattern.test(summary));
  // The director writes its own lines. The rest are for a show made without Gemini.
  const [challenge,success,failure]=game.lines ?? special?.[2] ?? stories[game.key];
  const finish=MOVES[game.move].hold?"Relax. ":game.key==="dodge"?"Stand up. ":"";
  const win=finish+success, miss=finish+failure;
  const text=[summary,challenge,announcement(game)].filter(Boolean).join(" ");
  return {text,challenge,win,miss};
}
