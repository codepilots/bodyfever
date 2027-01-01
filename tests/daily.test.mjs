import test from "node:test";
import assert from "node:assert/strict";
import {programme,validate} from "../api/daily.js";
import recipes from "../data/minigames.json" with {type:"json"};

test("fallback rotates through valid lineups",async()=>{
  for(let i=1;i<=12;i++){
    const {games,live}=await programme("2027-01-"+String(i).padStart(2,"0"));
    assert.equal(live,false);
    assert.equal(new Set(games.map(g=>g.move)).size,5);
    for(const g of games) assert.ok(recipes[g.key].includes(g.move));
  }
});
test("provider selection is grounded and fails closed",async t=>{
  const topics=["Space probe","Cheese festival","Fashion Week","Cup finals","Robot expo"];
  const rows=["orbit","the-big-cheese","catwalk","extra-time","bot-spot"].map((theme,i)=>({
    theme,label:topics[i],speed:1,target:2,rule:["launch/squat","press/knee-bends","balance/posture","race/knee-lifts","charge/shoulder-rolls"][i]
  }));
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if(url.includes("googleapis")){
      assert.equal(options.headers["x-goog-api-key"],"fixture");
      return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(rows)}]}}]});
    }
    return Response.json({items:[{articles:topics.map(article=>({article}))}]});
  });
  const play=()=>programme("2027-01-01","fixture");
  assert.ok((await play()).live);
  for(const bad of [{speed:0},{target:100},{theme:"catwalk"},{rule:"race/squat"},{label:"Invented"},{code:"x"}]){
    assert.throws(()=>validate([{...rows[0],...bad},...rows.slice(1)],topics));
  }
  rows[0].label="Deadly crash";
  assert.equal((await play()).live,false);
});

import {eventTopics} from "../api/daily.js";
test("portal extracts only short safe stories from event sections",()=>{
  const story="The first lunar concert is broadcast by the cheese orchestra.";
  const html='<li>Navigation</li><div class="current-events-content description"><ul>'+
    '<li><b>'+story+'</b> (Source)</li><li>A deadly crash is reported at the neighbouring airport.</li></ul></div>';
  assert.deepEqual(eventTopics(html),[story]);
});
