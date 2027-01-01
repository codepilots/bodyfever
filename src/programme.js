// Plans a whole show: which editions it has, and the order of the games in each. No DOM.
import {NEWS_FEEDS,newsFeed} from "./news-feeds.js";

export const LENGTHS={
  quick:{games:3,about:"Three games and a boss"},
  standard:{games:5,about:"Five games and a boss"},
  long:{games:5,about:"Three editions, three bosses",feeds:["science","sport","culture"]},
};
export const BREATHER=25; // seconds between editions
const SHORT={mixed:"News",current:"News",trending:"Trending",science:"Science",sport:"Sport",culture:"Culture"};
export const shortName=feed=>SHORT[newsFeed(feed)];

/** What to ask the server for, in order. A replay is always the one show that was picked. */
export function editionsFor({length,feed,replay}) {
  if(replay) return [{feed:replay.feed,day:replay.day}];
  return (LENGTHS[length]?.feeds ?? [feed]).map(feed=>({feed}));
}

export const dayLabel=day=>new Date(day+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",timeZone:"UTC"});
export const replayLabel=({day,feed})=>dayLabel(day)+" · "+NEWS_FEEDS[newsFeed(feed)];

// Roughly which part of the body each game keeps busy. Anything not listed is legs.
const arms=new Set(["biceps-curls","shoulder-rolls","pull-up","wide-pull-up","chest-stretch","upper-back-stretch","wall-press-up","punch"]);
const middle=new Set(["sideways-bend","upper-body-twist","neck-rotation","neck-stretch","posture","head-shoulders-knees-toes"]);
const region=({move})=>arms.has(move)?"arms":middle.has(move)?"middle":"legs";
const gentle=new Set(["march-on-the-spot","heel-digs","shoulder-rolls","biceps-curls","upper-body-twist","neck-rotation",
  "neck-stretch","posture","chest-stretch","upper-back-stretch","sideways-walking"]);
// From the best way to finish to the least.
const closers=["chest-stretch","upper-back-stretch","neck-stretch","sideways-bend","upper-body-twist","neck-rotation","posture"];

const orders=list=>list.length<2?[list]:list.flatMap((first,i)=>orders(list.filter((_,j)=>j!==i)).map(rest=>[first,...rest]));

/** Start gently and keep moving to a different part of the body, staying near the newsroom's own order. */
export function arrange(items) {
  const cost=order=>order.reduce((sum,item,i)=>sum+Math.abs(i-items.indexOf(item))+
    (i && region(item.game)===region(order[i-1].game)?20:0),gentle.has(order[0]?.game.move)?0:10);
  return orders(items).map(order=>[cost(order),order]).reduce((best,next)=>next[0]<best[0]?next:best)[1];
}

/**
 * One edition's running order, from its games and scripts in the server's order.
 * `used` remembers stories already told in this show, so no edition repeats one.
 * A `closing` edition ends with a stretch after the boss, if it has one.
 */
export function runningOrder(items,{games=5,used=new Set(),closing=false,live=true}={}) {
  // Generic games have no story, so they may come round again.
  const story=({game})=>live || game.from?game.topic:null;
  const fresh=items.filter(item=>item.game.key!=="boss" && !used.has(story(item))).slice(0,games);
  for(const item of fresh) if(story(item)) used.add(story(item));
  if(!fresh.length) return [];
  const last=closing && fresh.length>2
    ?closers.map(move=>fresh.find(item=>item.game.move===move)).find(Boolean):undefined;
  const main=arrange(fresh.filter(item=>item!==last));
  return [
    ...main.map((item,i)=>({...item,number:i+1,of:main.length})),
    ...items.filter(item=>item.game.key==="boss"),
    ...(last?[{...last,closing:true}]:[]),
  ];
}

/** The best few moments of a long show, still in order, so the highlight reel stays short. */
export function highlights(scenes,most=5) {
  if(scenes.length<=most) return scenes;
  const picked=new Set([...scenes].sort((a,b)=>Number(Boolean(b.won))-Number(Boolean(a.won))).slice(0,most));
  return scenes.filter(scene=>picked.has(scene));
}
