// The server and browser share the same running order, including both boss moves.
export function lineup(show) {
  const spare=["march-on-the-spot","biceps-curls","shoulder-rolls","calf-raises",
    "mini-squats","sideways-bend","knee-lifts"].filter(id=>!show.games.some(g=>g.move===id));
  return [...show.games,...spare.slice(0,2).map((move,i)=>({
    key:"boss",title:"Stop the press",actor:{icon:"📰"},seconds:7,
    speed:3,move,target:2,topic:"Boss • "+(i+1)+"/2",goal:"Jam the headline machine",
    success:i?"Press stopped!":"One gear left!",failure:"The printer eats your lunch."
  }))];
}

const actions={
  squat:"Squat down and stand up", "mini-squats":"Dip and stand up",
  "wide-squat":"Feet wide. Squat and rise", "calf-raises":"Rise onto tiptoes and lower",
  "knee-bends":"Bend your knees and stand", "knee-lifts":"Lift alternating knees",
  "biceps-curls":"Curl your arms", "shoulder-rolls":"Lift and lower your shoulders",
  "pull-up":"Reach up and pull down", "wide-pull-up":"Reach wide and pull down",
  "march-on-the-spot":"March in place", "heel-digs":"Tap alternating heels forward",
  "sideways-bend":"Lean sideways and return upright",
  "chest-stretch":"Hold both arms wide", "upper-back-stretch":"Hold hands together out front",
  posture:"Stand tall"
};
export function instruction(game) {
  if(game.key==="dodge") return `Duck for each flash. Stand between flashes. Dodge ${game.target} times!`;
  const hold=["freeze","balance"].includes(game.key);
  const goal=hold?`for ${game.target} seconds`:game.target===2?"twice":"three times";
  return (game.key==="boss"?"Boss! ":"")+actions[game.move]+" "+goal+
    (game.key==="beat"?". Finish on green!":"!");
}

export function exerciseName({move}){
  const name=move.replaceAll("-"," ");
  return name[0].toUpperCase()+name.slice(1);
}

export function announcement(game){
  const name=exerciseName(game);
  const unit=["freeze","balance"].includes(game.key)?"seconds":
    game.move==="march-on-the-spot"?"steps":game.key==="dodge"?"dodges":"reps";
  const amount=game.target+" "+unit;
  return (game.key==="boss"?"Boss! ":"")+name+". "+amount+".";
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
  stack:["Stack the morning edition!", "A towering story!", "Mind the syrup!"],
  boss:["Stop the headline machine!", "Gear stopped!", "The press rolls on!"]
};

// Topic matches give the same mechanic a different joke on different days.
const specials=[
  ["launch",/\b(grapes?|fruit|berries)\b/i,["Send the fruit into orbit!", "Fruit in space!", "Fruit salad on the runway!"],"🍇"],
  ["beat",/\b(pop group|band|dance|music|song|steps)\b/i,["Join the band and keep the beat!", "Encore!", "The band missed the bus!"]],
  ["stack",/\b(dickens|writer|novel|book|author)\b/i,["Stack a pancake per chapter!", "A bestseller!", "A sticky ending!"]],
  ["freeze",/\b(midnight|new year|countdown)\b/i,["Freeze the clock before midnight!", "Midnight can wait!", "Too late. Happy New Year!"]],
  ["charge",/\b(paris|fashion|runway)\b/i,["Light up the catwalk!", "The runway is glowing!", "Fashion blackout!"]]
];

export function bulletin(game,summary=""){
  const special=specials.find(([key,pattern])=>key===game.key && pattern.test(summary));
  const [challenge,win,miss]=special?.[2] ?? stories[game.key];
  const text=[summary,challenge,announcement(game)].filter(Boolean).join(" ");
  return {text,challenge,win,miss,icon:special?.[3]};
}
