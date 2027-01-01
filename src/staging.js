// Works out how an object travels with the player: picked up in one place, put
// down in another, moving as far as the player has moved. playfield.js draws it.

import {MOVES} from "./moves.js";

const reach={
  squat:"low","wide-squat":"low","mini-squats":"low","knee-bends":"low",
  "pull-up":"high","wide-pull-up":"high","calf-raises":"high","sideways-bend":"side",
};
// One end of every route is where the move takes the player.
const routes={
  low:["hands to pile","hands to box","floor to table","floor to shelf"],
  high:["hands to shelf","shelf to pile","shelf to box","shelf to table"],
  side:["hands to pile","hands to box"],
};
export const ROUTES=[...new Set(Object.values(routes).flat())];
export const routesFor=move=>routes[reach[move]] ?? [];
export const routeOf=game=>routesFor(game.move).includes(game.route)?game.route:routesFor(game.move)[0];

const clamp=n=>Math.min(1,Math.max(0,n));

/** How far into the move the player is, 0 to 1, and which way they lean (-1 or 1). */
export function effort(move,{hip,shoulder,foot,hand},memory){
  const torso=Math.max(1,hip.y-shoulder.y);
  if(reach[move]==="side"){
    const lean=(shoulder.x-hip.x)/torso;
    return {amount:clamp(Math.abs(lean)/.27),way:lean<0?-1:1};
  }
  if(move==="calf-raises") return {amount:0,way:1}; // Too small to see. The detector's step drives it.
  if(reach[move]==="high") return {amount:clamp((shoulder.y-hand.y)/torso*1.3),way:1};
  const legs=(foot.y-hip.y)/torso;
  memory.legs=Math.max(memory.legs ?? 0,legs);
  return {amount:clamp((1-legs/memory.legs)/(/squat$/.test(move)?.28:.12)),way:1};
}

/** Tracks one game's objects. Call once a frame with points in stage units. */
export function createStaging(game,{still=false}={}){
  const [from,to]=routeOf(game).split(" to ");
  // Either the object is put down at the far end of the move, or it is picked up there.
  const dropsOnTheWay=from==="hands";
  const last=MOVES[game.move].steps.length-1;
  const memory={}, sides=[];
  let travel=0, way=1;
  return (points,out,count)=>{
    const {amount,way:leaning}=effort(game.move,points,memory);
    const reached=out.step>=last;
    if(amount>.2) way=leaning;
    const placed=Math.min(game.target,count+(dropsOnTheWay && reached && count<game.target?1:0));
    if(placed>sides.length) travel=0;
    while(placed>sides.length) sides.push(way);
    sides.length=placed;
    // The picture can trail the detector, so settle the side while the player is still leaning.
    if(dropsOnTheWay && reached && placed>count && amount>.2) sides[placed-1]=way;
    // With the far end reached and the object down, the next one waits for the return.
    const carrying=placed<game.target && !(dropsOnTheWay && reached);
    const goal=!carrying?0:dropsOnTheWay?amount*.92:reached?Math.max(.15,1-amount)*.92:0;
    travel=still?goal:travel+(goal-travel)*.3;
    return {from,to,sides:sides.slice(),carrying,travel,way,held:!dropsOnTheWay && reached,left:game.target-placed};
  };
}
