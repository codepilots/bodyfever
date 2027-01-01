import test from "node:test";
import assert from "node:assert/strict";
import {findKey,keyNote,audioBeat,attackTime,accentMusic,propPan} from "../src/sound-design.js";

test("tonal analysis identifies major and minor chords and declines silence",()=>{
  const rate=8000;
  for(const root of [0,2,5,9]) for(const minor of [false,true]){
    const data=new Float32Array(rate*4);
    for(let i=0;i<data.length;i++) for(const [degree,gain] of [[0,1],[minor?3:4,.7],[7,.65],[12,.4]]){
      const hz=440*2**((48+root+degree-69)/12);
      data[i]+=.12*gain*Math.sin(2*Math.PI*hz*i/rate);
    }
    assert.deepEqual(findKey(data,rate),{root,minor});
  }
  assert.equal(findKey(new Float32Array(rate*4),rate),null);
  assert.ok(Math.abs(keyNote({root:9,minor:false},0,4)-440)<1e-8);
  assert.ok(Math.abs(keyNote({root:9,minor:false},2,4)/440-2**(4/12))<1e-8);
  assert.ok(Math.abs(keyNote({root:9,minor:true},2,4)/440-2**(3/12))<1e-8);
});

test("audio cues use exact subdivisions and leave time to schedule the attack",()=>{
  const origin=5.14;
  for(const bpm of [115,132,142]) for(const division of [.25,.5,1]){
    const now=13.39, cue=audioBeat(now,origin,bpm,division);
    const position=(cue.audioTime-origin)/cue.beatSeconds/division;
    assert.ok(Math.abs(position-Math.round(position))<1e-8);
    assert.ok(cue.audioTime>=now+.025-1e-8);
    assert.ok(cue.audioTime<now+.025+cue.beatSeconds*division+1e-8);
  }
  const data=new Float32Array(4800); data.fill(.5,720,1200);
  assert.equal(attackTime({sampleRate:48000,getChannelData:()=>data}),.015);
});

test("effects can duck a separate music gain and pan with the shot",()=>{
  const calls=[], gain={cancelScheduledValues:t=>calls.push(["cancel",t]),setTargetAtTime:(...args)=>calls.push(args)};
  accentMusic(gain,10,10.1,.6,.2);
  assert.deepEqual(calls[0],["cancel",10.088]);
  assert.deepEqual(calls[1],[.6,10.088,.012]);
  assert.equal(calls[2][0],1);
  assert.ok(Math.abs(calls[2][1]-10.3)<1e-8);
  assert.equal(calls[2][2],.08);
  assert.equal(propPan({key:"race"},0),-.55);
  assert.equal(propPan({key:"race"},1),.55);
  assert.ok(propPan({key:"kick"},.5,1)>0);
  assert.ok(propPan({key:"kick"},.5,2)<0);
  assert.ok(propPan({key:"wave"},.5,1,.2)<0);
  assert.equal(propPan({key:"balance"},.5),0);
});
