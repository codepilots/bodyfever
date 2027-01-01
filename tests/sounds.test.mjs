import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SOUND_LIBRARY,SOUND_TAGS,HIT_SOUNDS,TEMPLATE_SOUNDS,ENDING_SOUNDS,hitSound,storySound,endingSound} from "../data/sounds.js";
import recipes from "../data/minigames.json" with {type:"json"};
import {WIN_SCENES,MISS_SCENES} from "../api/writer.js";

globalThis.document??={getElementById:()=>({}),addEventListener(){}};
const {preloadEffects,playHit,playTitle,playEnding}=await import("../src/effects.js");

test("every template and ending has safe, shipped sound options",async()=>{
  for(const key of [...Object.keys(recipes),"boss"]) assert.ok(TEMPLATE_SOUNDS[key]?.length,key);
  for(const ids of Object.values(TEMPLATE_SOUNDS)) for(const id of ids) assert.ok(HIT_SOUNDS.includes(id),id);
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
  assert.deepEqual(new Set(requested),new Set(["newsflash","whoosh","airplane","celebrate","spark"]));
  const out={context,to:{}};
  playTitle(out,.2,game);
  playHit(2,out,.1,game);
  playEnding("tower",true,out,0,game);
  assert.deepEqual(played,[[ids.get("airplane"),10.2,1],[ids.get("whoosh"),10.1,1.045],[ids.get("celebrate"),10,1]]);
});
