// The show's music, and the clock that everything else keeps time with. The track arrives as
// an ordinary file, so the beat is found here by listening to it.
import {findKey,audioBeat,accentMusic} from "./sound-design.js";

export const SPARE={url:"/assets/music/spare.mp3",bpm:132,title:"Bullseye Bounce"};
const HOP=.005; // seconds

/** How hard the low end hits, moment by moment. Kicks stand out as peaks. */
function kicks(data,rate){
  const hop=Math.round(HOP*rate), n=Math.floor(data.length/hop), power=new Float32Array(n), out=new Float32Array(n), a=1-Math.exp(-2*Math.PI*120/rate);
  let y=0, z=0;
  for(let i=0;i<n;i++){
    let sum=0;
    for(let k=i*hop,e=k+hop;k<e;k++){ y+=(data[k]-y)*a; z+=(y-z)*a; sum+=z*z; }
    power[i]=sum/hop;
  }
  // Average over a whole bass wave, or its ripple looks like drumming. Then keep only the jumps up.
  const level=i=>{ let sum=0; for(let k=i;k<i+5;k++) sum+=power[k] ?? 0; return Math.sqrt(sum/5); };
  for(let i=0;i<n;i++) out[i]=Math.max(0,level(i)-(i>3?level(i-4):0));
  const sorted=Float32Array.from(out).sort(), floor=sorted[Math.floor(n*.8)], top=sorted[Math.floor(n*.985)] || 1;
  for(let i=0;i<n;i++) out[i]=Math.min(1,Math.max(0,(out[i]-floor)/(top-floor)));
  return {out,step:hop/rate};
}

/**
 * Find the beat. `about` is the speed the composer gave, which is close but not always exact.
 * Returns the speed, the first downbeat in seconds, and how clear the beat is (0 to 1).
 */
export function findBeat(data,rate,about){
  const {out,step}=kicks(data,rate);
  let total=0;
  for(const x of out) total+=x;
  const pull=bpm=>{
    const w=2*Math.PI*bpm/60*step;
    let re=0, im=0;
    for(let i=0;i<out.length;i++) if(out[i]){ re+=out[i]*Math.cos(w*i); im+=out[i]*Math.sin(w*i); }
    return {size:Math.hypot(re,im)/(total || 1),angle:Math.atan2(im,re)};
  };
  let best={size:-1};
  const look=(from,to,by)=>{ for(let bpm=from;bpm<=to;bpm+=by){ const p=pull(bpm); if(p.size>best.size) best={...p,bpm}; } };
  look(about*.97,about*1.03,.1);
  look(best.bpm-.1,best.bpm+.1,.01);
  const beat=60/best.bpm;
  let offset=((best.angle/(2*Math.PI))%1+1)%1*beat;
  if(beat-offset<.06) offset-=beat; // a track that starts right on the beat
  // The first beat with a real kick is taken as the "one".
  const peak=t=>{ let p=0; for(let i=Math.max(0,Math.floor((t-.04)/step));i<(t+.05)/step;i++) p=Math.max(p,out[i] ?? 0); return p; };
  const strong=[...Array(32)].map((_,i)=>peak(offset+i*beat)), limit=Math.max(...strong)*.4;
  return {bpm:best.bpm,offset:Math.max(0,offset+Math.max(0,strong.findIndex(x=>x>limit))*beat),clear:best.size};
}

/** The longest stretch of whole phrases that can go round and round, leaving out any fade at the end. */
export function findLoop(data,rate,{bpm,offset}){
  const bar=240/bpm, loud=t=>{ let s=0, n=0; for(let i=Math.floor(t*rate),e=Math.min(data.length,Math.floor((t+bar)*rate));i<e;i+=7){ s+=data[i]**2; n++; } return Math.sqrt(s/(n || 1)); };
  let bars=Math.floor((data.length/rate-offset+.02)/bar);
  const levels=[...Array(Math.max(0,bars))].map((_,i)=>loud(offset+i*bar)), usual=[...levels].sort((a,b)=>a-b)[levels.length>>1];
  while(bars>8 && levels[bars-1]<usual*.5) bars--;
  const phrase=bars>=16?8:bars>=4?4:1;
  bars-=bars%phrase;
  return {start:offset,end:offset+bars*bar,bars};
}

/** Time in beats. Before the music plays, or without any, an ordinary clock stands in. */
export function createClock(bpm=SPARE.bpm){
  let origin=null, read=null;
  const clock={
    bpm,
    follow(source,speed){ read=source; clock.bpm=speed; },
    release(now){ if(read){ origin=now-read(now)*60000/clock.bpm; read=null; } },
    beats(now){ if(read) return read(now); origin??=now; return (now-origin)*clock.bpm/60000; },
    /** The next moment that is a whole number of `every` beats, at or after `now`. */
    next(now,every=1){ const b=clock.beats(now); return now+(Math.ceil(b/every-1e-3)*every-b)*60000/clock.bpm; },
    /** 1 on the beat, fading to 0 before the next one. For things that bounce. */
    pulse(now){ const b=clock.beats(now); return (1-(b-Math.floor(b)))**3; }
  };
  return clock;
}

/** Decode a track and get it ready to loop. */
export async function readTrack(context,bytes,{bpm,title}){
  // Five minutes of full-quality sound is over 100 MB in memory, so phones unpack a lighter copy.
  const small=globalThis.matchMedia?.("(pointer: coarse)").matches && globalThis.OfflineAudioContext;
  const buffer=await (small?new OfflineAudioContext(2,1,32000):context).decodeAudioData(bytes), {length,sampleRate}=buffer, data=new Float32Array(length);
  for(let side=0;side<buffer.numberOfChannels;side++){ const d=buffer.getChannelData(side); for(let i=0;i<length;i++) data[i]+=d[i]/buffer.numberOfChannels; }
  const beat=findBeat(data,sampleRate,bpm), loop=findLoop(data,sampleRate,beat);
  if(beat.clear<.15 || loop.bars<8 || beat.bpm<115 || beat.bpm>142) throw Error("No steady beat");
  let power=0;
  for(let i=0;i<length;i+=5) power+=data[i]**2;
  return {buffer,title,...beat,loop,key:findKey(data,sampleRate),level:.1/Math.sqrt(power/(length/5) || 1)};
}

/** The sound of the track: a little brighter and denser than it arrives. */
export function deck(context,to,track){
  const level=context.createGain(), accent=context.createGain(), glue=context.createDynamicsCompressor(), air=context.createBiquadFilter(), source=context.createBufferSource();
  glue.threshold.value=-20; glue.ratio.value=3; glue.attack.value=.01; glue.release.value=.14;
  air.type="highshelf"; air.frequency.value=7000; air.gain.value=2.5;
  Object.assign(source,{buffer:track.buffer,loop:true,loopStart:track.loop.start,loopEnd:track.loop.end});
  source.connect(air); air.connect(glue); glue.connect(level); level.connect(accent); accent.connect(to);
  level.gain.value=0;
  accent.gain.value=1;
  return {source,level,accent};
}

/** Plays the track under the show, and moves the clock onto it. */
export function createMusic(clock){
  let playing=null, loud=0;
  return {
    get playing(){ return Boolean(playing); },
    start(context,track){
      this.stop();
      const {source,level,accent}=deck(context,context.destination,track), at=context.currentTime+.08;
      source.start(at,track.loop.start);
      playing={context,source,level,accent,track,origin:at};
      loud=0;
      const late=context.outputLatency || context.baseLatency || 0;
      const raw=now=>(context.currentTime-at-late-(performance.now()-now)/1000)*track.bpm/60;
      // It may join part-way through a round, so carry on from the same count.
      const now=performance.now();
      let shift=Math.ceil(clock.beats(now)-raw(now)-.05), last=null, stalled=false;
      clock.follow(now=>{
        // A phone call can stop the sound. Keep counting, then step back in on a beat.
        const counted=last && last.beat+(now-last.now)*track.bpm/60000;
        if(context.state!=="running" && last){ stalled=true; return counted; }
        let beat=raw(now)+shift;
        if(stalled){ const jump=Math.ceil(counted-beat-.05); shift+=jump; beat+=jump; stalled=false; }
        last={beat,now};
        return beat;
      },track.bpm);
    },
    /** Render cues against the music's sample clock. Only the visual time includes device latency. */
    cue(now,division=.25,lead=.025){
      if(!playing || playing.context.state!=="running"){
        const at=clock.next(now+lead*1000,division);
        return {at,wait:(at-now)/1000,beatSeconds:60/clock.bpm};
      }
      const {context,track,origin}=playing, time=context.currentTime;
      const cue=audioBeat(time,origin,track.bpm,division,lead);
      const late=context.outputLatency || context.baseLatency || 0;
      return {...cue,at:performance.now()+(cue.audioTime-time+late)*1000,key:track.key};
    },
    accent(cue,level=.72,duration=.18){
      if(playing && Number.isFinite(cue.audioTime)) accentMusic(playing.accent.gain,playing.context.currentTime,cue.audioTime,level,duration);
    },
    /** `want` is 1 for full volume, less while the host is talking. */
    volume(want){
      if(!playing || want===loud) return;
      const {context,level,track}=playing;
      level.gain.setTargetAtTime(want*track.level,context.currentTime,want<loud?.05:.22);
      loud=want;
    },
    stop(){
      if(!playing) return;
      const {context,source,level}=playing;
      clock.release(performance.now());
      level.gain.cancelScheduledValues(context.currentTime);
      level.gain.setTargetAtTime(0,context.currentTime,.12);
      source.stop(context.currentTime+.7);
      playing=null;
    }
  };
}
