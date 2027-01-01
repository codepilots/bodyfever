import test from "node:test";
import assert from "node:assert/strict";

test("preparation deduplicates speech and retries only missing audio", async t=>{
  globalThis.document={getElementById:()=>({})};
  globalThis.window={AudioContext:true};
  globalThis.AudioContext=class {
    state="running";
    async resume(){}
    async decodeAudioData(buffer){ return {duration:buffer.byteLength}; }
  };
  const calls=[];
  let fail=true;
  t.mock.method(globalThis,"fetch",async url=>{
    const id=new URL(url,"http://localhost").searchParams.get("id");
    calls.push(id);
    return new Response(id==="b" && fail?null:new Uint8Array([1]),{
      status:id==="b" && fail?503:200
    });
  });
  const {unlock,prepare,preload,silence}=await import("../src/narrator.js");
  unlock();
  prepare([{id:"a",text:"Intro"}],[
    {id:"a",text:"Intro"},{id:"b",text:"Lift"},{id:"c",text:"Miss"}
  ]);
  const progress=[];
  assert.deepEqual(await preload(p=>progress.push(p)),{
    completed:3,total:3,missing:1,aborted:false
  });
  assert.equal(progress.at(-1).completed-progress.at(-1).missing,2);
  assert.deepEqual(calls.sort(),["a","b","c"]);
  fail=false;
  assert.deepEqual(await preload(()=>{}),{
    completed:3,total:3,missing:0,aborted:false
  });
  assert.equal(calls.at(-1),"b");
  assert.equal(calls.length,4);
  silence();
});
