import test from "node:test";
import assert from "node:assert/strict";
import {createGuide,directions} from "../src/guidance.js";
import {createMoveDetector} from "../src/detectors.js";
import {MOVES} from "../src/moves.js";

const squat={move:"squat",key:"launch"};
const active=elapsed=>({elapsed,ready:true,progress:0});
const idle={side:0,step:0};

test("a stalled squat interrupts once, repeats sparingly and follows confirmed steps",()=>{
  const guide=createGuide(squat);
  const detector=createMoveDetector(MOVES.squat);
  const tick=(time,knee)=>guide(detector.update({missing:new Set(),knee:()=>knee},time),
    active(time/1000),true,time).say;
  assert.equal(tick(0,175),undefined);
  assert.equal(tick(1999,175),undefined);
  assert.equal(tick(2000,175),"Squat down");
  assert.equal(tick(4999,175),undefined);
  assert.equal(tick(5000,175),"Squat down");
  assert.equal(tick(5100,90),undefined);
  assert.equal(tick(5200,90),"Stand up");
  tick(6000,175);
  assert.equal(tick(6100,175),"Squat down");
  assert.deepEqual(guide(idle,{done:true},true,6200),{});
  assert.equal(createGuide(squat)(idle,active(0),true,6400).say,undefined);
});

test("normal reps and continuous holds never interrupt",()=>{
  const reps=createGuide(squat);
  const hold=createGuide({move:"posture",key:"balance"});
  for(let i=0;i<8;i++){
    assert.equal(reps({...idle,step:i%2},active(i),true,i*1000).say,undefined);
    assert.equal(hold({...idle,holding:true},active(i),true,i*1000).say,undefined);
  }
});

test("brief losses are ignored and sustained losses give framing instructions",()=>{
  const guide=createGuide(squat);
  const paused={ready:false,elapsed:0};
  assert.equal(guide(idle,paused,false,0).say,undefined);
  assert.equal(guide(idle,active(0),true,500).say,undefined);
  guide(idle,paused,false,1000);
  assert.equal(guide(idle,paused,false,2500).say,"Step into view");
  assert.equal(guide(idle,active(0),true,3000).say,"Squat down");
});

test("timed games use the scoring window and the correct limb",()=>{
  const game={move:"march-on-the-spot",key:"beat"};
  const guide=createGuide(game);
  guide(idle,active(0),true,0);
  const out={side:1,step:1};
  assert.equal(guide(out,active(3),true,3000).say,"Wait for green");
  const next=guide(out,{...active(4),green:true},true,4000);
  assert.equal(next.say,"Right foot down");
  assert.ok(directions(game).includes(next.say));
});
