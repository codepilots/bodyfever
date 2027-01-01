// Shared musical timing and tuning for the live show and the highlight reel.
const TAU=2*Math.PI;
const mod=(n,d)=>(n%d+d)%d;

/** Estimate the tonal centre from a few short windows across the decoded song.
 * Goertzel bins measure notes instead of mistaking drum transients for harmony. */
export function findKey(data,rate){
  const stride=Math.max(1,Math.floor(rate/8000)), sampleRate=rate/stride, size=2048;
  const span=size*stride, samples=new Float32Array(size), chroma=new Float64Array(12);
  if(data.length<span*2) return null;
  const windows=12, coefficients=[];
  for(let midi=36;midi<=83;midi++) coefficients.push(2*Math.cos(TAU*440*2**((midi-69)/12)/sampleRate));
  for(let w=0;w<windows;w++){
    const start=Math.floor((data.length-span)*(w+.5)/windows);
    let energy=0;
    for(let i=0;i<size;i++){
      const x=data[start+i*stride]*(.5-.5*Math.cos(TAU*i/(size-1)));
      samples[i]=x; energy+=x*x;
    }
    if(energy<.01) continue;
    const powers=coefficients.map(coefficient=>{
      let a=0,b=0;
      for(const x of samples){ const next=x+coefficient*a-b; b=a; a=next; }
      return Math.sqrt(Math.max(0,a*a+b*b-coefficient*a*b));
    });
    // Use local spectral peaks, to avoid counting adjacent bins of one note twice.
    const peak=Math.max(...powers);
    for(let i=0;i<powers.length;i++) if(powers[i]>peak*.08 && powers[i]>=(powers[i-1]??0) && powers[i]>=(powers[i+1]??0)) chroma[i%12]+=powers[i]/peak;
  }
  const total=chroma.reduce((a,b)=>a+b,0);
  if(total<3) return null;
  // Require a real tonic and an audible third before making a tonal claim.
  const candidates=[];
  for(let root=0;root<12;root++) for(const minor of [false,true]){
    const scale=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
    const note=offset=>chroma[(root+offset)%12]/total;
    const tonal=scale.reduce((sum,offset)=>sum+note(offset),0);
    const score=tonal+.24*note(0)+.12*note(minor?3:4)+.09*note(7)-.15*note(minor?4:3);
    candidates.push({root,minor,score,tonal,third:note(minor?3:4)});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const [best,second]=candidates;
  return best.tonal>.75 && best.third>.025 && best.score-second.score>.025?{root:best.root,minor:best.minor}:null;
}

/** The next subdivision in the playback timeline. Time is in AudioContext seconds. */
export function audioBeat(now,origin,bpm,division=1,lead=.025){
  const beatSeconds=60/bpm, step=division*beatSeconds;
  const audioTime=origin+Math.ceil((now+lead-origin)/step-1e-7)*step;
  return {audioTime,beatSeconds};
}

/** A separate gain stage lets a hit briefly cut through without undoing voice ducking. */
export function accentMusic(gain,now,at,level=.72,duration=.18){
  if(!gain) return;
  const start=Math.max(now,at-.012);
  gain.cancelScheduledValues(start);
  gain.setTargetAtTime(level,start,.012);
  gain.setTargetAtTime(1,Math.max(start,at)+duration,.08);
}

/** First audible attack of a trimmed clip. Keep it within the short scheduling lead. */
export function attackTime(buffer){
  if(!buffer?.getChannelData || !buffer.sampleRate) return 0;
  const data=buffer.getChannelData(0), hop=Math.max(1,Math.round(buffer.sampleRate*.005));
  const levels=[];
  for(let i=0;i<Math.min(data.length,hop*20);i+=hop){
    let power=0;
    for(let j=i;j<Math.min(i+hop,data.length);j++) power+=data[j]*data[j];
    levels.push(Math.sqrt(power/hop));
  }
  const threshold=Math.max(.003,Math.max(...levels)*.15);
  const first=levels.findIndex(level=>level>=threshold);
  return first<0?0:Math.min(.025,first*hop/buffer.sampleRate);
}

/** The position of the story prop in the playfield, with conservative stereo width. */
export function propPan(game,progress=0,number=0,position=.5){
  const key=game?.key;
  if(key==="race") return Math.max(-.55,Math.min(.55,progress*1.1-.55));
  if(key==="wave") return Math.max(-.55,Math.min(.55,(position-.5)*1.1));
  if(key==="kick") return number%2?.45:-.45;
  if(key==="dodge") return .35;
  if(key==="shove") return .25+Math.min(1,progress)*.3;
  if(["inflate","eavesdrop"].includes(key)) return -.4;
  if(["launch","press","smash","reel","freeze","beat","charge","twist","step","flamingo","singalong","punch"].includes(key)) return .4;
  return 0;
}

/** Use notes from the detected key for a rising, original arcade reward. */
export function keyNote(key,degree,octave=5){
  const scale=key.minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
  const midi=12*(octave+1)+key.root+scale[mod(degree,7)]+12*Math.floor(degree/7);
  return 440*2**((midi-69)/12);
}
