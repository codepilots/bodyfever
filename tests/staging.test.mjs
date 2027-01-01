import test from "node:test";
import assert from "node:assert/strict";
import {createStaging,effort,routeOf,ROUTES,routesFor} from "../src/staging.js";
import recipes from "../data/minigames.json" with {type:"json"};

const body=(squat=0,lean=0,hands=0)=>({hip:{x:0,y:200+squat*60},shoulder:{x:lean,y:100+squat*60},foot:{x:0,y:340},hand:{x:0,y:200+squat*60-hands}});
const settle=(stage,points,out,count)=>{ let s; for(let i=0;i<40;i++) s=stage(points,out,count); return s; };

test("every stack and carry move has routes, and a bad route is replaced",()=>{
  for(const move of [...recipes.stack,...recipes.carry]) assert.ok(routesFor(move).length,move);
  for(const move of recipes.stack) assert.equal(routeOf({move}),"hands to pile");
  assert.equal(routeOf({move:"squat",route:"shelf to box"}),"hands to pile");
  assert.ok(ROUTES.includes("floor to table"));
});

test("a squat carries the object down to the pile, and standing brings the next one",()=>{
  const stage=createStaging({move:"squat",target:2});
  assert.ok(settle(stage,body(),{step:0},0).travel<.01);
  const half=settle(stage,body(.35),{step:0},0);
  assert.ok(half.travel>.2 && half.travel<.8,"it moves with the player");
  const down=settle(stage,body(.9),{step:1},0);
  assert.deepEqual([down.sides,down.carrying],[[1],false],"it lands at the bottom");
  const up=settle(stage,body(),{step:0},1);
  assert.deepEqual([up.sides,up.carrying],[[1],true]);
  assert.ok(up.travel<.01);
  const end=settle(stage,body(),{step:0},2);
  assert.deepEqual([end.sides.length,end.carrying,end.left],[2,false,0]);
});

test("picking up from the floor happens at the bottom, and standing lifts it",()=>{
  const stage=createStaging({move:"squat",route:"floor to table",target:2});
  assert.equal(settle(stage,body(),{step:0},0).held,false);
  const low=settle(stage,body(1),{step:1},0);
  assert.ok(low.held && low.travel<.3 && low.sides.length===0);
  assert.ok(settle(stage,body(.1),{step:1},0).travel>.5);
  assert.equal(settle(stage,body(),{step:0},1).sides.length,1);
});

test("leaning puts things on the side the player leans to",()=>{
  const stage=createStaging({move:"sideways-bend",target:2});
  settle(stage,body(),{step:0},0);
  settle(stage,body(0,-30),{step:1},0);
  settle(stage,body(),{step:0},1);
  settle(stage,body(0,30),{step:0},1);
  assert.deepEqual(settle(stage,body(0,30),{step:1},1).sides,[-1,1]);
});

test("reaching up is measured from the hands",()=>{
  assert.equal(effort("pull-up",body(0,0,0),{}).amount,0);
  assert.equal(effort("pull-up",body(0,0,200),{}).amount,1);
});
