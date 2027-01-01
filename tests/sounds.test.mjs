import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SOUND_LIBRARY,SOUND_TAGS,HIT_SOUNDS,STORY_SOUNDS,ARCADE_SOUNDS,TEMPLATE_SOUNDS,ENDING_SOUNDS,hitSound,storySound,endingSound} from "../data/sounds.js";
import recipes from "../data/minigames.json" with {type:"json"};
import {WIN_SCENES,MISS_SCENES} from "../api/writer.js";

globalThis.document??={getElementById:()=>({}),addEventListener(){}};
const {preloadEffects,playGroove,playHit,playTitle,playEnding,playCountdown}=await import("../src/effects.js");

test("every template and ending has safe, shipped sound options",async()=>{
  for(const key of [...Object.keys(recipes),"boss"]) assert.ok(TEMPLATE_SOUNDS[key]?.length,key);
  for(const ids of Object.values(TEMPLATE_SOUNDS)) for(const id of ids) assert.ok(HIT_SOUNDS.includes(id),id);
  for(const id of ARCADE_SOUNDS) assert.ok(!HIT_SOUNDS.includes(id) && !STORY_SOUNDS.includes(id),id);
  for(const scene of [...Object.keys(WIN_SCENES),...Object.keys(MISS_SCENES)]) assert.ok(ENDING_SOUNDS[scene]?.length,scene);
  for(const id of [...new Set([...Object.values(TEMPLATE_SOUNDS).flat(),...Object.values(ENDING_SOUNDS).flat(),...Object.keys(SOUND_LIBRARY)])]){
    assert.ok(Object.hasOwn(SOUND_LIBRARY,id),id);
    assert.ok(SOUND_TAGS[id],id);
    const bytes=await readFile(new URL(`../assets/sounds/${id}.mp3`,import.meta.url));
    assert.ok(bytes.length>1000,id);
  }
  assert.equal(hitSound({key:"launch"}),"rocket");
  assert.equal(hitSound({key:"launch",hitSound:"newsflash"}),"rocket");
  assert.equal(hitSound({key:"launch",hitSound:"whoosh"}),"whoosh");
  assert.equal(storySound({storySound:"airplane"}),"airplane");
  assert.equal(storySound({storySound:"https://example.invalid"}),"newsflash");
  assert.equal(endingSound("orbit",true,{big:{win:{sound:"tumble"}}}),"rocket");
});

test("tuned rewards and effects share the scheduled audio time",async t=>{
  const sampleStarts=[], notes=[], pans=[];
  const data=new Float32Array(4800); data.fill(.5,720,1200);
  t.mock.method(globalThis,"fetch",async()=>new Response(Uint8Array.of(1)));
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const context={currentTime:10,decodeAudioData:async()=>({sampleRate:48000,getChannelData:()=>data}),
    createGain:()=>({gain:param(),connect(){}}),
    createStereoPanner:()=>{ const node={pan:{},connect(){pans.push(node.pan.value);}}; return node; },
    createBufferSource:()=>({playbackRate:{},connect(){},start(at){sampleStarts.push(at);}}),
    createOscillator:()=>{ let hz; return {frequency:{setValueAtTime(f){hz=f;},exponentialRampToValueAtTime(){}},connect(){},start(at){notes.push({hz,at});},stop(){}}; }
  };
  const game={key:"launch",target:3,onBeat:3};
  await preloadEffects(context,[game]);
  const cue={audioTime:10.25,beatSeconds:.5,key:{root:9,minor:true},pan:.4}, out={context,to:{}};
  playHit(1,out,cue,game);
  assert.ok(Math.abs(sampleStarts[0]-(10.25-.015/.99))<1e-8);
  assert.deepEqual(pans,[.4]);
  playGroove(1,out,cue);
  assert.deepEqual(notes.map(n=>n.at),[10.25,10.375]);
  assert.ok(Math.abs(notes[0].hz-880)<1e-8);
  playCountdown(1,out,cue);
  assert.equal(notes.at(-1).at,10.25);
  assert.ok(Math.abs(notes.at(-1).hz-1760)<1e-8);
  playEnding("orbit",true,out,cue,game);
  assert.deepEqual(notes.slice(-6).map(n=>n.at),[10.375,10.5,10.625,10.75,10.75,10.75]);
});

test("decoded effects play on the requested output and beat",async t=>{
  const played=[];
  const ids=new Map(Object.keys(SOUND_LIBRARY).map((id,index)=>[id,index]));
  const requested=[];
  t.mock.method(globalThis,"fetch",async url=>{
    const id=url.pathname.split("/").at(-1).replace(".mp3","");
    requested.push(id);
    return new Response(Uint8Array.of(ids.get(id)));
  });
  const context={currentTime:10,decodeAudioData:async bytes=>({id:new Uint8Array(bytes)[0]}),
    createGain:()=>({gain:{},connect(){}}),createBufferSource:()=>({playbackRate:{},connect(){},start(at){played.push([this.buffer.id,at,this.playbackRate.value]);}})};
  const game={key:"launch",hitSound:"whoosh",storySound:"airplane",big:{win:{scene:"tower",sound:"celebrate"}}};
  await preloadEffects(context,[game]);
  assert.deepEqual(new Set(requested),new Set(["newsflash","whoosh","airplane","celebrate","spark",...ARCADE_SOUNDS]));
  const out={context,to:{}};
  playTitle(out,.2,game);
  playHit(2,out,.1,game);
  playGroove(1,out,.1);
  playGroove(2,out,.1);
  playGroove(3,out,.1);
  playGroove(5,out,.1);
  playGroove(0,out,.1);
  playEnding("tower",true,out,0,game);
  playEnding("tower",true,out,0,{...game,onBeat:2,target:3});
  playEnding("tower",true,out,0,{...game,onBeat:3,target:3});
  playEnding("fizzle",false,out,0,game);
  const up=2**(1/12);
  assert.deepEqual(played,[
    [ids.get("airplane"),10.2,1],[ids.get("whoosh"),10.1,1.045],
    [ids.get("arcade-hit"),10.1,1],[ids.get("arcade-hit"),10.1,up**2],
    [ids.get("arcade-combo"),10.1,up**3],[ids.get("arcade-combo"),10.1,up**5],
    [ids.get("celebrate"),10,1],[ids.get("arcade-win"),10.06,1],
    [ids.get("celebrate"),10,1],[ids.get("arcade-win"),10.06,up],
    [ids.get("celebrate"),10,1],[ids.get("arcade-perfect"),10.06,1],
    [ids.get("spark"),10,1]
  ]);
});
