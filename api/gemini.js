// One small client for Gemini's generateContent endpoint.
import {count} from "./usage.js";

const usual=["gemini-3.5-flash-lite","gemini-3.1-flash-lite"];
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/** Returns the model's content. Busy replies are retried, then the next model is tried. */
export async function ask(key,body,{signal,pause=1500,models=usual,timeout=30000,job}={}) {
  for(let attempt=0;attempt<5;attempt++){
    const model=models[attempt<3?0:1];
    let status=0;
    try {
      const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
        method:"POST",signal:AbortSignal.any([AbortSignal.timeout(timeout),...(signal?[signal]:[])]),
        headers:{"x-goog-api-key":key,"Content-Type":"application/json"},body:JSON.stringify(body)});
      status=response.status;
      if(response.ok){
        const reply=await response.json(), content=reply.candidates?.[0]?.content;
        count(model,reply.usageMetadata,job);
        if(content?.parts?.length) return content;
      }
    } catch { /* Timed out or dropped. Never expose provider errors. */ }
    if(signal?.aborted || [400,401,403].includes(status)) break;
    await wait(pause*(attempt+1));
  }
  throw Error("Gemini unavailable");
}
export const calls=content=>content.parts.filter(p=>p.functionCall).map(p=>p.functionCall);
