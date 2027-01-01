import test from "node:test";
import assert from "node:assert/strict";
import {createRound} from "../src/round.js";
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
