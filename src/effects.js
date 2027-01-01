// Recorded cartoon effects, with the original oscillators as a network/audio fallback.
import {audioOut,audioContext} from "./narrator.js";
import {ARCADE_SOUNDS,hitSound,storySound,endingSound} from "../data/sounds.js";
import {plan} from "./spectacle.js";
import {attackTime,keyNote} from "./sound-design.js";

const loaded=new WeakMap();

/** Decode the effects used by these rounds. A failed download can be retried. */
export async function preloadEffects(context=audioContext(),games=[]){
  if(!context) return;
  let clips=loaded.get(context);
  if(!clips){ clips=new Map(); loaded.set(context,clips); }
  const needed=new Set(["newsflash",...ARCADE_SOUNDS]);
  for(const game of games){
    const [,win,miss]=plan(game);
    [hitSound(game),storySound(game),endingSound(win,true,game),endingSound(miss,false,game)].forEach(id=>needed.add(id));
  }
  await Promise.all([...needed].map(async id=>{
    if(!clips.has(id)){
      const task=(async()=>{
        const response=await fetch(new URL(`../assets/sounds/${id}.mp3`,import.meta.url),{signal:AbortSignal.timeout(5000)});
        if(!response.ok) throw Error("Sound unavailable");
        const buffer=await context.decodeAudioData(await response.arrayBuffer());
        return {buffer,attack:attackTime(buffer)};
      })();
      clips.set(id,task);
      try { clips.set(id,await task); } catch { clips.delete(id); }
    } else {
      try { await clips.get(id); } catch { /* The original request handles failure. */ }
    }
  }));
}

function sample({context,to,when,pan},id,rate=1,gain=.46){
  const clip=loaded.get(context)?.get(id);
  if(!clip?.buffer) return false;
  const source=context.createBufferSource(), level=context.createGain();
  source.buffer=clip.buffer;
  source.playbackRate.value=rate;
  level.gain.value=gain;
  source.connect(level);
  const stereo=pan && context.createStereoPanner?.();
  if(stereo){ stereo.pan.value=pan; level.connect(stereo); stereo.connect(to); }
  else level.connect(to);
  source.onended=()=>{ source.disconnect?.(); level.disconnect?.(); stereo?.disconnect?.(); };
  source.start(Math.max(context.currentTime,when-clip.attack/rate));
  return true;
}

const LOUD=.3; // quieter than the host
let noiseBuffer;

/** A note that slides from one pitch to another. */
function note({context,to,when},at,from,until,length,{type="square",gain=1,wobble=0,rate=6}={}){
  const o=context.createOscillator(), g=context.createGain(), t=Math.max(context.currentTime,when+at);
  o.type=type;
  o.frequency.setValueAtTime(from,t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20,until),t+length);
  if(wobble){
    const w=context.createOscillator(), d=context.createGain();
    w.frequency.value=rate; d.gain.value=wobble;
    w.connect(d); d.connect(o.frequency); w.start(t); w.stop(t+length);
  }
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(LOUD*gain,t+.012);
  g.gain.setValueAtTime(LOUD*gain,t+length*.6);
  g.gain.exponentialRampToValueAtTime(.0001,t+length);
  o.connect(g); g.connect(to); o.start(t); o.stop(t+length+.02);
}
/** A burst of filtered noise: cymbals, splats, whooshes. */
function hiss({context,to,when},at,length,from,until,{gain=1,type="bandpass",q=.8}={}){
  if(noiseBuffer?.sampleRate!==context.sampleRate){
    noiseBuffer=context.createBuffer(1,context.sampleRate,context.sampleRate);
    const data=noiseBuffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  }
  const s=context.createBufferSource(), f=context.createBiquadFilter(), g=context.createGain(), t=Math.max(context.currentTime,when+at);
  s.buffer=noiseBuffer; s.loop=true;
  f.type=type; f.Q.value=q;
  f.frequency.setValueAtTime(from,t); f.frequency.exponentialRampToValueAtTime(until,t+length);
  g.gain.setValueAtTime(LOUD*gain,t); g.gain.exponentialRampToValueAtTime(.0001,t+length);
  s.connect(f); f.connect(g); g.connect(to); s.start(t); s.stop(t+length);
}
const thump=(a,at,gain=1.6)=>note(a,at,170,42,.22,{type:"sine",gain});
const splat=(a,at)=>{ thump(a,at,2); hiss(a,at,.28,1800,250,{gain:1.6}); };
const crash=(a,at)=>hiss(a,at,1.1,7000,4200,{gain:.9,type:"highpass"});
const up=2**(1/12);

const ENDINGS={
  orbit(a){ note(a,.05,180,1400,.5,{type:"sine"}); note(a,.6,900,300,.25,{type:"triangle",gain:1.6}); crash(a,.6); },
  grow(a){ for(let i=0;i<4;i++) note(a,i*.23,200+i*90,300+i*120,.18,{type:"triangle"}); splat(a,.95); crash(a,.95); },
  tower(a){ for(let i=0;i<7;i++){ thump(a,.12+i*.14); note(a,.12+i*.14,260*up**(i*2),250*up**(i*2),.1); } crash(a,1); },
  stampede(a){ for(let i=0;i<10;i++) thump(a,i*.085,1); hiss(a,0,.9,400,3200); crash(a,1); },
  disco(a){ for(let i=0;i<5;i++){ thump(a,.1+i*.24); hiss(a,.22+i*.24,.06,8000,8000,{gain:.5}); } },
  page(a){ hiss(a,0,.5,300,2600); thump(a,.5,2); note(a,.75,1900,1900,.35,{type:"triangle",gain:.9}); },
  splat(a){ note(a,0,1500,300,.36,{type:"sine"}); splat(a,.38); note(a,1.1,900,240,1,{type:"sine",gain:.5,wobble:25,rate:9}); },
  fizzle(a){ for(let i=0;i<7;i++) note(a,i*.1,70+i*9,80+i*9,.08,{type:"sawtooth",gain:.7}); hiss(a,.75,.35,2600,500); thump(a,1.35); },
  bury(a){ for(let i=0;i<11;i++) thump(a,.12+i*.095,1.1); note(a,1.35,300,900,.16,{type:"sine"}); note(a,1.6,900,1100,.12,{type:"sine"}); },
  deflate(a){ note(a,.3,330,75,1.4,{type:"sawtooth",gain:.8,wobble:55,rate:31}); thump(a,1.75); },
  melt(a){ note(a,.25,700,90,1.4,{type:"triangle",wobble:30,rate:7}); note(a,1.7,300,700,.09,{type:"sine"}); },
  snail(a){ [392,392,392,523].forEach((f,i)=>note(a,.5+i*.17,f,f,.14,{type:"square",gain:.6})); }
};
function fanfare(a,at){ [523,659,784,1047].forEach((f,i)=>note(a,at+i*.085,f,f,i===3?.5:.09,{gain:.55})); }
function trombone(a,at){ [233,220,208].forEach((f,i)=>note(a,at+i*.24,f,f*.98,.22,{type:"sawtooth",gain:.5})); note(a,at+.72,196,175,.7,{type:"sawtooth",gain:.5,wobble:7}); }

/** Never let a missing or blocked sound stop the game. */
const safely=(play,a,wait=0)=>{
  try {
    a??=audioOut();
    if(!a) return;
    const cue=typeof wait==="object" && wait ? wait : {wait};
    const when=Number.isFinite(cue.audioTime)?cue.audioTime:a.context.currentTime+Math.max(0,cue.wait??0);
    play({context:a.context,to:a.to,when,beatSeconds:cue.beatSeconds,key:cue.key,pan:cue.pan});
  } catch { /* Silence is fine. */ }
};

export const sounds=Object.keys(ENDINGS);
// `out` sends the sound somewhere else: the highlight reel records its own. `wait` is the time to the beat, in seconds.
export const playTitle=(out,wait,game)=>safely(a=>{
  if(a.beatSeconds && a.when-a.context.currentTime>=a.beatSeconds*.5){
    // A little rolling fill leads into the title's impact on the beat.
    hiss(a,-a.beatSeconds*.5,.08,1800,4800,{gain:.42});
    hiss(a,-a.beatSeconds*.25,.06,2400,6500,{gain:.55});
  }
  if(sample(a,storySound(game)) || sample(a,"newsflash")) return;
  const hit=a.beatSeconds?0:.3;
  if(hit) hiss(a,0,.3,300,3000);
  thump(a,hit,2); crash(a,hit);
},out,wait);
/** A successful beat adds a bright arcade reward; consecutive beats climb in pitch and intensity. */
export const playGroove=(streak,out,wait)=>safely(a=>{
  if(streak<1) return;
  const level=Math.min(5,streak), gain=.28+level*.035;
  const combo=level>=3;
  if(a.key && a.beatSeconds){
    const degree=[0,1,2,4,7][level-1], step=a.beatSeconds/4, f=keyNote(a.key,degree);
    note(a,0,f,f,Math.max(.075,step*.9),{type:"triangle",gain:gain*1.3});
    const next=keyNote(a.key,degree+(combo?2:1));
    note(a,step,next,next,Math.max(.09,step*1.4),{type:"triangle",gain:gain*1.1});
    if(combo){ const top=keyNote(a.key,degree+4); note(a,step*2,top,top,step*1.5,{type:"triangle",gain}); }
    return;
  }
  if(sample(a,combo?"arcade-combo":"arcade-hit",up**(combo?level:(level-1)*2),gain)) return;
  if(combo && sample(a,"arcade-hit",up**((level-1)*2),gain)) return;
  const f=784*up**(Math.min(4,streak-1)*2);
  [1,up**4,up**7,2].forEach((x,i)=>note(a,i*.045,f*x,f*x,i===3?.28:.07,{type:"triangle",gain:.8}));
},out,wait);
/** Each rep sounds higher than the one before. */
export const playHit=(number,out,wait,game)=>safely(a=>{
  const rate=a.beatSeconds?[.99,1.035,.975,1.06,1.015][(Math.max(1,number)-1)%5]:1+Math.min(5,Math.max(0,number-1))*.045;
  if(sample(a,hitSound(game),rate)) return;
  const f=330*up**(Math.min(12,number)*2); thump(a,0,2); note(a,0,f,f*2,.13,{gain:.7}); hiss(a,0,.16,5000,1500,{gain:.7});
},out,wait);
export const playEnding=(name,won,out,wait,game)=>safely(a=>{
  const victory=won && game;
  const themed=sample(a,endingSound(name,won,game),1,victory ? .28 : .46);
  if(!themed) ENDINGS[name]?.(a);
  if(victory){
    // Count every on-beat rep in the round, including the one that won it.
    const beats=Math.min(5,Math.max(0,game.onBeat??0));
    const perfect=beats>=2 && beats>=game.target;
    const reward={...a,when:a.when+(a.beatSeconds??.24)*.25,pan:0};
    const gain=.36+beats*.035;
    if(a.key && a.beatSeconds){
      const step=a.beatSeconds/4, octave=beats>=3?5:4;
      [0,2,4,7].forEach((degree,i)=>{
        const f=keyNote(a.key,degree,octave);
        note(reward,i*step,f,f,step*(i===3?2.1:.85),{type:"triangle",gain:gain*1.3});
      });
      // The perfect-round resolution adds a tonic chord, using the track's mode.
      if(perfect) for(const degree of [2,4]){
        const f=keyNote(a.key,degree,octave);
        note(reward,3*step,f,f,step*2.1,{type:"triangle",gain:gain*.8});
      }
      return;
    }
    if(perfect && sample(reward,"arcade-perfect",1,gain)) return;
    if(sample(reward,"arcade-win",up**(beats/2),gain)) return;
    fanfare(a,.35);
  } else if(!themed) won?fanfare(a,.72):trombone(a,1);
},out,wait);

/** Three brief ticks in the final three beats, rising toward the last one. */
export const playCountdown=(remaining,out,when)=>safely(a=>{
  if(remaining<1 || remaining>3) return;
  const f=a.key?keyNote(a.key,[7,4,0][remaining-1]):[1047,784,523][remaining-1];
  note(a,0,f,f,.065,{type:"triangle",gain:.48});
},out,when);
