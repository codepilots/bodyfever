// Unlock audio from the show button. Decode ahead so exercise cues start promptly.
let context, source, utterance, current, clips=[], session, deadline=0;
let muted=false;
let cues=new Map(), playlist=[];
const sound=document.getElementById("sound");
const replay=document.getElementById("repeat");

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
  if(!muted && window.AudioContext){
    try {
      context??=new AudioContext();
      context.resume().catch(()=>{});
    } catch { /* Use the browser voice if audio decoding is unavailable. */ }
  }
}

async function prefetch(){
  session?.abort();
  const controller=session=new AbortController();
  if(!context || muted) return;
  let next=0;
  async function worker(){
    while(next<playlist.length && !controller.signal.aborted){
      const clip=playlist[next++];
      await load(clip,controller.signal);
    }
  }
  await Promise.all([worker(),worker()]);
}

async function load(clip,signal){
  if(!context || muted || !clip?.id || clip.buffer || clip.loading) return;
  clip.loading=true;
  try {
    const response=await fetch("/api/speech?id="+encodeURIComponent(clip.id),{signal});
    if(response.ok) clip.buffer=await context.decodeAudioData(await response.arrayBuffer());
  } catch { /* A browser voice can cover a late or missing clip. */ }
  finally {clip.finished=!signal?.aborted; clip.loading=false;}
}

export function warmCue(text){
  const clip=cues.get(text);
  if(!clip?.finished) load(clip,session?.signal);
}

export function guideCue(text){
  warmCue(text);
  current=cues.get(text) ?? {text};
  replay.disabled=false;
  play();
}

export function endGuide(){
  stop();
  current=null;
  replay.disabled=true;
}

export function prepare(lines,steps=[],roundCues=[]){
  cues=new Map(steps.map(clip=>[clip.text,{...clip}]));
  clips=lines.map(line=>({...line}));
  // Load in play order so later stories never jump ahead of the opening steps.
  playlist=clips.flatMap((clip,i)=>[clip,...(roundCues[i] ?? []).map(text=>cues.get(text)).filter(Boolean)]);
  prefetch();
}

function play(){
  stop();
  if(!current || muted) return;
  deadline=performance.now()+15000;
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

export function warmingUp(){
  return !muted && context?.state==="running" && clips[0]?.id && !clips[0].finished;
}

export function speak(index){
  current=clips[index];
  replay.disabled=!current;
  play();
}

export function speaking(){
  return Boolean(source || utterance) && performance.now()<deadline;
}

sound.onclick=()=>{
  muted=!muted;
  sound.textContent=muted?"Sound off":"Sound on";
  sound.setAttribute("aria-pressed",String(!muted));
  if(muted){
    session?.abort();
    stop();
  } else {
    if(!context && window.AudioContext) context=new AudioContext();
    context?.resume().catch(()=>{});
    prefetch();
    play();
  }
};
replay.onclick=()=>{
  if(muted) sound.click();
  else play();
};
