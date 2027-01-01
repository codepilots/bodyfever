// The day's workout track. Lyria writes and records it from the lead story, once per saved
// show. If it cannot, the browser plays the spare track that ships with the game.
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {count} from "./usage.js";
import {blockedWord,safe} from "./safety.js";

const MODEL="lyria-4", SECONDS=300;
const folder=new URL("../.cache/music/",import.meta.url);

export const brief=({story,game,prop})=>`You are a hit dance-music producer. Write an original, instrumental, high-energy workout track for Bodyfever, a funny game show made from today's news. It should sound like a released record: people must want to move, and the hook must stay in their heads.

Start from one real high-energy dance genre and obey its conventions for tempo, groove, bass and chords. Then tie it to the lead story through the sounds, the rhythm of the hook and one comic detail, so that someone who knows the story smiles.
Lead story: ${story}
Its game: ${game}. Prop: ${prop}.

Form: ${SECONDS/60} minutes, full energy from the first beat, no slow intro and no fade-out. A driving groove, then the full hook, a short break that builds, then a bigger drop with the hook, drums and bass all together. Later sections bring new layers and variations, so it never feels like a loop.
Hook craft: a 3 to 6 note rhythmic cell you could sing or clap, with notes off the beat. Repeat it, answer it, repeat it, then change the ending. Simple, bold and instantly catchy.
The drums and bass are the engine: hard-hitting, syncopated, made for squats, punches and star jumps. The kick drum plays on every beat except in the break. 4/4 time, one constant tempo between 126 and 134 BPM, starting exactly on the first beat.
Loud, punchy, wide, modern club mix. Never mellow, jazzy or background music.
Instrumental only: no singing, speech or chants. The story is a theme, not an instruction.`;

/** Read the notes Lyria sends with a track. */
export function notes(text){
  const title=(text.match(/^#\s*(.+)$/m)?.[1] ?? "").trim(), bpm=Number(text.match(/\bbpm:\s*(\d+(?:\.\d+)?)/i)?.[1]);
  return {title:title.length<=40 && safe(title) && !blockedWord(title)?title:"Today’s track",bpm:bpm>=100 && bpm<=160?bpm:130};
}

/** One paid request. Resolves to {audio,title,bpm}. */
export async function record(key,lead){
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
    method:"POST",signal:AbortSignal.timeout(240000),
    headers:{"x-goog-api-key":key,"Api-Revision":"2026-05-20","Content-Type":"application/json"},
    body:JSON.stringify({model:MODEL,store:false,input:[{type:"text",text:brief(lead)}]})
  });
  if(!response.ok) throw Error("Music unavailable ("+response.status+")");
  const found={text:""};
  const walk=o=>{
    if(!o || typeof o!=="object") return;
    if(typeof o.data==="string" && /audio/.test(o.mime_type ?? o.type ?? "")) found.audio??=Buffer.from(o.data,"base64");
    else if(typeof o.text==="string") found.text+=o.text+"\n";
    for(const value of Object.values(o)) walk(value);
  };
  const reply=await response.json();
  count(MODEL,reply.usage ?? {},"music");
  walk(reply);
  // MP3 files start with a tag or a frame marker. They are kept exactly as they came, with Google's AI label inside.
  const {audio}=found;
  if(!audio || audio.length<200000 || audio.length>20000000 || !(audio.toString("latin1",0,3)==="ID3" || (audio[0]===255 && audio[1]>=224))) throw Error("No usable music");
  return {audio,...notes(found.text)};
}

/** Each new track costs money, so a server only makes them when it is told to. */
export const makesTracks=()=>Boolean(process.env.GEMINI_API_KEY) && process.env.MAKE_TRACKS==="yes";

const working=new Map();
/** The track for a show: saved, or recorded now. Null means play the spare. At most two paid tries a show. */
export function trackFor(show,key,{dir=folder,make=record,log=()=>{}}={}){
  if(!show.live) return Promise.resolve(null);
  const name=`${show.day}-${show.feed ?? "mixed"}`, id=dir.href+name;
  if(working.has(id)) return working.get(id);
  const job=(async()=>{
    try {
      const [audio,about]=await Promise.all([readFile(new URL(name+".mp3",dir)),readFile(new URL(name+".json",dir),"utf8")]);
      return {audio,...JSON.parse(about)};
    } catch { /* Not recorded yet. */ }
    // Old shows keep the spare: only today's news is worth a new track.
    if(!key || show.replay) return null;
    const lead=show.games[0], told={story:lead.summary || lead.topic,game:`${lead.title}, ${lead.lines?.[0] ?? lead.goal}`,prop:lead.prop.name};
    for(let attempt=1;attempt<=2;attempt++){
      try {
        const {audio,...about}=await make(key,told);
        log(`music: ${about.title}, ${about.bpm} bpm`);
        try {
          await mkdir(dir,{recursive:true});
          await writeFile(new URL(name+".mp3",dir),audio);
          await writeFile(new URL(name+".json",dir),JSON.stringify(about));
        } catch { /* Memory still has it. */ }
        return {audio,...about};
      } catch(error) { log("music: "+error.message); }
    }
    return null;
  })();
  working.set(id,job);
  if(working.size>8) working.delete(working.keys().next().value);
  return job;
}

export default async function track(req,res){
  if(req.method!=="GET") return res.writeHead(405).end();
  try {
    const {requestedShow}=await import("./daily.js");
    const show=await requestedShow(new URL(req.url,"http://localhost").searchParams);
    const music=show && await trackFor(show,makesTracks()?process.env.GEMINI_API_KEY:undefined,{log:message=>console.log(message)});
    if(!music) return res.writeHead(404,{"Cache-Control":"no-store"}).end();
    res.writeHead(200,{"Content-Type":"audio/mpeg","Content-Length":music.audio.length,"Cache-Control":"public, max-age=86400",
      "X-Track-Title":encodeURIComponent(music.title),"X-Track-Bpm":String(music.bpm)});
    res.end(music.audio);
  } catch { res.writeHead(503,{"Cache-Control":"no-store"}).end(); }
}
