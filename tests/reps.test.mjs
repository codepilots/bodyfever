import test from "node:test";
import assert from "node:assert/strict";
import {currentShow,narrate,programme} from "../api/daily.js";
import {lineup,shorten} from "../src/broadcast-script.js";
import {createRound,cycleTime} from "../src/round.js";
import rules from "../data/mechanics.json" with {type:"json"};

test("chosen reps change every target and announcement, within 15 seconds",async()=>{
  const base=await programme("2027-01-01");
  const picked=lineup(base);
  for(const reps of [2,3,4,5]){
    const show=await narrate({...base,reps});
    const games=lineup(show);
    assert.equal(games.length,7);
    for(const [i,game] of games.entries()){
      assert.equal(game.target,reps);
      assert.ok(game.seconds>=picked[i].seconds && game.seconds<=15);
      assert.match(show.narration[i].text,new RegExp(`\\b${reps} (reps|steps|seconds|dodges|bars)\\.`));
    }
  }
  for(const reps of [undefined,0,1,6,"5; drop"]) assert.deepEqual(lineup({...base,reps}),picked);
});

test("five reps can be won at a steady pace in every kind of game",()=>{
  for(const key of [...Object.keys(rules),"boss"]) for(const speed of [1,2,3]){
    const update=createRound({key,speed,target:5,seconds:15});
    const cycle=cycleTime({key,speed,target:5,seconds:15});
    let s, reps=0;
    for(let now=0;!s?.done;now+=50){
      // One rep per cycle: down for the flash, up again on green.
      const phase=(now/1000%cycle)/cycle, before=reps;
      if(phase>=.8) reps=Math.floor(now/1000/cycle)+1;
      s=update({visible:true,holding:true,step:phase>=.4 && phase<.8?1:0,progress:reps,counted:reps>before},now);
    }
    assert.ok(s.won,key+" at speed "+speed);
  }
});

test("different reps share one programme",async t=>{
  const key=process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  t.after(()=>{ if(key!==undefined) process.env.GEMINI_API_KEY=key; });
  const [usual,five]=await Promise.all([currentShow("science"),currentShow("science","5")]);
  assert.equal(usual.games,five.games);
  assert.equal(five.reps,5);
  assert.notEqual(usual.narration[0].id,five.narration[0].id);
});

test("a shorter show keeps the first games and both boss stages",async()=>{
  const show=await narrate(await programme("2027-01-01"));
  const games=lineup(show);
  for(let rounds=1;rounds<=5;rounds++){
    const queue=shorten(games,rounds), lines=shorten(show.narration,rounds);
    assert.equal(queue.length,rounds+2);
    assert.deepEqual(queue.map(g=>games.indexOf(g)),lines.map(l=>show.narration.indexOf(l)));
    assert.deepEqual(queue.slice(0,rounds),games.slice(0,rounds));
    assert.deepEqual(queue.slice(rounds),games.slice(5));
  }
  assert.deepEqual(shorten(games,"nope"),games);
});
