import test from "node:test";
import assert from "node:assert/strict";
import {evergreen,grounded,sentences,tell} from "../api/story.js";
import {punchUp,retold} from "../api/writer.js";

const darts="The 2027 PDC World Darts Championship (known as the 2026/27 Paddy Power World Darts Championship) is an ongoing darts tournament taking place at Alexandra Palace in London. The total prize fund is £5,000,000. Martin Schindler hit a nine-dart finish during his third-round victory.";
test("sentences survive brackets, initials and abbreviations",()=>{
  assert.equal(sentences(darts).length,3);
  assert.doesNotMatch(sentences(darts)[0],/\(|Paddy/);
  assert.equal(sentences("It is based on the books by J. K. Rowling (born 1965 (UK)). Warner Bros. Pictures made the films.").length,2);
  assert.deepEqual(sentences(undefined),[]);
});
test("without Gemini, a title still gets its story",()=>{
  assert.match(tell("Darts",darts,"Tournament",2027),/^The 2027 PDC.*London\. The total prize/);
  assert.equal(tell("YouTube","","Video platform"),"YouTube, Video platform.");
  assert.match(tell("A Show","A Show is a series. It began in 2019. Its final season arrived in 2027.","",2027),/final season arrived in 2027/);
});
test("a retelling may not add names or numbers",()=>{
  assert.ok(grounded("Darts fever at Alexandra Palace! Martin Schindler hit a nine-dart finish for a share of £5,000,000.",darts));
  assert.ok(!grounded("Darts fever! Luke Littler hit a nine-dart finish.",darts));
  assert.ok(!grounded("The prize is £6,000,000.",darts));
  assert.equal(retold("Trending on Wikipedia today: darts at Alexandra Palace.",darts,260),null);
});
test("pages that are popular every week are not news",()=>{
  assert.ok(evergreen(70000,[69000,71000,65000]));
  assert.ok(!evergreen(125000,[50000,30000,9800]));
  assert.ok(!evergreen(70000,[69000,0,65000]));
  assert.ok(!evergreen(70000,[69000])); // too little history to say
});
test("the writer's story is kept only when it sticks to the source",async()=>{
  const game={topic:"2027 PDC World Darts Championship",title:"Dart Dodge",lines:["Duck!","Win","Miss"],prop:{name:"dart"}};
  const run=async story=>(await punchUp([game],[darts],{library:{search:()=>[]},
    write:async()=>({parts:[{text:JSON.stringify([{round:1,story,headline:"Nine-dart finish stuns Alexandra Palace"}])}]})}))[0];
  const good=await run("Martin Schindler has hit a nine-dart finish at Alexandra Palace");
  assert.match(good.story,/Palace\.$/);
  assert.equal(good.headline,"Nine-dart finish stuns Alexandra Palace");
  assert.equal((await run("Michael van Gerwen has hit a nine-dart finish")).story,undefined);
});
