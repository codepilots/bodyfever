import test from "node:test";
import assert from "node:assert/strict";
import {createRound,DODGE} from "../src/round.js";
import rules from "../data/mechanics.json" with {type:"json"};

const round=key=>createRound({key,target:2,speed:2,seconds:9});
const frame={visible:true,progress:0};
test("the camera can disappear without consuming the clock",()=>{
  const update=round("race");
  update(frame,0);
  update({...frame,visible:false},100);
  assert.equal(update(frame,50000).left,9);
  assert.equal(update({...frame,calibrating:true},51000).left,9);
});
test("all rules can win and time out",()=>{
  for(const key of [...Object.keys(rules),"boss"]){
    for(const active of [true,false]){
      const update=round(key);
      let s;
      for(let i=0;i<110 && !s?.done;i++){
        const reps=active?Math.floor(i/12):0;
        s=update({...frame,holding:active,step:active && i%22>=8?1:0,
          progress:reps,counted:active && i>0 && i%12===0},i*100);
      }
      assert.ok(s.done,key);
      assert.equal(s.won,active,key);
    }
  }
});
test("beat ignores early reps and balance resets on a wobble",()=>{
  assert.equal(round("beat")({...frame,counted:true},0).progress,0);
  const update=round("balance");
  update(frame,0);
  assert.ok(update({...frame,holding:true},100).progress>0);
  assert.equal(update(frame,200).progress,0);
});

/** Play a dodge round with someone who gets down `delay` seconds after the warning, for `stay` seconds. */
function ducking(delay,stay=0.8,game={}){
  const g={key:"dodge",target:2,speed:2,seconds:9,...game};
  const update=createRound(g);
  let s={phase:0}, warned=null, was=0, progress=0, step=0;
  for(let now=0;!s.done && now<20000;now+=33){
    if(s.phase>=DODGE.warn && was<DODGE.warn) warned=now;
    was=s.phase;
    const down=warned!==null && now>=warned+delay*1000 && now<warned+(delay+stay)*1000;
    if(step && !down) progress++;
    step=down?1:0;
    s=update({visible:true,step,progress},now);
  }
  return s.won;
}
test("dodge forgives slow and quick reactions, but not standing still",()=>{
  for(const speed of [1,2,3]){
    for(const delay of [0.5,0.8,1,1.2]) assert.ok(ducking(delay,0.8,{speed}),delay+" s at speed "+speed);
    assert.equal(ducking(99,0.8,{speed}),false);
    assert.equal(ducking(0.1,0.3,{speed}),false,"up again before it arrives");
  }
  assert.ok(ducking(0.8,0.8,{target:5,seconds:15}));
});
test("staying down dodges only once",()=>{
  const update=createRound({key:"dodge",target:2,speed:2,seconds:9});
  let s;
  for(let now=0;now<9500;now+=33) s=update({visible:true,step:1,progress:0},now);
  assert.equal(s.progress,.5);
});
