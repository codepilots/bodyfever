import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

globalThis.document??={getElementById:()=>({}),addEventListener(){}};
const {SHOWS,fit,plan}=await import("../src/spectacle.js");
const {sounds}=await import("../src/effects.js");
const {SITES,caption,post,storyboard}=await import("../src/reel.js");
const {joinSound,recordsAac,videoType}=await import("../src/reel-recorder.js");
const {headlineOf}=await import("../src/headline.js");
const {WIN_SCENES,MISS_SCENES}=await import("../api/writer.js");

test("every game has endings that can be drawn and heard",async()=>{
  const templates=JSON.parse(await readFile(new URL("../data/minigames.json",import.meta.url)));
  const keys=(Array.isArray(templates)?templates:Object.values(templates).find(Array.isArray) ?? []).map(t=>t.key ?? t.id).filter(Boolean);
  for(const key of keys) assert.ok(SHOWS[key],key);
  for(const [key,[,win,miss]] of Object.entries(SHOWS)){
    assert.ok(WIN_SCENES[win] || key==="boss",key+" "+win);
    assert.ok(MISS_SCENES[miss] || key==="boss",key+" "+miss);
  }
  for(const scene of [...Object.keys(WIN_SCENES),...Object.keys(MISS_SCENES)]) assert.ok(sounds.includes(scene),scene);
  assert.deepEqual(plan({key:"dodge",big:{shout:"FWIP!",win:{scene:"disco"}}}),["FWIP!","disco","splat"]);
});

test("big words stay inside their space",()=>{
  const measure=s=>s.length*.6;
  for(const words of ["HI","THE MOON WANTS A PARTY HAT","SUPERCALIFRAGILISTIC"]){
    const {size,lines}=fit(words,50,30,measure);
    assert.equal(lines.join(" "),words);
    assert.ok(size*Math.max(...lines.map(measure))<=50.01 && size*lines.length*.98<=30.01);
  }
});

test("headlines say no more than we know about a story",()=>{
  assert.equal(headlineOf({key:"boss",topic:"Boss • 1/2"}),null);
  assert.deepEqual(headlineOf({key:"stack",topic:"Harry Potter (TV series)",summary:"Trending on Wikipedia. A show."}),{label:"TRENDING TODAY",text:"Harry Potter"});
  assert.equal(headlineOf({key:"stack",topic:"A comet passes.",summary:"In the news. A comet passes."}).label,"IN THE NEWS");
  assert.equal(headlineOf({key:"stack",topic:"Tea"}).label,"TODAY’S STORY");
  assert.ok(headlineOf({key:"stack",topic:"word ".repeat(60)}).text.length<=110);
});

test("the reel gives every round its action and its ending",()=>{
  const {shots,length}=storyboard([{speech:null},{speech:{duration:20}}]);
  assert.deepEqual(shots.map(s=>s.kind),["cover","action","ending","action","ending","credits"]);
  assert.ok(shots[4].length>=4 && shots[4].length<5);
  assert.ok(Math.abs(shots.reduce((n,s)=>n+s.length,0)-length)<1e-9);
  assert.match(videoType(()=>true),/^video\/mp4/);
  assert.equal(videoType(()=>false),null);
});

const facts={headline:"Underdog demands a recount",wins:4,rounds:5,stories:["A","B"],live:true};
test("captions carry the headline and the credit, and fit on X",()=>{
  for(const site of Object.keys(SITES)) assert.match(caption(facts,site),/Underdog demands a recount[\s\S]*CC BY-SA/);
  assert.ok(caption({...facts,headline:"x".repeat(60)},"x").length<=280);
  assert.match(caption(facts,"tiktok"),/• A\n• B/);
});

test("phones share the file; computers save it and open the site",async()=>{
  const log=[], file={};
  const options={save:()=>log.push("save"),open:url=>log.push(new URL(url).hostname)};
  const nav={canShare:()=>true,share:async d=>log.push(d.files[0]===file && "share"),clipboard:{writeText:async()=>{}}};
  assert.equal(await post("tiktok",file,"hi",{...options,nav,touch:true}),"");
  assert.match(await post("youtube",file,"hi",{...options,nav,touch:false}),/words copied.*YouTube/);
  assert.deepEqual(log,["share","save","www.youtube.com"]);
  // Changing your mind is not an error.
  nav.share=async()=>{ throw Object.assign(Error(),{name:"AbortError"}); };
  assert.equal(await post("x",file,"hi",{...options,nav,touch:true}),"");
  assert.equal(log.length,3);
});

test("a replay's caption keeps the credit but is not called today's news",()=>{
  const words=caption({...facts,past:true},"instagram");
  assert.match(words,/In the news that day/);
  assert.match(words,/Wikipedia contributors, CC BY-SA 4\.0/);
  assert.doesNotMatch(words,/today/);
});

test("only a browser that records AAC uses its own recorder by choice",()=>{
  assert.equal(recordsAac(videoType(()=>true)),true);
  assert.equal(recordsAac(videoType(t=>!t.includes("mp4a"))),false);
  assert.equal(recordsAac(null),false);
});
test("recorded sound is joined, and made exactly as long as the picture",()=>{
  const piece=(...v)=>[Float32Array.from(v),Float32Array.from(v.map(x=>-x))];
  const pieces=[piece(1,2),piece(3,4)];
  assert.deepEqual(joinSound(pieces,6).map(a=>[...a]),[[1,2,3,4,0,0],[-1,-2,-3,-4,-0,-0].map(x=>x+0)]);
  assert.deepEqual([...joinSound(pieces,3)[0]],[1,2,3]);
  assert.deepEqual([...joinSound([[Float32Array.of(5)]],1)[1]],[5]);
});
