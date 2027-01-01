// The highlight reel: films the player during each round, then cuts a tall video together
// at the end of the show. Everything happens in the browser. Nothing is uploaded: the
// player gets a file, and posts it themselves.
import {createSpectacle,plan} from "./spectacle.js";
import {playEnding,playHit,playTitle,preloadEffects} from "./effects.js";

const ACTION=2.4, ENDING=2.8, COVER=2, CREDITS=2.8; // seconds
const SIZE=540, GAP=80; // pixels, milliseconds between frames
const clean=line=>line.replace(/^(Relax|Stand up)\. /,"");

/** Films the last moments of each round, and the player's reaction to the ending. */
export function createFilm(){
  const scenes=[];
  let scene=null, last=0, busy=0;
  const pad=document.createElement("canvas");
  pad.width=pad.height=SIZE;
  const c=pad.getContext("2d");
  return {
    scenes,
    start(game){ scene={game,frames:[],hits:[],end:null}; },
    hit(number,now){ scene?.hits.push({number,at:now}); },
    finish(result,now){ if(scene){ Object.assign(scene,result,{end:now}); scenes.push(scene); } },
    /** `shot` is {source,mirror,photo}: the avatar's canvas, or the camera picture. */
    grab(shot,now){
      if(!scene || !shot || now-last<GAP || busy>2 || (scene.end && now>scene.end+ENDING*1000)) return;
      const {source,mirror,photo}=shot, w=source.videoWidth || source.width, h=source.videoHeight || source.height;
      if(!w || !h) return;
      last=now;
      scene.photo=Boolean(photo);
      c.setTransform(1,0,0,1,0,0);
      c.clearRect(0,0,SIZE,SIZE);
      c.save();
      if(photo){ c.beginPath(); c.roundRect(0,0,SIZE,SIZE,50); c.clip(); }
      if(mirror){ c.translate(SIZE,0); c.scale(-1,1); }
      // A photo fills the square. The avatar keeps its full height.
      const k=SIZE/(photo?Math.min(w,h):h);
      c.drawImage(source,(SIZE-w*k)/2,(SIZE-h*k)/2,w*k,h*k);
      c.restore();
      if(photo){ c.beginPath(); c.roundRect(9,9,SIZE-18,SIZE-18,44); c.lineWidth=18; c.strokeStyle="#fff8db"; c.stroke(); }
      const frame={at:now,blob:null}, {frames,end}=scene;
      frames.push(frame);
      while(!end && frames[0].at<now-ACTION*1000-200) frames.shift();
      busy++;
      pad.toBlob(blob=>{ frame.blob=blob; busy--; },"image/webp",.85);
    }
  };
}

/** The order of shots, with the second each one starts. */
export function storyboard(scenes){
  let at=0;
  const shots=[], add=(kind,length,scene)=>{ shots.push({kind,length,scene,at}); at+=length; };
  add("cover",COVER);
  for(const scene of scenes){
    add("action",ACTION,scene);
    // Leave room for the host to finish the joke.
    add("ending",Math.min(4,Math.max(ENDING,.95+(scene.speech?.duration ?? 0))),scene);
  }
  add("credits",CREDITS);
  return {shots,length:at};
}

/** H.264 in MP4 is the most widely accepted, so it comes first. Some browsers cannot record AAC sound. */
export function videoType(supported=type=>globalThis.MediaRecorder?.isTypeSupported(type)){
  return ["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/mp4;codecs=avc1.42E01F,opus","video/mp4","video/webm;codecs=vp9,opus","video/webm"].find(t=>supported(t)) ?? null;
}

/** Plays the reel on `canvas` while recording it. Resolves to a video Blob. */
export async function makeReel(canvas,{scenes,cover,credits,audio,onProgress=()=>{},signal}){
  const type=videoType();
  if(!type || !canvas.captureStream) throw Error("This browser cannot record video");
  canvas.width=720; canvas.height=1280;
  const puppet=document.createElement("canvas");
  puppet.width=puppet.height=SIZE;
  const pen=puppet.getContext("2d");
  let current=null;
  const spectacle=createSpectacle(canvas,puppet,{fixed:true,shown:()=>Boolean(current?.pictures?.length),photo:()=>current?.photo});
  const {shots,length}=storyboard(scenes);

  const load=scene=>scene.loading ??= Promise.all(scene.frames.filter(f=>f.blob).map(async f=>({at:f.at,image:await createImageBitmap(f.blob)})))
    .then(pictures=>{ scene.pictures=pictures; },()=>{ scene.pictures=[]; });
  const drop=scene=>{ scene?.pictures?.forEach(p=>p.image.close()); if(scene) scene.pictures=scene.loading=null; };
  const pose=(scene,at)=>{
    if(!scene.pictures?.length) return;
    const picture=scene.pictures.findLast(p=>p.at<=at) ?? scene.pictures[0];
    pen.clearRect(0,0,SIZE,SIZE);
    pen.drawImage(picture.image,0,0);
  };

  const stream=canvas.captureStream(30);
  if(audio) for(const track of audio.stream.getAudioTracks()) stream.addTrack(track);
  const chunks=[], recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6e6});
  recorder.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
  if(scenes[0]) await load(scenes[0]);
  if(audio) await preloadEffects(audio.context,scenes.map(scene=>scene.game));

  const draw=(shot,t,cues)=>{
    const {kind,scene}=shot;
    current=scene ?? null;
    const once=(name,play)=>{ if(!cues.has(name)){ cues.add(name); play(); } };
    if(kind==="cover"){ once("title",()=>playTitle(audio)); spectacle.cover(cover,t); }
    else if(kind==="credits"){ once("title",()=>playEnding("page",true,audio)); spectacle.credits(credits,t); }
    else if(kind==="action"){
      const now=scene.end-(ACTION-t)*1000, hit=scene.hits.findLast(h=>h.at<=now);
      if(t>.05) once("title",()=>playTitle(audio,0,scene.game));
      if(hit && now-hit.at<750) once("hit"+hit.number,()=>playHit(hit.number,audio,0,scene.game));
      pose(scene,now);
      spectacle.action(scene.game,t,hit && {number:hit.number,t:(now-hit.at)/1000});
    } else {
      const [,win,miss]=plan(scene.game);
      once("ending",()=>playEnding(scene.won?win:miss,scene.won,audio,0,scene.game));
      if(t>.75) once("joke",()=>audio?.say(scene.speech));
      pose(scene,scene.end+t*1000);
      spectacle.ending(scene.game,scene.won,clean(scene.line),"",t);
    }
  };

  try {
    await new Promise((resolve,reject)=>{
      let began=performance.now(), hidden=0, index=0, cues=new Set(), frame;
      const end=(settle,value)=>{
        cancelAnimationFrame(frame);
        document.removeEventListener("visibilitychange",look);
        settle(value);
      };
      // Browsers stop drawing hidden pages, so stop the clock too.
      const look=()=>{
        if(document.hidden){ hidden=performance.now(); if(recorder.state==="recording") recorder.pause(); }
        else if(hidden){ began+=performance.now()-hidden; hidden=0; if(recorder.state==="paused") recorder.resume(); }
      };
      const tick=()=>{
        try {
          if(signal?.aborted) return end(reject,Error("stopped"));
          if(hidden){ frame=requestAnimationFrame(tick); return; }
          const t=(performance.now()-began)/1000;
          while(index<shots.length && t>=shots[index].at+shots[index].length){
            const old=shots[index++], next=shots[index+1];
            cues=new Set();
            if(old.kind==="ending") drop(old.scene);
            if(next?.kind==="action") load(next.scene);
          }
          if(index>=shots.length) return end(resolve);
          draw(shots[index],t-shots[index].at,cues);
          onProgress(t/length,Math.ceil(length-t));
          frame=requestAnimationFrame(tick);
        } catch(error) { end(reject,error); }
      };
      recorder.onerror=()=>end(reject,Error("The recording stopped"));
      document.addEventListener("visibilitychange",look);
      recorder.start(1000);
      tick();
      if(document.hidden) look();
    });
    await new Promise(resolve=>{ recorder.onstop=resolve; recorder.stop(); });
  } finally {
    if(recorder.state!=="inactive") recorder.stop();
    stream.getTracks().forEach(track=>track.stop());
    scenes.forEach(drop);
  }
  if(!chunks.length) throw Error("The recording is empty");
  return new Blob(chunks,{type:type.split(";")[0]});
}

/** Words to post with the reel. X gets a version that fits its limit. */
export function caption({headline,wins,rounds,stories,live,past},site){
  const opening=`${headline}! I won ${wins} of ${rounds} ${rounds===1?"round":"rounds"} on Bodyfever, the game show you play by moving.`;
  const end=(live?"\n\nNews: Wikipedia contributors, CC BY-SA 4.0.":"")+"\n#Bodyfever";
  if(site==="x") return opening+end;
  return opening+(stories.length?(past?"\n\nIn the news that day:\n":"\n\nIn today's news:\n")+stories.map(s=>"• "+s).join("\n"):"")+end;
}

export const SITES={
  x:{name:"X",open:text=>"https://x.com/intent/tweet?"+new URLSearchParams({text})},
  instagram:{name:"Instagram",open:()=>"https://www.instagram.com/"},
  youtube:{name:"YouTube",open:()=>"https://www.youtube.com/upload"},
  tiktok:{name:"TikTok",open:()=>"https://www.tiktok.com/upload"}
};

/**
 * Websites cannot put a video straight into these apps. A phone's share sheet can, so use it
 * there. Elsewhere: save the video, copy the words, and open the site's own upload page.
 */
export async function post(site,file,text,{nav=navigator,touch=matchMedia("(pointer: coarse)").matches,save,open=url=>window.open(url,"_blank","noopener")}){
  const {name,open:link}=SITES[site];
  if(touch && nav.canShare?.({files:[file]})){
    try { await nav.share({files:[file],text}); return ""; }
    catch(error) { if(error.name==="AbortError") return ""; /* Fall through to saving it. */ }
  }
  const copied=nav.clipboard?.writeText(text).then(()=>true,()=>false);
  save();
  open(link(text));
  return `Video saved${await copied?" and words copied":""}. Add the video to your post on ${name}.`;
}
