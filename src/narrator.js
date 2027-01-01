// Unlock audio from the show button. Decode ahead so exercise cues start promptly.
let context, source, utterance, current, clips=[], session, deadline=0;
let muted=false;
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
    while(next<clips.length && !controller.signal.aborted){
      const clip=clips[next++];
      if(clip.buffer || !clip.id) continue;
      try {
        const response=await fetch("/api/speech?id="+encodeURIComponent(clip.id),{
          signal:controller.signal
        });
        if(response.ok) clip.buffer=await context.decodeAudioData(await response.arrayBuffer());
      } catch { /* A browser voice can cover a late or missing clip. */ }
      finally {clip.finished=true;}
    }
  }
  await Promise.all([worker(),worker()]);
}

export function prepare(lines){
  clips=lines.map(line=>({...line}));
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
