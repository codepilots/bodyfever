import {ask} from "./gemini.js";
import {count} from "./usage.js";
import {createHash,randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile,rename} from "node:fs/promises";


const model="gemini-3.8-flash-lite-tts";
const voice="Kore";
const style="Read briskly and clearly, like a lively game show host. Pause briefly after the movement cue.";
const pending=new Map();
const memory=new Map();
const retry=new Map();
const folder=new URL("../.cache/speech/",import.meta.url);
// Lines that never change are recorded once by scripts/record-speech.mjs.
export const shipped=new URL("../assets/speech/",import.meta.url);
export function clipId(text){
  return createHash("sha256").update(JSON.stringify([model,voice,style,text])).digest("hex");
}
// The speech model allows 10 requests a minute, so take turns. If it still says to wait, wait once.
const sent=[];
async function turn(){
  for(;;){
    const now=Date.now();
    while(sent.length && now-sent[0]>61000) sent.shift();
    if(sent.length<9) return sent.push(now);
    await new Promise(r=>setTimeout(r,61100-(now-sent[0])));
  }
}
// Past the daily limit there is no point in asking again for a while.
let resting=0;
async function request(text,key,direction=style,again=true,speechModel=model){
  if(Date.now()<resting) throw Error("Speech limit reached");
  await turn();
  if(Date.now()<resting) throw Error("Speech limit reached");
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
    method:"POST",signal:AbortSignal.timeout(40000),
    headers:{"x-goog-api-key":key,"Content-Type":"application/json"},
    body:JSON.stringify({model:speechModel,store:false,
      input:[{type:"user_input",content:[{type:"text",text,annotations:[{type:"speech_metadata",style:direction}]}]}],
      response_format:{type:"audio"},generation_config:{speech_config:[{voice}]}})
  });
  const wait=Number(response.headers.get("retry-after"));
  if(response.status===429 && again && wait>0 && wait<=60){
    await new Promise(r=>setTimeout(r,wait*1000+Math.random()*3000));
    return request(text,key,direction,false,speechModel);
  }
  if(response.status===429) resting=Date.now()+(wait>60?Math.min(wait,3600):again?3600:60)*1000;
  if(!response.ok) throw Error("Speech unavailable ("+response.status+")");
  const {steps,usage}=await response.json();
  count(speechModel,usage,"voice");
  const part=steps.filter(s=>s.type==="model_output").flatMap(s=>s.content).find(p=>p.type==="audio");
  const wav=Buffer.from(part.data,"base64");
  if(wav.length<44 || wav.length>12000000 || wav.toString("ascii",0,4)!=="RIFF" ||
    wav.toString("ascii",8,12)!=="WAVE") throw Error("Invalid speech");
  return wav;
}

const batchStyle="A lively game show host reading a list of separate short clips. "+
  "Leave two full seconds of complete silence between clips.";
// A full stop inside a short line sounds like the gap between two lines, so it becomes a comma.
const sentence=text=>{
  const line=text.length>60?text:text.replace(/[.!?]\s+(?=\S)/g,", ");
  return /[.!?]$/.test(line)?line:line+".";
};

/** Several lines in one request, cut at the long pauses. A clip that says the wrong thing is null. */
export async function recordBatch(lines,key,speechModel=model){
  if(lines.length===1) return [await request(lines[0],key,style,true,speechModel)];
  const wav=await request(lines.map(sentence).join("\n\n<long pause>\n\n"),key,batchStyle,true,speechModel);
  let clips;
  try { clips=cutSpeech(wav,lines); }
  catch {
    // Too muddled to cut. Try each half.
    const half=Math.ceil(lines.length/2);
    return (await Promise.all([lines.slice(0,half),lines.slice(half)].map(part=>recordBatch(part,key,speechModel)))).flat();
  }
  const right=await heard(clips,lines,key);
  return clips.map((clip,i)=>right[i]?clip:null);
}

// Gemini listens back, because a wrong cut would play the wrong words.
// One clip at a time: given several, it loses its place.
function heard(clips,lines,key){
  return Promise.all(clips.map(async(clip,i)=>alike(lines[i],await listen(clip,key))));
}
export async function listen(audio,key){
  const mimeType=audio.toString("latin1",0,4)==="RIFF"?"audio/wav":"audio/mp3";
  const reply=await ask(key,{contents:[{role:"user",parts:[{inlineData:{mimeType,data:audio.toString("base64")}},
    {text:"Write down exactly the words spoken in this clip, and nothing else."}]}]},{job:"checking the voice"});
  return reply.parts.filter(p=>p.text && !p.thought).map(p=>p.text).join("");
}

/** True if two lines sound alike. Small slips in listening ("bent" for "bend") are fine. */
export function alike(a,b){
  if(/pause/i.test(b) && !/pause/i.test(a)) return false; // It read the pause tag aloud.
  const digits={1:"one",2:"two",3:"three",4:"four",5:"five"};
  const [x,y]=[a,b].map(s=>s.toLowerCase().replace(/[1-5]/g,n=>digits[n]).replace(/[^a-z0-9]/g,""));
  let row=Array.from({length:y.length+1},(_,j)=>j);
  for(let i=1;i<=x.length;i++){
    const next=[i];
    for(let j=1;j<=y.length;j++) next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(x[i-1]!==y[j-1]));
    row=next;
  }
  return row[y.length]<=Math.max(x.length,y.length)*.25;
}

export function cutSpeech(wav,lines){
  const channels=wav.readUInt16LE(22), rate=wav.readUInt32LE(24);
  if(channels!==1 || wav.readUInt16LE(34)!==16) throw Error("Unexpected audio format");
  let at=12;
  while(at+8<wav.length && wav.toString("ascii",at,at+4)!=="data") at+=8+wav.readUInt32LE(at+4);
  const pcm=wav.subarray(at+8,at+8+2*Math.floor((wav.length-at-8)/2));
  // Find the spoken stretches, in 20 ms steps.
  const step=Math.round(rate/50), runs=[];
  for(let i=0;i*step*2<pcm.length;i++){
    let peak=0;
    for(let k=i*step*2;k<Math.min(pcm.length,(i+1)*step*2);k+=2) peak=Math.max(peak,Math.abs(pcm.readInt16LE(k)));
    if(peak<500) continue;
    if(runs.at(-1)?.[1]===i) runs.at(-1)[1]++;
    else runs.push([i,i+1]);
  }
  // A click or breath on its own in a long silence is not a line.
  for(let i=runs.length-1;i>=0;i--){
    const before=i?runs[i][0]-runs[i-1][1]:99, after=i<runs.length-1?runs[i+1][0]-runs[i][1]:99;
    if(runs[i][1]-runs[i][0]<=4 && before>=20 && after>=20) runs.splice(i,1);
  }
  // Choose the cuts that best fit both clues: long pauses, and how long each line should take.
  const n=lines.length, spoken=runs.map(([from,to])=>to-from), letters=lines.map(l=>l.length+4);
  const pace=spoken.reduce((x,y)=>x+y,0)/letters.reduce((x,y)=>x+y,0);
  const sums=[0];
  for(const size of spoken) sums.push(sums.at(-1)+size);
  // best[i][j]: the lowest cost of giving the first j stretches to the first i lines.
  const best=Array.from({length:n+1},()=>Array(runs.length+1).fill(Infinity)), from=best.map(row=>row.slice());
  best[0][0]=0;
  for(let i=1;i<=n;i++) for(let j=i;j<=runs.length;j++) for(let k=i-1;k<j;k++){
    if(best[i-1][k]===Infinity) continue;
    const pause=k?runs[k][0]-runs[k-1][1]:0;
    if(k && pause<20) continue;
    const cost=best[i-1][k]+2*Math.abs(Math.log((sums[j]-sums[k])/(letters[i-1]*pace)))-Math.min(pause,100)/25;
    if(cost<best[i][j]){ best[i][j]=cost; from[i][j]=k; }
  }
  if(!runs.length || best[n][runs.length]===Infinity) throw Error("Too few pauses");
  const starts=[];
  for(let i=n,j=runs.length;i>0;i--){ starts.unshift([from[i][j],j-1]); j=from[i][j]; }
  return starts.map(([first,last])=>{
    const from=runs[first][0], to=runs[last][1];
    return toWav(pcm.subarray(Math.max(0,from-3)*step*2,Math.min(pcm.length,(to+6)*step*2)),rate);
  });
}

function toWav(pcm,rate){
  const head=Buffer.alloc(44);
  head.write("RIFF",0); head.writeUInt32LE(36+pcm.length,4); head.write("WAVEfmt ",8);
  head.writeUInt32LE(16,16); head.writeUInt16LE(1,20); head.writeUInt16LE(1,22);
  head.writeUInt32LE(rate,24); head.writeUInt32LE(rate*2,28); head.writeUInt16LE(2,32); head.writeUInt16LE(16,34);
  head.write("data",36); head.writeUInt32LE(pcm.length,40);
  return Buffer.concat([head,pcm]);
}

/** Short lines and long introductions pace differently, so they are recorded separately. */
export function batches(texts){
  const groups=[];
  for(const list of [texts.filter(t=>t.length<=60),texts.filter(t=>t.length>60)]){
    let group=[];
    for(const text of list){
      if(group.length===8 || (group.length && group.join("").length+text.length>700)) { groups.push(group); group=[]; }
      group.push(text);
    }
    if(group.length) groups.push(group);
  }
  return groups;
}

async function keep(text,audio,dir){
  const file=new URL(clipId(text)+".wav",dir);
  try {
    await mkdir(dir,{recursive:true});
    const temp=new URL(randomUUID()+".tmp",dir);
    await writeFile(temp,audio);
    await rename(temp,file);
  } catch { /* Memory remains available on a read-only host. */ }
  remember(file.href,audio);
}
function remember(name,audio){
  memory.set(name,audio);
  if(memory.size>120) memory.delete(memory.keys().next().value);
}
async function saved(text,dir){
  const id=clipId(text), file=new URL(id+".wav",dir);
  if(memory.has(file.href)) return memory.get(file.href);
  for(const place of [new URL(id+".mp3",shipped),file]){
    try {
      const audio=await readFile(place);
      remember(file.href,audio);
      return audio;
    } catch { /* Try the next place. */ }
  }
}

/** Record everything a show still needs: in batches, then one at a time for any that came out wrong. */
const preparing=new Map();
export function prepareSpeech(show,key,dir=folder){
  const texts=[...new Set([...show.narration,...show.cues].map(c=>c.text))];
  const name=dir.href+clipId(texts.join("\n"));
  const entry=preparing.get(name);
  if(entry && Date.now()<entry.retry) return entry.promise;
  const fresh={retry:Infinity};
  fresh.promise=(async()=>{
    const have=await Promise.all(texts.map(text=>saved(text,dir)));
    const missing=texts.filter((_,i)=>!have[i]);
    if(!key || !missing.length) return {recorded:0,missing:missing.length};
    await Promise.all(batches(missing).map(async lines=>{
      let clips=[];
      try { clips=await recordBatch(lines,key); } catch { /* Each line gets its own try below. */ }
      await Promise.all(lines.map((line,i)=>clips[i]?keep(line,clips[i],dir):audioFor(line,key,dir).catch(()=>{})));
    }));
    const recorded=(await Promise.all(missing.map(text=>saved(text,dir)))).filter(Boolean).length;
    if(recorded<missing.length) fresh.retry=Date.now()+600000;
    return {recorded,missing:missing.length-recorded};
  })();
  preparing.set(name,fresh);
  if(preparing.size>12) preparing.delete(preparing.keys().next().value);
  return fresh.promise;
}

// A read-only host retains a bounded hot cache. Concurrent plays share one generation.
export async function audioFor(text,key,dir=folder){
  const name=new URL(clipId(text)+".wav",dir).href;
  if(memory.has(name)) return memory.get(name);
  if(pending.has(name)) return pending.get(name);
  const task=(async()=>{
    const audio=await saved(text,dir);
    if(audio) return audio;
    if(!key || retry.get(name)>Date.now()) throw Error("No speech");
    try {
      const wav=await request(text,key);
      await keep(text,wav,dir);
      return wav;
    } catch {
      retry.set(name,Date.now()+60000);
      if(retry.size>32) retry.delete(retry.keys().next().value);
      throw Error("Speech unavailable");
    }
  })();
  pending.set(name,task);
  try {return await task;} finally {pending.delete(name);}
}

export default async function speech(req,res){
  if(req.method!=="GET") return res.writeHead(405).end();
  const params=new URL(req.url,"http://localhost").searchParams;
  const id=params.get("id");
  if(!/^[a-f0-9]{64}$/.test(id)) return res.writeHead(400).end();
  try {
    // Never synthesize client-supplied text.
    const {requestedShow}=await import("./daily.js");
    const show=await requestedShow(params);
    if(!show) return res.writeHead(404).end();
    const clip=[...show.narration,...show.cues].find(c=>c.id===id);
    if(!clip) return res.writeHead(404).end();
    await prepareSpeech(show,process.env.GEMINI_API_KEY);
    const audio=await audioFor(clip.text,process.env.GEMINI_API_KEY);
    res.writeHead(200,{"Content-Type":audio.toString("latin1",0,4)==="RIFF"?"audio/wav":"audio/mpeg","Content-Length":audio.length,
      "Cache-Control":"public, max-age=31536000, immutable"});
    res.end(audio);
  } catch {res.writeHead(503,{"Cache-Control":"no-store"}).end();}
}
