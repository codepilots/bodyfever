import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {createClock,createMusic,findBeat,findLoop} from "../src/track.js";
import {brief,notes,trackFor} from "../api/track.js";
import {createRound,cycleBeats,DODGE} from "../src/round.js";

globalThis.document??={getElementById:()=>({}),addEventListener(){}};
const {storyboard}=await import("../src/reel.js");

const rate=22050;
/** Kicks on every beat over a steady bass note, with a quiet tail. */
function drums(bpm,offset,seconds){
  const data=new Float32Array(rate*seconds), beat=60/bpm;
  for(let i=0;i<data.length;i++) data[i]=.08*Math.sin(2*Math.PI*55*i/rate);
  for(let t=offset;t<seconds-3;t+=beat) for(let i=0;i<rate*.15;i++){
    const at=Math.round(t*rate)+i;
    if(at<data.length) data[at]+=.8*Math.exp(-i/rate*25)*Math.sin(2*Math.PI*60*i/rate);
  }
  return data;
}
test("the beat is found even when the given speed is a little wrong",()=>{
  for(const [bpm,offset,about] of [[132,0,130],[126,.21,128],[129.5,.4,130]]){
    const data=drums(bpm,offset,45), beat=findBeat(data,rate,about), loop=findLoop(data,rate,beat);
    assert.ok(Math.abs(beat.bpm-bpm)<.1,`${bpm}: ${beat.bpm}`);
    assert.ok(Math.abs(beat.offset-offset)<.035,`${offset}: ${beat.offset}`);
    assert.equal(loop.bars%8,0);
    assert.ok(Math.abs((loop.end-loop.start)/(240/beat.bpm)-loop.bars)<1e-6);
  }
});

test("the clock counts on when the sound stops, and returns on a beat",()=>{
  const clock=createClock(), node=()=>({connect(){},start(){},stop(){},gain:{setTargetAtTime(){},cancelScheduledValues(){}},
    threshold:{},ratio:{},attack:{},release:{},frequency:{}});
  const context={currentTime:0,state:"running",createGain:node,createBufferSource:node,createDynamicsCompressor:node,createBiquadFilter:node};
  const music=createMusic(clock);
  music.start(context,{bpm:120,level:1,loop:{start:0,end:8}});
  const now=performance.now(), before=clock.beats(now);
  context.state="suspended";
  const during=clock.beats(now+1000);
  assert.ok(Math.abs(during-before-2)<1e-6);
  context.state="running";
  const after=clock.beats(now+1000);
  assert.ok(after>=before);
  const gap=after-before;
  assert.ok(Math.abs(gap-Math.round(gap))<.1);
  music.stop();
  assert.ok(clock.beats(performance.now()+1500)>after);
});

test("effect cues use the render clock while only their pictures include output latency",()=>{
  const clock=createClock(), node=()=>({connect(){},start(){},stop(){},gain:{setTargetAtTime(){},cancelScheduledValues(){}},threshold:{},ratio:{},attack:{},release:{},frequency:{}});
  const context={currentTime:1,outputLatency:.07,state:"running",createGain:node,createBufferSource:node,createDynamicsCompressor:node,createBiquadFilter:node};
  const music=createMusic(clock), key={root:9,minor:true};
  music.start(context,{bpm:120,level:1,loop:{start:0,end:8},key});
  context.currentTime=1.2;
  const now=performance.now(), cue=music.cue(now,.25);
  assert.ok(Math.abs(cue.audioTime-1.33)<1e-8);
  assert.ok(Math.abs(cue.at-now-200)<20);
  assert.equal(cue.key,key);
  music.stop();
});

test("cues land on beats, and wait for a player who steps out",()=>{
  const clock=createClock(120), game={key:"dodge",target:2,seconds:13,speed:2};
  clock.beats(0);
  assert.equal(cycleBeats(game,120),6);
  const update=createRound(game,clock), out={visible:true,step:0,progress:0};
  let was=0, turns=[];
  for(let now=130;now<9000;now+=20){
    const gone=now>4000 && now<5330;
    const s=update({...out,visible:!gone},now);
    if(was-s.phase>.5) turns.push(clock.beats(now));
    was=s.phase;
  }
  assert.ok(turns.length>1);
  for(const t of turns) assert.ok(Math.abs(t-Math.round(t))<.06,String(t));
  // At least a second to get down, at every speed the music may have.
  for(const bpm of [115,126,132,142]) for(const g of [game,{...game,target:5,seconds:15}])
    assert.ok((DODGE.over-DODGE.warn)*cycleBeats(g,bpm)*60/bpm>=.9);
});

test("every cut in the reel is a whole number of beats",()=>{
  for(const bpm of [120,132]) for(const {at} of storyboard([{},{speech:{duration:2}}],bpm).shots){
    const beats=at*bpm/60;
    assert.ok(Math.abs(beats-2*Math.round(beats/2))<1e-6);
  }
});

const show={live:true,day:"2027-01-02",feed:"sport",games:[{title:"Dart Dodge",topic:"Darts",summary:"The final is tonight.",goal:"Duck",prop:{name:"Dart"}}]};
test("a show's track is recorded once, and failures fall back to the spare",async()=>{
  const dir=pathToFileURL(await mkdtemp(join(tmpdir(),"track-"))+"/");
  let calls=0;
  const make=async(key,lead)=>{ calls++; assert.match(brief(lead),/final is tonight[\s\S]*Dart Dodge/); return {audio:Buffer.from("x"),title:"T",bpm:130}; };
  assert.equal(await trackFor(show,undefined,{dir:new URL("none/",dir),make}),null);
  const [a,b]=await Promise.all([trackFor(show,"k",{dir,make}),trackFor(show,"k",{dir,make})]);
  assert.equal(a,b);
  assert.equal(calls,1);
  let tries=0;
  assert.equal(await trackFor({...show,feed:"science"},"k",{dir,make:async()=>{ tries++; throw Error("no"); }}),null);
  assert.equal(tries,2);
  assert.equal(await trackFor({...show,live:false},"k",{dir,make}),null);
});
test("track notes are read carefully",()=>{
  assert.deepEqual(notes("# Bullseye Bounce\nbpm: 132"),{title:"Bullseye Bounce",bpm:132});
  assert.deepEqual(notes("bpm: 900"),{title:"Today’s track",bpm:130});
});

const {createGroove}=await import("../src/groove.js");
test("steady reps earn the beat bonus on any device, and random ones mostly do not",()=>{
  // `delay` is how late this device notices a rep.
  const play=(delay,wobble)=>{
    const clock=createClock(132), beat=60000/132, groove=createGroove(clock);
    clock.beats(0);
    let seed=7;
    const random=()=>(seed=seed*16807%2147483647)/2147483647-.5;
    for(let i=1;i<=40;i++) groove.judge(i*4*beat+delay+random()*wobble);
    return groove.total;
  };
  for(const delay of [60,150,300]) assert.ok(play(delay,80)>=32,`${delay} ms: ${play(delay,80)}`);
  assert.ok(play(150,455)<=24,"random: "+play(150,455));
});
