import {createHash,randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile,rename} from "node:fs/promises";


const model="gemini-3.8-flash-lite-tts";
const voice="Kore";
const style="Read briskly and clearly, like a lively game show host. Pause briefly after the movement cue.";
const pending=new Map();
const memory=new Map();
const retry=new Map();
const folder=new URL("../.cache/speech/",import.meta.url);
export function clipId(text){
  return createHash("sha256").update(JSON.stringify([model,voice,style,text])).digest("hex");
}
async function generate(text,key){
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
    method:"POST",signal:AbortSignal.timeout(30000),
    headers:{"x-goog-api-key":key,"Content-Type":"application/json"},
    body:JSON.stringify({model,store:false,
      input:[{type:"user_input",content:[{type:"text",text,annotations:[{type:"speech_metadata",style}]}]}],
      response_format:{type:"audio"},generation_config:{speech_config:[{voice}]}})
  });
  if(!response.ok) throw Error("Speech unavailable");
  const {steps}=await response.json();
  const part=steps.filter(s=>s.type==="model_output").flatMap(s=>s.content).find(p=>p.type==="audio");
  const wav=Buffer.from(part.data,"base64");
  if(wav.length<44 || wav.length>4000000 || wav.toString("ascii",0,4)!=="RIFF" ||
    wav.toString("ascii",8,12)!=="WAVE") throw Error("Invalid speech");
  return wav;
}

// A read-only host retains a bounded hot cache. Concurrent plays share one generation.
export async function audioFor(text,key,dir=folder){
  const id=clipId(text), file=new URL(id+".wav",dir);
  const name=file.href;
  if(memory.has(name)) return memory.get(name);
  if(pending.has(name)) return pending.get(name);
  const task=(async()=>{
    let wav;
    try {wav=await readFile(file);}
    catch {
      if(!key || retry.get(name)>Date.now()) throw Error("No speech");
      try {wav=await generate(text,key);}
      catch {
        retry.set(name,Date.now()+60000);
        if(retry.size>32) retry.delete(retry.keys().next().value);
        throw Error("Speech unavailable");
      }
      try {
        await mkdir(dir,{recursive:true});
        const temp=new URL(randomUUID()+".tmp",dir);
        await writeFile(temp,wav);
        await rename(temp,file);
      } catch { /* Memory remains available on a read-only host. */ }
    }
    memory.set(name,wav);
    if(memory.size>20) memory.delete(memory.keys().next().value);
    return wav;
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
    const {currentShow}=await import("./daily.js");
    const show=await currentShow(params.get("feed"));
    const clip=[...show.narration,...show.cues].find(c=>c.id===id);
    if(!clip) return res.writeHead(404).end();
    const audio=await audioFor(clip.text,process.env.GEMINI_API_KEY);
    res.writeHead(200,{"Content-Type":"audio/wav","Content-Length":audio.length,
      "Cache-Control":"public, max-age=31536000, immutable"});
    res.end(audio);
  } catch {res.writeHead(503,{"Cache-Control":"no-store"}).end();}
}
