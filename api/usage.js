// Keeps count of what Gemini costs: tokens in and out for every request, by model and by job.
// One line per request in .cache/usage/, never the prompts, the replies or the key.
import {appendFile,mkdir,readFile} from "node:fs/promises";

// US dollars per million tokens, from https://ai.google.dev/gemini-api/docs/pricing on 2027-01-01.
export const PRICES={
  "gemini-3.5-flash-lite":{in:.3,cached:.03,out:2.5},
  "gemini-3.1-flash-lite":{in:.25,cached:.025,out:1.5,audio:.5},
  "gemini-helium":{in:1.5,cached:.075,out:7.5},
  "gemini-4-neon":{in:3,cached:.15,out:15},
  "gemini-3.8-flash-lite-tts":{in:1,cached:1,out:12},
  "lyria-4":{request:.1},
};
const folder=new URL("../.cache/usage/",import.meta.url);

/** Both of Google's ways of reporting usage, as {in,cached,out}. Thinking counts as output. */
export function tokens(u={}){
  const n=(...names)=>names.map(name=>Number(u[name])).find(Number.isFinite) ?? 0;
  return {in:n("promptTokenCount","total_input_tokens"),cached:n("cachedContentTokenCount","total_cached_tokens"),
    out:n("candidatesTokenCount","total_output_tokens")+n("thoughtsTokenCount","total_thought_tokens")};
}
/** Null for a model whose price we don't know, so it is never counted as free. */
export function cost(model,t){
  const p=PRICES[model];
  if(!p) return null;
  return p.request ?? ((t.in-t.cached)*p.in+t.cached*p.cached+t.out*p.out)/1e6;
}

let queue=Promise.resolve();
export function count(model,usage,job="other",dir=folder){
  if(!usage) return queue;
  const at=new Date().toISOString(), row={at,model,job,...tokens(usage)};
  queue=queue.then(async()=>{
    await mkdir(dir,{recursive:true});
    await appendFile(new URL(at.slice(0,10)+".jsonl",dir),JSON.stringify(row)+"\n");
  }).catch(()=>{ /* A read-only host goes without the record. */ });
  return queue;
}

/** Add rows up by one field, or several: totals(rows,"model") or totals(rows,"job","model"). */
export function totals(rows,...by){
  const sums=new Map();
  for(const r of rows){
    const name=by.map(k=>r[k]).join(" / "), s=sums.get(name) ?? {name,requests:0,in:0,cached:0,out:0,dollars:0};
    s.requests++;
    for(const k of ["in","cached","out"]) s[k]+=r[k];
    const c=cost(r.model,r);
    s.dollars=c===null || s.dollars===null?null:s.dollars+c;
    sums.set(name,s);
  }
  return [...sums.values()].sort((a,b)=>(b.dollars ?? Infinity)-(a.dollars ?? Infinity));
}
export async function spent(day,{dir=folder,since=""}={}){
  await queue;
  try { return (await readFile(new URL(day+".jsonl",dir),"utf8")).trim().split("\n").map(line=>JSON.parse(line)).filter(r=>r.at>=since); }
  catch { return []; }
}
