import test from "node:test";
import assert from "node:assert/strict";
import {arrange,editionsFor,highlights,runningOrder} from "../src/programme.js";
import {programme,narrate} from "../api/daily.js";
import {lineup} from "../src/broadcast-script.js";

const item=(move,topic=move,key="launch")=>({game:{key,move,topic},script:{text:move}});
const bosses=[item("punch","Boss","boss"),item("squat","Boss","boss")];
const moves=list=>list.map(i=>i.game.move);

test("each length asks for the right editions, and a replay is always one",()=>{
  assert.deepEqual(editionsFor({length:"standard",feed:"trending"}),[{feed:"trending"}]);
  assert.deepEqual(editionsFor({length:"long",feed:"trending"}).map(e=>e.feed),["science","sport","culture"]);
  assert.deepEqual(editionsFor({length:"long",feed:"mixed",replay:{day:"2026-12-31",feed:"sport"}}),[{day:"2026-12-31",feed:"sport"}]);
});

test("games start gently and change body part where they can",()=>{
  const order=moves(arrange(["squat","wide-squat","biceps-curls","pull-up","posture"].map(m=>item(m))));
  const part={squat:"legs","wide-squat":"legs","biceps-curls":"arms","pull-up":"arms",posture:"middle"};
  assert.ok(["biceps-curls","posture"].includes(order[0]));
  assert.ok(order.every((m,i)=>!i || part[m]!==part[order[i-1]]),order.join());
  assert.equal(new Set(order).size,5);
});

test("quick shows keep the lead stories and every show ends with its boss",()=>{
  const items=[...["squat","punch","posture","knee-lifts","pull-up"].map(m=>item(m)),...bosses];
  const quick=runningOrder(items,{games:3});
  assert.deepEqual(new Set(moves(quick.slice(0,3))),new Set(["squat","punch","posture"]));
  assert.deepEqual(quick.slice(3),bosses);
  assert.deepEqual(quick.slice(0,3).map(i=>[i.number,i.of]),[[1,3],[2,3],[3,3]]);
});

test("a long show never repeats a story and closes on a stretch",()=>{
  const used=new Set();
  const a=runningOrder([item("squat","Comet"),item("punch","Robot"),...bosses],{used});
  const b=runningOrder([item("knee-lifts","Comet"),item("posture","Cup"),item("chest-stretch","Film"),item("pull-up","Song"),...bosses],{used,closing:true});
  assert.equal(a.length,4);
  assert.ok(!b.some(i=>i.game.topic==="Comet"));
  assert.equal(b.at(-1).game.move,"chest-stretch");
  assert.equal(b.at(-1).closing,true);
  assert.deepEqual(b.slice(-3,-1),bosses);
  assert.deepEqual(runningOrder([item("squat","Comet"),...bosses],{used}),[]);
});

test("without news, a long show still has three different editions",async()=>{
  const used=new Set(), sizes=[], firsts=[];
  for(const feed of ["science","sport","culture"]){
    const show=await narrate(await programme("2027-01-01",undefined,{feed}));
    firsts.push(show.games.map(g=>g.key).join());
    sizes.push(runningOrder(lineup(show).map((game,i)=>({game,script:show.narration[i]})),{used,live:false}).length);
  }
  assert.deepEqual(sizes,[7,7,7]);
  assert.equal(new Set(firsts).size,3);
});

test("a long show's reel keeps five scenes in order, wins first",()=>{
  const scenes=Array.from({length:12},(_,n)=>({n,won:n>7}));
  assert.deepEqual(highlights(scenes).map(s=>s.n),[0,8,9,10,11]);
  assert.equal(highlights(scenes.slice(0,4)).length,4);
});
