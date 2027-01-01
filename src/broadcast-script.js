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
