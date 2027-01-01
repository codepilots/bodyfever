import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {accept,edit,facts,forFeed,paperFor,recent,when} from "../api/reporter.js";

const day="2027-01-01";
test("only sentences about the last few days count as news",()=>{
  const text="A metro line.\nIt opened on 31 December 2026.\n== 2019 ==\nIt was delayed on December 30.\n== 2026 ==\nFree rides were offered on December 30.\nIt was planned on 31 December 1999.";
  assert.deepEqual(recent(text,day),["It opened on 31 December 2026.","Free rides were offered on December 30."]);
  assert.equal(when("It opened on December 31, 2026 after a party on 29 December.",day),"29 December is on Tuesday, 31 December is yesterday");
});
test("odd facts are read from the archive with their articles",()=>{
  const html='<h3>1 January 2027</h3><ul><li>... that <b><a href="#" title="Car lashes">some people</a></b> put eyelashes on their cars <i>(example pictured)</i>?</li><li>Nomination notes</li></ul><h3>31 December 2026</h3><ul><li>... that <b><a title="Crab bridge">a bridge</a></b> was built for crabs?</li></ul>';
  assert.deepEqual(facts(html).map(f=>f.article),["Car lashes","Crab bridge"]);
  assert.equal(facts(html)[0].text,"Did you know that some people put eyelashes on their cars?");
  assert.equal(facts(html,1).length,1);
});
const candidate={article:"Yangsan Valley Line",kind:"news",when:"31 December is yesterday",text:"Regular services began on December 31, 2026.",intro:"The Yangsan Valley Line is a rubber-tyred metro in South Korea."};
const good={article:"Yangsan Valley Line",headline:"Rubber-tyred metro opens in South Korea",story:"Yesterday, the Yangsan Valley Line opened in South Korea. Its trains run on rubber tyres.",game:"March like a train."};
test("stories with invented names, numbers or unsuitable words are refused",()=>{
  assert.equal(accept(good,candidate).headline,good.headline);
  for(const bad of [{story:good.story+" King Charles rode it."},{story:good.story+" It carried 9,000 people."},{headline:"Deadly metro opens in South Korea"},{story:"Too short."}])
    assert.equal(accept({...good,...bad},candidate),null);
  assert.equal(accept(good,undefined),null);
  const film={article:"Avengers",kind:"news",when:"1 January is today",text:"4DX screenings featured a Doom Mode."};
  assert.ok(accept({headline:"Cinemas add wobbly Doom Mode",story:"Today, 4DX screenings of the film added a special Doom Mode."},film));
});
test("the editor's picks are matched to candidates, and never used twice",async()=>{
  const write=async()=>({parts:[{text:JSON.stringify({world:[good,good],sport:[{...good,article:"Made up"}],science:"?"})}]});
  const paper=await edit("k",day,[candidate],{write});
  assert.equal(paper.world.length,1);
  assert.deepEqual([paper.sport,paper.science,paper.culture],[[],[],[]]);
});
test("a mixed show leads with news from every section",()=>{
  const item=(article,kind)=>({article,kind});
  const paper={science:[item("a","fact")],sport:[item("b","news"),item("c","news")],culture:[item("d","fact"),item("e","news")],world:[item("f","news")]};
  assert.deepEqual(forFeed(paper,"mixed").map(s=>s.article),["b","e","f","c","a","d"]);
  assert.equal(forFeed(paper,"sport").length,2);
});
test("one paper serves every feed, and a thin day asks Gemini nothing",async()=>{
  const dir=pathToFileURL(await mkdtemp(join(tmpdir(),"paper-"))+"/"), plenty=Array.from({length:20},()=>candidate);
  let edits=0;
  const choose=async()=>{ edits++; return {world:Array.from({length:8},()=>good)}; };
  const [a,b]=await Promise.all([1,2].map(()=>paperFor(day,"k",{dir,find:async()=>plenty,choose})));
  assert.equal(a,b);
  await assert.rejects(paperFor("2027-01-02","k",{dir,find:async()=>[candidate],choose}));
  assert.equal(edits,1);
});
