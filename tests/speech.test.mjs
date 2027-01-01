import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {audioFor,clipId} from "../api/speech.js";
import {narrate,programme} from "../api/daily.js";
import {instruction} from "../src/broadcast-script.js";
import recipes from "../data/minigames.json" with {type:"json"};

test("all show moves have instructions, including both halves of the boss",async()=>{
  for(const [key,moves] of Object.entries(recipes)){
    for(const move of moves) assert.doesNotMatch(instruction({move,key,target:2}),/undefined/);
  }
  const show=await narrate(await programme("2027-01-01"));
  assert.equal(show.narration.length,7);
  assert.match(show.narration[6].text,/Boss/);
  for(const clip of show.narration) assert.doesNotMatch(clip.text,/Wikipedia|In the news/);
});

test("narration distinguishes a story from Wikipedia interest",async t=>{
  const show=await programme("2027-01-01");
  show.live=true;
  show.games[0].topic="A local pigeon wins the regional flying contest.";
  show.games[1].topic="New Year's Eve";
  t.mock.method(globalThis,"fetch",async()=>Response.json({query:{pages:[
    {title:"New Year's Eve",description:"Last day of the year"}
  ]}}));
  const {narration}=await narrate(show);
  assert.match(narration[0].text,/In the news. A local pigeon/);
  assert.match(narration[1].text,/Trending on Wikipedia. New Year's Eve, Last day/);
});

test("concurrent TTS calls share generation and persist the WAV, never an error",async t=>{
  const dir=pathToFileURL(await mkdtemp(join(tmpdir(),"bf-voice-"))+"/");
  t.after(()=>rm(dir,{recursive:true,force:true}));
  let calls=0;
  const wav=Buffer.alloc(100);
  wav.write("RIFF"); wav.write("WAVE",8);
  t.mock.method(globalThis,"fetch",async()=>{
    if(++calls>1) return new Response("",{status:429});
    return Response.json({steps:[{type:"model_output",content:[{type:"audio",data:wav.toString("base64")}]}]});
  });
  const text="Duck!";
  const play=()=>audioFor(text,"fixture",dir);
  await Promise.all([play(),play(),play()]);
  assert.deepEqual(await readFile(new URL(clipId(text)+".wav",dir)),wav);
  assert.deepEqual(await play(),wav);
  assert.equal(calls,1);
  await assert.rejects(audioFor("Another line","fixture",dir));
  await assert.rejects(audioFor("Another line","fixture",dir));
  assert.equal(calls,2);
});

test("each round weaves the source into the exercise and has approved speech for each outcome",async t=>{
  const show=await programme("2027-01-01");
  show.live=true;
  show.games[0]={...show.games[0],topic:"Steps (pop group)",key:"beat",move:"march-on-the-spot"};
  t.mock.method(globalThis,"fetch",async()=>Response.json({query:{pages:[
    {title:show.games[0].topic,description:"British dance-pop group"}
  ]}}));
  const {narration,cues}=await narrate(show);
  assert.match(narration[0].text,/Steps, British dance-pop group.*join the band.*march on the spot/i);
  for(const text of ["Lift left","Drop left","Lift right","Drop right","Hold"]){
    assert.ok(cues.some(c=>c.text===text && c.id===clipId(text)),text);
  }
  for(const line of narration){
    assert.ok(line.text.includes(line.challenge));
    assert.equal(line.id,clipId(line.text));
    for(const word of [line.win,line.miss]) assert.ok(cues.some(c=>c.id===clipId(word)));
  }
});
