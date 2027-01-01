import test from "node:test";
import assert from "node:assert/strict";
import {createGuide,directions} from "../src/guidance.js";
import {createMoveDetector} from "../src/detectors.js";
import {MOVES} from "../src/moves.js";

const squat={move:"squat",key:"launch"};
const active=elapsed=>({elapsed,ready:true,progress:0});
const idle={side:0,step:0};

test("a squat starts immediately, repeats sparingly and follows confirmed steps",()=>{
  const guide=createGuide(squat);
  const detector=createMoveDetector(MOVES.squat);
  const tick=(time,knee)=>guide(detector.update({missing:new Set(),knee:()=>knee},time),
    active(time/1000),true,time).say;
  assert.equal(tick(0,175),"Squat down");
  assert.equal(tick(1999,175),undefined);
  assert.equal(tick(2000,175),undefined);
  assert.equal(tick(2999,175),undefined);
  assert.equal(tick(3000,175),"Squat down");
  assert.equal(tick(5100,90),undefined);
  assert.equal(tick(5200,90),"Stand up");
  tick(6000,175);
  assert.equal(tick(6100,175),"Squat down");
  assert.deepEqual(guide(idle,{done:true},true,6200),{});
  assert.equal(createGuide(squat)(idle,active(0),true,6400).say,"Squat down");
});

test("normal reps speak every transition and steady holds stay quiet",()=>{
  const reps=createGuide(squat);
  const hold=createGuide({move:"posture",key:"balance"});
  for(let i=0;i<8;i++){
    assert.equal(reps({...idle,step:i%2},active(i),true,i*1000).say,i%2?"Stand up":"Squat down");
    assert.equal(hold({...idle,holding:true},active(i),true,i*1000).say,i===0?"Hold":undefined);
  }
});

test("brief losses are ignored and sustained losses give framing instructions",()=>{
  const guide=createGuide(squat);
  const paused={ready:false,elapsed:0};
  assert.equal(guide(idle,paused,false,0).say,undefined);
  assert.equal(guide(idle,active(0),true,500).say,"Squat down");
  guide(idle,paused,false,1000);
  assert.equal(guide(idle,paused,false,2500).say,"Step into view");
  assert.equal(guide(idle,active(0),true,3000).say,"Squat down");
});

test("timed games use the scoring window and the correct limb",()=>{
  const game={move:"knee-lifts",key:"beat"};
  const guide=createGuide(game);
  guide(idle,active(0),true,0);
  const out={side:1,step:1};
  assert.equal(guide(out,active(3),true,3000).say,"Hold");
  const next=guide(out,{...active(4),green:true},true,4000);
  assert.equal(next.say,"Drop right foot");
  assert.ok(directions(game).includes(next.say));
});

test("marching calls the first lift, holds only for timing, and switches sides",()=>{
  const game={move:"march-on-the-spot",key:"beat"};
  const guide=createGuide(game);
  const kneeUp={...idle,step:1};
  assert.equal(guide(idle,active(0),true,0).say,"Lift left");
  assert.equal(guide(kneeUp,{...active(.4),phase:.2,green:false},true,400).say,"Hold");
  assert.equal(guide(kneeUp,{...active(.5),phase:.25,green:false},true,500).say,undefined);
  assert.equal(guide(kneeUp,{...active(.8),phase:.4,green:true},true,800).say,"Drop left");
  assert.equal(guide({...idle,side:1,counted:true},active(1.2),true,1200).say,"Lift right");
  assert.equal(guide({...kneeUp,side:1},{...active(1.9),phase:.95,green:true},true,1900).say,"Hold");
  assert.equal(guide({...kneeUp,side:1},{...active(2.8),phase:.5,green:true},true,2800).say,"Drop right");
  for(const key of ["race","boss"]){
    const free=createGuide({...game,key});
    assert.equal(free(idle,active(0),true,0).say,"Lift left");
    assert.equal(free(kneeUp,active(.4),true,400).say,"Drop left");
    assert.equal(free({...idle,side:1},active(.8),true,800).say,"Lift right");
    assert.equal(free({...kneeUp,side:1},active(1.2),true,1200).say,"Drop right");
  }
});

import recipes from "../data/minigames.json" with {type:"json"};
import {announcement,exerciseName,lineup} from "../src/broadcast-script.js";

test("every playable combination announces its exercise and calls each step from the start",()=>{
  const games=Object.entries(recipes).flatMap(([key,moves])=>moves.map(move=>({key,move,target:2})));
  games.push(...lineup({games:[]}));
  for(const game of games){
    assert.ok(announcement(game).includes(exerciseName(game)));
    const allowed=directions(game);
    const move=MOVES[game.move];
    for(const side of [0,1]){
      for(let step=0;step<move.say.length;step++){
        const result=createGuide(game)({side,step},{...active(0),phase:.5,green:true},true,0);
        assert.ok(allowed.includes(result.say),game.move);
        assert.equal(result.say,result.cue);
        assert.doesNotMatch(result.say,/undefined|[{}]/);
      }
    }
  }
});

test("marching detector waits for the prompted leg and confirms both drops",()=>{
  const game={move:"march-on-the-spot",key:"race"};
  const guide=createGuide(game);
  const detector=createMoveDetector(MOVES[game.move]);
  let now=0;
  const tick=(left,right)=>{
    const out=detector.update({
      missing:new Set(),p:(name,side)=>({y:side?right:left}),torso:()=>1
    },now+=100);
    return {out,cue:guide(out,{...active(now/1000),ready:out.visible&&!out.calibrating},true,now).cue};
  };
  const pair=(left,right)=>{tick(left,right);return tick(left,right);};
  for(let i=0;i<5;i++) tick(.7,.7);
  assert.equal(pair(.7,.3).cue,"Lift left");
  assert.equal(pair(.3,.7).cue,"Drop left");
  const first=pair(.7,.7);
  assert.equal(first.out.progress,1);
  assert.equal(first.cue,"Lift right");
  assert.equal(pair(.3,.7).cue,"Lift right");
  assert.equal(pair(.7,.3).cue,"Drop right");
  const second=pair(.7,.7);
  assert.equal(second.out.progress,2);
  assert.equal(second.cue,"Lift left");
});

test("every practice and seated detector exposes all steps, setup, holds and framing cues",()=>{
  for(const [id,move] of Object.entries(MOVES)){
    const game={move:id,key:"practice",target:move.target};
    const available=directions(game);
    assert.equal(move.say.length,move.steps?.length ?? 1,id);
    for(const side of move.sides?[0,1]:[0]){
      for(let step=0;step<move.say.length;step++){
        const out={side,step};
        const {cue,say}=createGuide(game)(out,active(0),true,0);
        assert.ok(available.includes(cue),id);
        assert.equal(cue,say,id);
        assert.doesNotMatch(cue,/undefined|[{}]/,id);
      }
    }
    if(move.sides) assert.equal(move.alternate,true,id);
    if(move.first){
      const {cue}=createGuide(game)({...idle,needsFirst:true},active(0),true,0);
      assert.equal(cue.toUpperCase(),move.first.say,id);
      assert.ok(available.includes(cue),id);
    }
    if(move.hold){
      const {cue}=createGuide(game)({...idle,holding:true},active(0),true,0);
      assert.equal(cue,"Hold",id);
      assert.ok(available.includes(cue),id);
    }
    if(move.base){
      const {cue}=createGuide(game)({...idle,calibrating:true},{ready:false},true,0);
      assert.equal(cue.toUpperCase(),move.ready ?? "STAND STILL",id);
      assert.ok(available.includes(cue),id);
    }
    assert.doesNotMatch(announcement(game),/undefined|[{}]/,id);
  }
});

test("camera dodge gives the full stand, duck, hold, stand sequence",()=>{
  for(const move of recipes.dodge){
    const game={move,key:"dodge"};
    const guide=createGuide(game);
    const at=(step,phase,now)=>guide({step,side:0},{...active(now/1000),phase},true,now).say;
    assert.equal(at(0,.1,100),"Stand up");
    assert.equal(at(0,.4,900),"Duck");
    assert.equal(at(1,.6,1300),"Hold");
    assert.equal(at(1,.8,1700),undefined,"keep holding until it has gone");
    assert.equal(at(1,.9,2000),"Stand up");
    assert.ok(directions(game).includes("Hold"));
  }
});

test("both biceps curl detectors wait for the arm to lower before switching",()=>{
  for(const id of ["biceps-curls","seated-biceps-curls"]){
    const game={move:id,key:"inflate"};
    const detector=createMoveDetector(MOVES[id]);
    const guide=createGuide(game);
    let now=0;
    const tick=(left,right)=>{
      const pose={missing:new Set(),elbow:s=>s?right:left,armRaise:()=>0,armAngle:()=>0};
      const out=detector.update(pose,now+=100);
      return {out,cue:guide(out,active(now/1000),true,now).cue};
    };
    const pair=(left,right)=>{tick(left,right);return tick(left,right);};
    assert.equal(pair(175,175).cue,"Curl left arm");
    assert.equal(pair(175,45).out.progress,0);
    const flex=pair(45,175);
    assert.equal(flex.cue,"Lower left arm");
    assert.equal(flex.out.progress,0);
    const lower=pair(175,175);
    assert.equal(lower.cue,"Curl right arm");
    assert.equal(lower.out.progress,1);
    assert.equal(pair(175,45).cue,"Lower right arm");
    assert.equal(pair(175,175).out.progress,2);
  }
});
