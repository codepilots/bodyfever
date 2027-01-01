// Turns the reel's canvas and sound into a video file. Some browsers (Chromium on Linux, Firefox)
// cannot record AAC sound, and X refuses a video without it. There, an encoder written in
// WebAssembly makes the file instead. It is only downloaded when it is needed, and nothing is uploaded.
const ENCODER="https://cdn.jsdelivr.net/npm/h264-mp4-encoder@2.1.0/dist/index.mjs";
const FRAME=1/31; // seconds: no more than about 30 pictures a second
const WAITING=45; // pictures in the queue before a slow computer skips some

/** H.264 in MP4 is the most widely accepted, so it comes first. Some browsers cannot record AAC sound. */
export function videoType(supported=type=>globalThis.MediaRecorder?.isTypeSupported(type)){
  return ["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/mp4;codecs=avc1.42E01F,opus","video/mp4","video/webm;codecs=vp9,opus","video/webm"].find(t=>supported(t)) ?? null;
}
export const recordsAac=type=>Boolean(type?.includes("mp4a"));

/** The browser's own recorder. */
function builtIn(canvas,audio,type){
  const stream=canvas.captureStream(30), chunks=[];
  if(audio) for(const track of audio.stream.getAudioTracks()) stream.addTrack(track.clone());
  const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6e6});
  const failed=new Promise((_,reject)=>{ recorder.onerror=()=>reject(Error("The recording stopped")); });
  failed.catch(()=>{});
  recorder.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
  return {
    failed, start(){ recorder.start(1000); }, frame(){},
    pause(){ if(recorder.state==="recording") recorder.pause(); },
    resume(){ if(recorder.state==="paused") recorder.resume(); },
    async finish(){
      await new Promise(resolve=>{ recorder.onstop=resolve; recorder.stop(); });
      if(!chunks.length) throw Error("The recording is empty");
      return new Blob(chunks,{type:type.split(";")[0]});
    },
    close(){ if(recorder.state!=="inactive") recorder.stop(); stream.getTracks().forEach(track=>track.stop()); },
  };
}

/** Join the recorded pieces, cut or filled with silence to last as long as the picture. */
export function joinSound(pieces,samples){
  return [0,1].map(channel=>{
    const all=new Float32Array(samples);
    let at=0;
    for(const piece of pieces){
      if(at>=samples) break;
      const part=piece[channel] ?? piece[0];
      all.set(part.subarray(0,samples-at),at);
      at+=part.length;
    }
    return all;
  });
}

const tap=`registerProcessor("tap",class extends AudioWorkletProcessor{
  constructor(){ super(); this.on=this.over=false; this.port.onmessage=e=>Object.assign(this,e.data); }
  process([input]){ if(this.on && input.length) this.port.postMessage(input.map(c=>c.slice())); return !this.over; }
})`;

/** Our own: H.264 and AAC in an MP4. */
async function encoded(canvas,audio){
  const {context}=audio, script=URL.createObjectURL(new Blob([tap],{type:"text/javascript"}));
  let ear, encoder, fail;
  try {
    const slow=new Promise((_,reject)=>setTimeout(reject,20000,Error("The encoder took too long")));
    const [{createH264MP4WorkerEncoder}]=await Promise.race([Promise.all([import(ENCODER),context.audioWorklet.addModule(script)]),slow]);
    encoder=await createH264MP4WorkerEncoder({width:canvas.width,height:canvas.height,frameRate:30,kbps:6000,speed:4,groupOfPictures:30,
      workers:Math.min(4,Math.max(1,(navigator.hardwareConcurrency ?? 2)-1))});
    ear=new AudioWorkletNode(context,"tap",{channelCount:2,channelCountMode:"explicit"});
  } catch(error) { encoder?.delete(); throw error; }
  finally { URL.revokeObjectURL(script); }
  const failed=new Promise((_,reject)=>{ fail=reject; });
  failed.catch(()=>{});
  const pieces=[], listen=on=>ear.port.postMessage({on});
  ear.port.onmessage=e=>pieces.push(e.data);
  audio.from.connect(ear);
  ear.connect(context.destination); // silent, but it keeps the node running
  let last=0, waiting=0;
  return {
    failed, start(){ listen(true); }, pause(){ listen(false); }, resume(){ listen(true); },
    frame(t){
      if(t-last<FRAME || waiting>WAITING) return;
      waiting++;
      encoder.addFrame(canvas,{duration:t-last}).then(()=>{ waiting--; },fail);
      last=t;
    },
    async finish(){
      listen(false);
      await new Promise(resolve=>setTimeout(resolve,60)); // the last pieces are on their way
      if(!last || !pieces.length) throw Error("The recording is empty");
      await encoder.addAudio({data:joinSound(pieces,Math.round(last*context.sampleRate)),sampleRate:context.sampleRate});
      return new Blob([await encoder.finalize()],{type:"video/mp4"});
    },
    close(){ ear.port.postMessage({on:false,over:true}); audio.from.disconnect(ear); ear.disconnect(); encoder.delete(); },
  };
}

/** The best recorder for this browser. `simple` uses the browser's own, whatever it can do. */
export async function createRecorder(canvas,audio,{simple=false}={}){
  const type=videoType();
  if(!type || !canvas.captureStream) throw Error("This browser cannot record video");
  if(audio && !simple && !recordsAac(type)){
    try { return Object.assign(await encoded(canvas,audio),{ours:true}); }
    catch(error) { console.warn("Using the browser's own recorder:",error.message); }
  }
  return builtIn(canvas,audio,type);
}
