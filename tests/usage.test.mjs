import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {cost,count,spent,tokens,totals} from "../api/usage.js";

test("tokens are read from both kinds of reply, with thinking as output",()=>{
  assert.deepEqual(tokens({promptTokenCount:100,cachedContentTokenCount:40,candidatesTokenCount:10,thoughtsTokenCount:5}),{in:100,cached:40,out:15});
  assert.deepEqual(tokens({total_input_tokens:7,total_output_tokens:9}),{in:7,cached:0,out:9});
});
test("prices use the cached rate, and an unknown model is never free",()=>{
  assert.equal(cost("gemini-helium",{in:1e6,cached:0,out:1e6}),9);
  assert.equal(cost("gemini-helium",{in:1e6,cached:1e6,out:0}),.075);
  assert.equal(cost("lyria-4",{in:5,cached:0,out:5}),.1);
  assert.equal(totals([{model:"new",job:"x",in:1,cached:0,out:1}],"model")[0].dollars,null);
});
test("requests are saved and added up by model",async()=>{
  const dir=pathToFileURL(await mkdtemp(join(tmpdir(),"usage-"))+"/"), day=new Date().toISOString().slice(0,10);
  count("gemini-helium",{promptTokenCount:10,candidatesTokenCount:2},"drawing props",dir);
  await count("gemini-helium",{promptTokenCount:20,candidatesTokenCount:3},"choosing stories",dir);
  const [sum]=totals(await spent(day,{dir}),"model");
  assert.deepEqual([sum.requests,sum.in,sum.out],[2,30,5]);
});
