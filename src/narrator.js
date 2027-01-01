import { settings, saveSettings } from "./settings.js";
// Unlock audio from the show button. Decode ahead so exercise cues start promptly.
let context, source, utterance, current, clips=[], session, deadline=0;
let muted=settings().muted;
let feed="mixed", reps=0;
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
  clips=[];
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

export async function preload(onProgress){
  session?.abort();
  const controller=session=new AbortController();
  const batch=playlist.slice();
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
          const response=await fetch("/api/speech?"+new URLSearchParams({id:clip.id,feed,reps}),{signal:fetchController.signal});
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

export function prepare(lines,steps=[],selectedFeed="mixed",selectedReps=0){
  feed=selectedFeed;
  reps=selectedReps;
  cues=new Map(steps.map(clip=>[clip.text,{...clip}]));
  clips=lines.map(line=>({...line}));
  // Decode each unique clip once, including framing and both possible outcomes.
  const byId=new Map();
  function share(clip){
    const key=clip.id ?? clip.text;
    if(!byId.has(key)) byId.set(key,clip);
    return byId.get(key);
  }
  clips=clips.map(share);
  for(const [text,clip] of cues) cues.set(text,share(clip));
  playlist=[...byId.values()];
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

export function speak(index){
  current=clips[index];
  replay.disabled=!current;
  play();
}

export function speaking(){
  return Boolean(source || utterance) && performance.now()<deadline;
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
  if(muted) stop();
  else resumeAudio().then(play);
}
updateSound();
sound.onclick=()=>setMuted(!muted);
if(settingSound) settingSound.onchange=()=>setMuted(!settingSound.checked);
replay.onclick=()=>{
  if(muted) sound.click();
  else resumeAudio().then(play);
};
