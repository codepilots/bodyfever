import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {alike,audioFor,batches,cutSpeech,prepareSpeech,recordBatch} from "../api/speech.js";
import {fixedLines} from "../scripts/fixed-lines.mjs";

// Tone for speech and zeros for silence, in milliseconds: [300,-1500,300] is two lines.
function wav(parts,rate=24000){
  const pcm=Buffer.concat(parts.map(ms=>{
    const b=Buffer.alloc(Math.abs(ms)*rate/1000*2);
    if(ms>0) for(let i=0;i<b.length;i+=2) b.writeInt16LE(i%4?8000:-8000,i);
    return b;
  }));
  const head=Buffer.alloc(44);
  head.write("RIFF"); head.write("WAVEfmt ",8); head.writeUInt32LE(16,16); head.writeUInt16LE(1,20); head.writeUInt16LE(1,22);
  head.writeUInt32LE(rate,24); head.writeUInt16LE(16,34); head.write("data",36); head.writeUInt32LE(pcm.length,40);
  return Buffer.concat([head,pcm]);
}
const ms=clip=>(clip.length-44)/48;

test("a batch is cut at its long pauses, and refused when there are too few",()=>{
  const clips=cutSpeech(wav([-200,500,-200,400,-1500,600,-1400,700,-300]),["Lift left","Stand up","Hold it there"]);
  assert.equal(clips.length,3);
  assert.ok(ms(clips[0])>=1100 && ms(clips[0])<1400,"pauses inside a line stay");
  assert.ok(ms(clips[1])>=600 && ms(clips[1])<900);
  assert.equal(cutSpeech(wav([500,-1500,40,-1500,500]),["Lift left","Stand up"]).length,2,"a click is not a line");
  const uneven=cutSpeech(wav([300,-1000,2000,-900,300]),["Stand up. This is a much longer line here","Duck"]);
  assert.ok(ms(uneven[0])>3000,"line length settles which long pause is the real cut");
  assert.throws(()=>cutSpeech(wav([500,-1500,500]),["One line","Two line","Three line"]));
  assert.throws(()=>cutSpeech(wav([-900]),["Hold"]));
});

test("listening back forgives small slips, not wrong lines",()=>{
  assert.ok(alike("Bend knees","bent knees") && alike("Squat. 2 reps.","squat two reps"));
  assert.ok(!alike("Stand up. No photos today!","Stand up") && !alike("Duck","Hold") && !alike("Lift left knee","") && !alike("Squat down and stand up, then relax a little.","Squat down and stand up, then relax a little. Long pause."));
});

test("lines that never change are shipped, so they need no key or network",async t=>{
  t.mock.method(globalThis,"fetch",async()=>{throw Error("No network");});
  const nowhere=new URL("file:///nonexistent/speech/");
  for(const line of fixedLines()){
    await assert.doesNotReject(audioFor(line,undefined,nowhere),`"${line}" is not recorded. Run: npm run speech`);
  }
});

test("a show's new lines take one request per batch, and a wrong clip is recorded again",async t=>{
  const path=await mkdtemp(join(tmpdir(),"bf-batch-"));
  t.after(()=>rm(path,{recursive:true,force:true}));
  const lines=["Brand new one","Brand new two","Brand new three"];
  const show={narration:[{text:lines[0]}],cues:[{text:lines[1]},{text:lines[2]},{text:"Duck"}]};
  const spoken=[], replies=[lines[0],"something else",lines[2]];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    const body=JSON.parse(options.body);
    if(String(url).includes("generateContent")) return Response.json({candidates:[{content:{parts:[{text:replies.shift()}]}}]});
    const text=body.input[0].content[0].text;
    spoken.push(text);
    const audio=text.includes("<long pause>")?wav([700,-1500,700,-1500,700]):wav([700]);
    return Response.json({steps:[{type:"model_output",content:[{type:"audio",data:audio.toString("base64")}]}]});
  });
  const dir=pathToFileURL(path+"/");
  const [first]=await Promise.all([prepareSpeech(show,"fixture",dir),prepareSpeech(show,"fixture",dir)]);
  assert.deepEqual(first,{recorded:3,missing:0});
  assert.equal(spoken.length,2);
  assert.equal(spoken[1],lines[1]);
  assert.equal((await readdir(dir)).length,3);
});

test("batches stay small, and keep long and short lines apart",()=>{
  const groups=batches([...Array.from({length:20},(_,i)=>"Short line "+i),"x".repeat(300),"y".repeat(300),"z".repeat(300)]);
  assert.deepEqual(groups.map(g=>g.length),[8,8,4,2,1]);
});

test("the fixed recording tool can use an alternate Gemini model with the established voice",async t=>{
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(body.model,"gemini-3.8-flash-tts");
    assert.equal(body.generation_config.speech_config[0].voice,"Kore");
    return Response.json({steps:[{type:"model_output",content:[{type:"audio",data:wav([700]).toString("base64")}]}]});
  });
  const [clip]=await recordBatch(["Hands on head"],"fixture","gemini-3.8-flash-tts");
  assert.equal(clip.toString("ascii",0,4),"RIFF");
});
