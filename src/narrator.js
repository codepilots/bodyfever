import { settings, saveSettings } from "./settings.js";
// Unlock audio from the show button. Decode ahead so exercise cues start promptly.
let context, source, utterance, current, session, deadline=0;
let muted=settings().muted;
let cues=new Map(), playlist=[];
const sound=document.getElementById("sound");
const replay=document.getElementById("repeat");
const settingSound=document.getElementById("settings-sound");

function stop(){
  if(source){
    source.onended=null;
    source.stop();
    source=null;
  }
  if(utterance){
    utterance=null;
    window.speechSynthesis?.cancel();
  }
}

export function silence(){
  session?.abort();
  stop();
  current=null;
  cues.clear();
  playlist=[];
  replay.disabled=true;
}

export function unlock(){
  silence();
  resumeAudio();
}

// Call from a tap, including after loading, for mobile autoplay policies.
export async function resumeAudio(){
  if(window.AudioContext){
    try {
      context??=new AudioContext();
      if(!muted && context.state!=="running"){
        let timer;
        try {
          await Promise.race([context.resume(),new Promise(resolve=>{timer=setTimeout(resolve,2000);})]);
        } finally {clearTimeout(timer);}
      }
    } catch { /* Use the browser voice if audio decoding is unavailable. */ }
  }
}

export async function preload(onProgress,batch=playlist){
  session?.abort();
  const controller=session=new AbortController();
  const total=batch.length;
  let completed=batch.filter(clip=>clip.buffer).length;
  let missing=0;
  const report=()=>{
    if(!controller.signal.aborted) onProgress({completed,total,missing});
  };
  report();
  const remaining=batch.filter(clip=>!clip.buffer);
  let next=0;
  async function worker(){
    while(next<remaining.length && !controller.signal.aborted){
      const clip=remaining[next++];
      try {
        if(!context || !clip.id) throw Error("Speech unavailable");
        const fetchController=new AbortController();
        const abort=()=>fetchController.abort();
        controller.signal.addEventListener("abort",abort,{once:true});
        const timeout=setTimeout(abort,45000);
        try {
          const response=await fetch("/api/speech?"+new URLSearchParams({...clip.query,id:clip.id}),{signal:fetchController.signal});
          if(!response.ok) throw Error("Speech unavailable");
          clip.buffer=await context.decodeAudioData(await response.arrayBuffer());
        } finally {
          clearTimeout(timeout);
          controller.signal.removeEventListener("abort",abort);
        }
      } catch {
        missing++;
      }
      completed++;
      report();
    }
  }
  await Promise.all([worker(),worker()]);
  return {completed,total,missing,aborted:controller.signal.aborted};
}

export function guideCue(text){
  current=cues.get(text) ?? {text};
  replay.disabled=false;
  play();
}

export function endGuide(){
  stop();
  current=null;
  replay.disabled=true;
}

/** Add one edition's lines. `query` is the show they belong to. Lines already loaded are shared. */
export function prepare(clips,query={}){
  const batch=new Set();
  for(const clip of clips){
    if(!cues.has(clip.text)) cues.set(clip.text,{id:clip.id,text:clip.text,query});
    batch.add(cues.get(clip.text));
  }
  return playlist=[...batch];
}

function play(){
  stop();
  if(!current || muted) return;
  deadline=performance.now()+Math.max(15000,(current.buffer?.duration ?? 0)*1000+1000);
  if(current.buffer && context?.state==="running"){
    const node=source=context.createBufferSource();
    node.buffer=current.buffer;
    node.connect(context.destination);
    node.onended=()=>{if(source===node) source=null;};
    node.start();
  } else if(window.speechSynthesis && window.SpeechSynthesisUtterance){
    const line=utterance=new SpeechSynthesisUtterance(current.text);
    line.lang="en-GB";
    line.rate=1.08;
    line.onend=line.onerror=()=>{if(utterance===line) utterance=null;};
    window.speechSynthesis.speak(line);
  }
}

/** Free the memory of lines that will not be heard again. */
export function forget(texts){
  for(const text of texts) cues.delete(text);
}

export function speaking(){
  return Boolean(source || utterance) && performance.now()<deadline;
}

/** Where sound effects go, or null when sound is off or not allowed yet. */
let effects;
export function audioOut(){
  if(muted || context?.state!=="running") return null;
  if(!effects){ effects=context.createGain(); effects.connect(context.destination); }
  effects.gain.value=1;
  return {context,to:effects};
}

/** The running audio context, for the music, or null. Music keeps its place while the sound is off. */
export const soundStage=()=>context?.state==="running"?context:null;
export const isMuted=()=>muted;
/** Decode a file ahead of time. */
export const audioContext=()=>context ?? null;

/** The recorded voice for a line, if it was downloaded. */
export const voiceFor=text=>cues.get(text)?.buffer ?? null;

/** Sound for the highlight reel: always recorded, and heard live only when sound is on. */
export async function reelAudio(){
  try {
    await Promise.race([context.resume(),new Promise(resolve=>setTimeout(resolve,1000))]);
    if(context.state!=="running") return null;
    const to=context.createGain(), tape=context.createMediaStreamDestination(), heard=context.createGain();
    // Music, voice and effects together can be too loud, so the last stop is a limiter.
    const limit=context.createDynamicsCompressor(), room=context.createGain();
    room.gain.value=.66; // the limiter adds its own boost
    limit.threshold.value=-5; limit.knee.value=2; limit.ratio.value=20; limit.attack.value=.002; limit.release.value=.1;
    to.connect(limit); limit.connect(room); room.connect(tape); room.connect(heard); heard.connect(context.destination);
    heard.gain.value=muted?0:1;
    const say=buffer=>{
      if(!buffer) return;
      const voice=context.createBufferSource();
      voice.buffer=buffer; voice.connect(to); voice.start();
    };
    return {context,to,from:room,stream:tape.stream,say,close(){ to.disconnect(); limit.disconnect(); room.disconnect(); heard.disconnect(); }};
  } catch { return null; }
}

function updateSound(){
  sound.textContent=muted?"Sound off":"Sound on";
  sound.setAttribute?.("aria-pressed",String(!muted));
  if(settingSound) settingSound.checked=!muted;
}
function setMuted(value){
  muted=value;
  saveSettings({muted});
  updateSound();
  if(muted){ stop(); if(effects) effects.gain.value=0; }
  else resumeAudio().then(play);
}
updateSound();
sound.onclick=()=>setMuted(!muted);
if(settingSound) settingSound.onchange=()=>setMuted(!settingSound.checked);
replay.onclick=()=>{
  if(muted) sound.click();
  else resumeAudio().then(play);
};
