import test from "node:test";
import assert from "node:assert/strict";
import {punchUp} from "../api/writer.js";

const game={key:"stack",topic:"Owls",title:"Owl Stack",lines:["Stack the books!","Old win","Old miss"],prop:{name:"book"}};
const ending=(line,extra)=>({line,backup:"A spare line works",scene:"tower",object:"garden shed",look:"big",...extra});
const library=()=>({saved:[],search:()=>[],async save(item){ this.saved.push(item); }});
test("punchlines are checked, and the director's are kept when they fail",async()=>{
  const reply=rows=>async()=>({parts:[{text:JSON.stringify(rows)}]});
  const store=library(), art={shapes:[]};
  const [better]=await punchUp([game],["News"],{library:store,artist:async()=>art,
    write:reply([{round:1,shout:"thomp!",win:ending("An owl moved in",{sound:"celebrate"}),miss:ending("x".repeat(80),{scene:"explode",sound:"spark"})}])});
  assert.deepEqual(better.lines,["Stack the books!","An owl moved in","A spare line works"]);
  assert.equal(better.big.shout,"THOMP!");
  assert.equal(better.big.win.scene,"tower");
  assert.equal(better.big.win.sound,"celebrate");
  assert.equal(better.big.miss.scene,undefined);
  assert.equal(better.big.miss.sound,undefined);
  assert.equal(better.big.win.extra.name,"garden shed");
  const [noArt]=await punchUp([game],["News"],{library:library(),artist:async()=>{ throw Error(); },write:reply([{round:1,win:ending("An owl moved in")}])});
  assert.equal(noArt.big.win.extra,undefined);
  for(const write of [async()=>{ throw Error("down"); },async()=>({parts:[{text:"not json"}]}),reply({})])
    assert.deepEqual(await punchUp([game],["News"],{library:library(),write}),[game]);
});
