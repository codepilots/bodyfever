import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {crc32} from "node:zlib";
import {programme} from "../api/daily.js";
import {openLibrary} from "../api/library.js";
import {desk} from "../api/newsroom.js";
import {preview} from "../api/preview.js";
import {safe} from "../api/safety.js";
import {checkArt} from "../src/art.js";
const noPaper=async()=>{ throw Error("No paper in tests"); };

const nowhere=new URL("file:///nonexistent/library/");
const nameOf=item=>"Look, "+item.name+"!";
const square=(n=10)=>({shapes:Array.from({length:4},(_,i)=>({kind:"rect",color:"pink",points:[n+i,n,20,20]}))});
const titles=["Grape","Chess","Kite","Tram","Piano","Person"];
const news=[...titles,"Quiet sadness"]; // Passes the word lists. Only the check by meaning stops it.
const rows=["launch/squat","press/knee-bends","balance/posture","race/knee-lifts","charge/shoulder-rolls"].map((rule,i)=>{
  const [template,move]=rule.split("/");
  return {template,move,title:titles[i]+" Show",challenge:"Do the thing with the prop!",win:"Hooray!",miss:"Oh dear!",speed:1,target:2};
});
async function scratch(t){
  const path=await mkdtemp(join(tmpdir(),"bf-art-"));
  t.after(()=>rm(path,{recursive:true,force:true}));
  return pathToFileURL(path+"/");
}

test("safety words do not catch innocent ones",()=>{
  for(const ok of ["Grape Rocket","Twelve Grapes","Skill show","Comedies","Sapphire","Therapist","Warsaw","Maine lobster","Jigsaw contest"]) assert.ok(safe(ok),ok);
  for(const bad of ["War in the north","Deadly crash","A rapist","Killer","House fire","Airlines cancel flights following the U.S. strikes.","Craft beer","Élection day","<b>hi</b>"]) assert.ok(!safe(bad),bad);
});

test("every shipped drawing is valid, previews as a PNG, and can be found",async()=>{
  const library=await openLibrary({dir:nowhere});
  assert.ok(library.all("prop").length>=10 && library.all("backdrop").length>=10);
  for(const item of [...library.all("prop"),...library.all("backdrop")]){
    const png=preview(item.art,item.type,1);
    assert.equal(png.toString("latin1",1,4),"PNG");
    assert.equal(png.readUInt32BE(29),crc32(png.subarray(12,29)));
    assert.equal(library.search(item.type,item.name,30).some(i=>i.id===item.id),!item.replaced,item.id);
  }
  assert.deepEqual(library.search("prop","zzz"),[]);
});

test("art is checked, and small objects are scaled to fill the canvas",()=>{
  const {shapes}=checkArt(square(),"prop");
  assert.ok(Math.max(...shapes.map(s=>s.points[2]))>70);
  for(const bad of [{kind:"script"},{color:"url(x)"},{color:"constructor"},{points:[1,2]},{points:[1,2,NaN,4]},{points:[1,2,-3,4]},{points:[9999,2,3,4]}]){
    const art=square();
    Object.assign(art.shapes[0],bad);
    assert.throws(()=>checkArt(art,"prop"),undefined,JSON.stringify(bad));
  }
  assert.throws(()=>checkArt(null,"prop"));
  assert.deepEqual(Object.keys(checkArt({shapes:square().shapes.map(s=>({...s,evil:"x"}))},"prop").shapes[0]),["kind","color","points"]);
});

test("the desk refuses anything that breaks the show's rules",async()=>{
  const library=await openLibrary({dir:nowhere});
  const [props,sets]=["prop","backdrop"].map(type=>library.all(type).map(i=>i.id));
  const room=desk({headlines:titles.map(topic=>({topic,about:""})),library,artist:async()=>checkArt(square(),"prop")});
  const good=i=>({...rows[i],headline:i+1,challenge:nameOf(library.get(props[i])),prop:props[i],backdrop:sets[i]});
  const refused=async args=>assert.ok((await room.use("add_game",args)).error,JSON.stringify(args));
  for(const bad of [{headline:99},{move:"posture"},{template:"constructor"},{speed:9},{target:100},{prop:"nope"},{prop:sets[0]},
    {title:"x".repeat(29)},{challenge:"A deadly crash"},{challenge:"Lift the wrong thing!"},{win:""},
    {hitSound:"../speech/anything"},{hitSound:"newsflash"},{hitSound:"goal"},{storySound:"tumble"}]) await refused({...good(0),...bad});
  assert.ok((await room.use("search_sounds",{query:"rail travel"})).found.some(sound=>sound.id==="train"));
  assert.equal((await room.use("add_game",{...good(0),hitSound:"whoosh",storySound:"airplane"})).needed,4);
  assert.equal(room.games()[0].hitSound,"whoosh");
  assert.equal(room.games()[0].storySound,"airplane");
  const many=(await room.use("add_game",{...good(1),move:"posture",win:"A deadly crash",prop:"nope"})).error;
  for(const part of [/can now use only/,/"deadly"/,/No prop/]) assert.match(many,part,"every problem is reported");
  for(const same of [{prop:props[0]},{template:"launch",move:"calf-raises"}]) await refused({...good(1),...same});
  assert.ok((await room.use("publish")).error);
  await refused({...good(1),template:"carry",move:"pull-up",route:"floor to table"});
  for(const i of [1,2,3,4]) await room.use("add_game",good(i));
  await refused({...good(1),headline:6,template:"stack",move:"wide-squat"});
  assert.ok((await room.use("toString")).error);
  assert.equal(room.published,false);
  await room.use("publish");
  assert.equal(room.published,true);
});

test("the director can use the party games with appropriate props and sound effects",async()=>{
  const library=await openLibrary({dir:nowhere});
  const props=library.all("prop"), backdrop=library.all("backdrop")[0];
  const bag=props.find(p=>p.name==="sponge")??props.find(p=>p.name==="orange basketball");
  const animal=props.find(p=>p.tags.includes("animal"));
  const second=props.find(p=>p.id!==bag.id && p.id!==animal.id);
  const room=desk({headlines:[{topic:"Boxing record"},{topic:"Dance festival"}],library,size:2});
  const {templates}=await room.use("list_templates");
  assert.ok(templates.some(t=>t.template==="punch" && t.moves.includes("punch")));
  assert.ok(templates.some(t=>t.template==="singalong" && t.moves.includes("head-shoulders-knees-toes")));
  const base={...rows[0],headline:1,template:"punch",move:"punch",prop:bag.id,backdrop:backdrop.id,challenge:`Punch the ${bag.name}!`,hitSound:"impact"};
  assert.match((await room.use("add_game",{...base,prop:animal.id,challenge:`Punch the ${animal.name}!`})).error,/inanimate prop/);
  assert.equal((await room.use("add_game",base)).needed,1);
  assert.equal((await room.use("add_game",{...base,headline:2,template:"singalong",move:"head-shoulders-knees-toes",prop:second.id,challenge:`Touch head to toes with the ${second.name}!`,target:3,hitSound:"clap"})).needed,0);
  assert.equal(room.games()[1].target,2);
  assert.equal((await room.use("publish")).published,true);
});

test("the agent loop builds a show from the tools, and keeps the art it used",async t=>{
  const dir=await scratch(t), library=await openLibrary({dir});
  const [props,sets]=["prop","backdrop"].map(type=>library.all(type).map(i=>i.id));
  const sent=[];
  let turn=0, drawn;
  const call=(name,args={},id=name)=>({functionCall:{name,args,id},thoughtSignature:"sig-"+id});
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    url=String(url);
    if(url.includes("metrics")) return Response.json({items:[{articles:news.map(article=>({article}))}]});
    if(url.includes("prop=description")) return Response.json({query:{pages:news.map(title=>({title,
      description:title==="Person"?"American actor (born 1969)":"A harmless thing"}))}});
    if(url.includes("wikipedia")) return new Response("",{status:503});
    assert.equal(options.headers["x-goog-api-key"],"fixture");
    const body=JSON.parse(options.body);
    const reply=parts=>Response.json({candidates:[{content:{role:"model",parts}}]});
    if(body.tools[0].functionDeclarations[0].name==="draw") return reply([call("draw",square())]);
    if(body.tools[0].functionDeclarations[0].name==="mark") return reply([call("mark",{unsuitable:[6]})]);
    sent.push(body);
    turn++;
    if(turn===1) return reply([call("get_headlines"),call("list_templates")]);
    if(turn===2) return reply([call("draw_art",{type:"prop",name:"pink square",tags:["square"],brief:"A square."})]);
    if(turn===3){
      drawn=body.contents.at(-1).parts[0].functionResponse.response.id;
      return reply(rows.map((row,i)=>call("add_game",{...row,headline:i+1,challenge:i?nameOf(library.get(props[i])):"Launch the pink square!",prop:i?props[i]:drawn,backdrop:sets[i]},"g"+i)));
    }
    return reply([call("publish")]);
  });
  const show=await programme("2027-01-01","fixture",{paper:noPaper,library,options:{pause:0}});
  assert.equal(show.live,true);
  assert.deepEqual(show.games.map(g=>g.topic),titles.slice(0,5));
  assert.equal(show.games[0].prop.name,"pink square");
  assert.deepEqual(show.games[0].lines,["Launch the pink square!","Hooray!","Oh dear!"]);
  const second=sent[1].contents;
  assert.equal(second[1].parts[0].thoughtSignature,"sig-get_headlines","signatures are returned");
  const topics=second[2].parts[0].functionResponse;
  assert.equal(topics.id,"get_headlines");
  assert.doesNotMatch(JSON.stringify(topics.response),/Person|sadness/,"living people and sad stories are left out");
  assert.ok(sent[2].contents.at(-1).parts.some(p=>p.inlineData?.mimeType==="image/png"),"Gemini sees its drawing");
  assert.deepEqual(await readdir(dir),[drawn+".json"]);
  assert.ok((await openLibrary({dir})).get(drawn),"it can be reused tomorrow");
});
