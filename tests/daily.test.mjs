import test from "node:test";
import assert from "node:assert/strict";
import {programme} from "../api/daily.js";
import recipes from "../data/minigames.json" with {type:"json"};
const noPaper=async()=>{ throw Error("No paper in tests"); };

test("fallback rotates through valid lineups",async()=>{
  for(let i=1;i<=12;i++){
    const {games,live}=await programme("2027-01-"+String(i).padStart(2,"0"));
    assert.equal(live,false);
    assert.equal(new Set(games.map(g=>g.move)).size,5);
    for(const g of games) assert.ok(recipes[g.key].includes(g.move));
  }
});
test("a failed director falls back to a complete local edition",async t=>{
  t.mock.method(globalThis,"fetch",async()=>new Response("",{status:400}));
  const show=await programme("2027-01-01","fixture",{paper:noPaper});
  assert.equal(show.live,false);
  for(const game of show.games) assert.ok(game.prop.art.shapes.length && game.backdrop.art.shapes.length);
});

import {eventTopics} from "../api/daily.js";
test("portal extracts only short safe stories from event sections",()=>{
  const story="The first lunar concert is broadcast by the cheese orchestra.";
  const html='<li>Navigation</li><div class="current-events-content description"><ul>'+
    '<li><b>'+story+'</b> (Source)</li><li>A deadly crash is reported at the neighbouring airport.</li></ul></div>';
  assert.deepEqual(eventTopics(html),[story]);
});
