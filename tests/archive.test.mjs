import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile,readFile,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {fillers,pastShows,readShow,fileName} from "../api/archive.js";
import {cachedProgramme,narrate,pastShow,programme} from "../api/daily.js";
import {desk} from "../api/newsroom.js";
import {makeItem,openLibrary} from "../api/library.js";
import {checkArt} from "../src/art.js";
const noPaper=async()=>{ throw Error("No paper in tests"); };

const art={sky:"navy"};
const game=(key,move,topic)=>({key,move,topic,title:topic,speed:1,target:2,seconds:10,goal:"Go",lines:["Go!","Yes!","No!"],
  prop:{name:topic+" prop",art},backdrop:{name:"Town",art}});
const games=tag=>[["launch","squat"],["reel","biceps-curls"],["race","knee-lifts"],["balance","posture"],["charge","shoulder-rolls"]]
  .map(([k,m],i)=>game(k,m,`${tag} story ${i} happened.`));
const show=(day,feed,list=games(day+feed))=>({version:2,day,feed,live:true,games:list});
async function folder(t,...shows){
  const path=await mkdtemp(join(tmpdir(),"bf-past-")), dir=pathToFileURL(path+"/");
  t.after(()=>rm(path,{recursive:true,force:true}));
  for(const s of shows) await writeFile(new URL(fileName(s.day,s.feed),dir),JSON.stringify(s));
  return dir;
}

test("past shows are listed newest first, without today, damaged files or retired moves",async t=>{
  const retired=show("2026-12-20","mixed");
  retired.games[0]={...retired.games[0],move:"cartwheel"};
  const dir=await folder(t,show("2026-12-30","sport"),show("2026-12-31","mixed"),show("2027-01-01","mixed"),retired);
  await writeFile(new URL("daily-2026-12-29.json",dir),"{broken");
  assert.deepEqual((await pastShows("2027-01-01",dir)).map(s=>s.day+" "+s.feed),["2026-12-31 mixed","2026-12-30 sport"]);
  for(const day of ["../2026-12-31","2026-12-31.json",null,"2026-1-1"]) assert.equal(await readShow(day,"mixed",dir),null);
  assert.equal(await readShow("2026-12-31","../mixed",dir),null);
});

test("a retired drawing is refreshed in a replay without altering the archived file",async t=>{
  const drawing=color=>checkArt({shapes:Array.from({length:4},(_,i)=>({kind:"rect",color,points:[10+i*5,10+i*5,20,25]}))},"prop");
  const old=makeItem("prop","Review cube",["cube"],drawing("pink"));
  const replacement=makeItem("prop","Review cube",["cube"],drawing("gold"),"gemini-helium");
  const different=makeItem("prop","Review cube",["cube"],drawing("navy"));
  const saved=show("2027-01-01","mixed");
  saved.games[0].prop={name:old.name,art:old.art};
  saved.games[0].big={miss:{scene:"bury",extra:{name:old.name,art:old.art}}};
  saved.games[1].prop={name:different.name,art:different.art};
  const dir=await folder(t,saved), libraryDir=new URL("library/",dir);
  await mkdir(libraryDir);
  for(const item of [{...old,replaced:true,replacedBy:replacement.id},replacement,different]){
    await writeFile(new URL(item.id+".json",libraryDir),JSON.stringify(item));
  }
  const library=await openLibrary({dir:libraryDir});
  assert.ok(!library.search("prop","Review cube").some(item=>item.id===old.id));
  assert.ok(library.search("prop","Review cube").some(item=>item.id===replacement.id));
  const replay=await readShow(saved.day,saved.feed,dir);
  assert.deepEqual(replay.games[0].prop.art,library.get(replacement.id).art);
  assert.deepEqual(replay.games[0].big.miss.extra.art,library.get(replacement.id).art);
  assert.deepEqual(replay.games[1].prop.art,different.art);
  assert.equal(replay.games[0].prop.name,old.name);
  assert.deepEqual(JSON.parse(await readFile(new URL(fileName(saved.day,saved.feed),dir),"utf8")),saved);
  // A public deployment may still have the original cached file after its
  // shipped library has been updated. The retirement must survive the merge.
  const seed=new URL("seed.json",dir);
  await writeFile(seed,JSON.stringify([{...old,replaced:true,replacedBy:replacement.id},replacement]));
  await writeFile(new URL(old.id+".json",libraryDir),JSON.stringify(old));
  const deployed=await openLibrary({dir:libraryDir,seed});
  assert.equal(deployed.get(old.id).replaced,true);
  assert.deepEqual((await readShow(saved.day,saved.feed,dir,deployed)).games[0].prop.art,deployed.get(replacement.id).art);
});

test("fillers prefer the same feed, never clash, and are not refilled from fillers",()=>{
  const reused={...game("press","knee-bends","Reused story happened."),from:"2026-12-01"};
  const past=[show("2026-12-31","mixed"),show("2026-12-30","sport",[...games("sport").slice(0,4),reused])];
  const fresh=[game("launch","calf-raises","Today happened.")];
  const picked=fillers(past,{day:"2027-01-01",feed:"sport",games:fresh,count:4});
  assert.equal(picked.length,4);
  assert.equal(picked.filter(g=>g.from==="2026-12-30").length,3);
  assert.ok(!picked.some(g=>g.key==="launch" || g.topic===reused.topic || "near" in g));
  assert.equal(new Set(picked.map(g=>g.move)).size,4);
});

test("with no news the show plays past games, says so, and is not saved as today's",async t=>{
  const dir=await folder(t,show("2026-12-31","mixed"));
  t.mock.method(globalThis,"fetch",async()=>new Response("",{status:503}));
  const today=await cachedProgramme("2027-01-01","fixture",{dir,make:(day,key,o)=>programme(day,key,{...o,paper:noPaper})});
  assert.equal(today.live,false);
  assert.ok(today.games.every(g=>g.from==="2026-12-31"));
  const {narration}=await narrate(today);
  for(const line of narration.slice(0,5)) assert.match(line.text,/^From our archive\. 2026-12-31mixed story/);
  assert.equal(await readShow("2027-01-01","mixed",dir),null);
});

test("a thin day asks Gemini only for the stories there are, then fills the rest",async t=>{
  const dir=await folder(t,show("2026-12-31","mixed"));
  const headlines=["A giant pumpkin wins the village vegetable prize.","A robot learns to juggle seven oranges at once."];
  const call=(name,args)=>({functionCall:{name,args}});
  let asked="", turn=0;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    url=String(url);
    if(url.includes("action=parse")) return Response.json({parse:{text:`<div class="current-events-content">${headlines.map(h=>`<li>${h}</li>`).join("")}</div>`}});
    if(url.includes("pageviews")) return Response.json({items:[{articles:[]}]});
    if(!url.includes("generativelanguage")) return Response.json({query:{pages:[]}});
    const body=JSON.parse(options.body);
    const names=body.tools[0].functionDeclarations.map(f=>f.name);
    let parts;
    if(names.includes("mark")) parts=[call("mark",{unsuitable:[]})];
    else {
      asked=body.contents[0].parts[0].text;
      const {openLibrary}=await import("../api/library.js");
      const library=await openLibrary({dir:new URL("none/",dir)}), props=library.all("prop"), sets=library.all("backdrop");
      parts=turn++?[call("publish",{})]:[["press","squat"],["dodge","knee-bends"]].map(([template,move],i)=>call("add_game",{headline:i+1,template,move,
        title:"Big Show",challenge:`Grab the ${props[i].name}!`,win:"Hooray!",miss:"Oh dear!",prop:props[i].id,backdrop:sets[i].id,route:"none",speed:1,target:2}));
    }
    return Response.json({candidates:[{content:{role:"model",parts},finishReason:"STOP"}]});
  });
  const {openLibrary}=await import("../api/library.js");
  const library=await openLibrary({dir:new URL("none/",dir)});
  const made=await programme("2027-01-01","fixture",{paper:noPaper,library,past:await pastShows("2027-01-01",dir)});
  assert.match(asked,/exactly 2 games/);
  assert.equal(made.live,true);
  assert.deepEqual(made.games.map(g=>g.from),[undefined,undefined,"2026-12-31","2026-12-31","2026-12-31"]);
  assert.match(made.games[0].summary,/^In the news\. A giant pumpkin/);
  assert.match(made.games[2].summary,/^From our archive\. /);
  assert.equal(new Set(made.games.map(g=>g.move)).size,5);
});

test("a replay keeps its games and wording, and only days that were saved can be asked for",async t=>{
  const old=show("2026-12-31","science");
  old.games=old.games.map(g=>({...g,summary:"In the news. "+g.topic}));
  const dir=await folder(t,old);
  const mock=t.mock.method(globalThis,"fetch",async()=>{ throw Error("A replay must not need the network"); });
  const replay=await pastShow("2026-12-31","science","4",dir);
  assert.equal(replay.replay,true);
  assert.match(replay.narration[0].text,/^In the news\. .*4 reps\./);
  assert.equal(mock.mock.callCount(),0);
  for(const [day,feed] of [["2026-12-31","sport"],["2026-12-30","science"],["../x","science"],["2999-01-01","science"]]) {
    assert.equal(await pastShow(day,feed,0,dir),null);
  }
});

test("while new shows are paused, past games play and nobody is asked for anything",async t=>{
  const dir=await folder(t,show("2026-12-31","mixed"));
  const mock=t.mock.method(globalThis,"fetch",async()=>new Response("",{status:503}));
  const today=await cachedProgramme("2027-01-01","fixture",{dir,fresh:false});
  assert.equal(today.live,false);
  assert.ok(today.games.every(g=>g.from==="2026-12-31"));
  assert.equal(mock.mock.callCount(),0);
  assert.equal(await readShow("2027-01-01","mixed",dir),null);
});

test("a full day still needs five games",async()=>{
  const room=desk({headlines:[],library:{get(){}},artist(){}});
  assert.match((await room.use("publish")).error,/needs 5/);
});
