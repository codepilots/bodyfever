import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {normalizeSettings} from "../src/settings.js";
import {NEWS_FEEDS,newsFeed} from "../src/news-feeds.js";
import {selectTopics} from "../api/news-feeds.js";
import {cachedProgramme} from "../api/daily.js";

test("saved settings are validated and merged without losing other preferences",async()=>{
  assert.deepEqual(normalizeSettings({feed:"../other",body:"unknown",reps:50,length:"epic",cameraShape:"1:1",zoom:Infinity}),normalizeSettings());
  const store=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)}});
  const {settings,saveSettings}=await import("../src/settings.js?fixture=1");
  saveSettings({feed:"sport",reps:"4",length:"long",body:"male",hair:"short",hairColor:"#123456",skin:"#9a6340",muted:true,camera:"camera-2",cameraShape:"4:3",zoom:2,practiceMode:"seated",practiceMove:"seated-biceps-curls"});
  saveSettings({feed:"culture"});
  const {settings:reload}=await import("../src/settings.js?fixture=2");
  assert.deepEqual(reload(),settings());
  assert.equal(reload().feed,"culture");
  assert.equal(reload().camera,"camera-2");
  assert.equal(reload().cameraShape,"4:3");
  assert.equal(reload().reps,4);
  assert.equal(reload().length,"long");
  assert.equal(normalizeSettings({rounds:2}).length,"quick");
  assert.equal(reload().muted,true);
  assert.equal(reload().practiceMove,"seated-biceps-curls");
  delete globalThis.localStorage;
});

test("news feeds only offer their selected source or category",()=>{
  const topics=[
    {topic:"A new rocket launches",source:"current"},
    {topic:"A Cup final",about:"Football match",source:"trending"},
    {topic:"A film festival opens",source:"current"},
    {topic:"New novel",about:"Literary work",source:"trending"},
    {topic:"A robot",about:"Technology project",source:"trending"}
  ];
  const pick=feed=>selectTopics(topics,feed).map(t=>t.topic);
  assert.deepEqual(pick("mixed"),topics.map(t=>t.topic));
  assert.deepEqual(pick("current"),[topics[0].topic,topics[2].topic]);
  assert.deepEqual(pick("trending"),[topics[1].topic,topics[3].topic,topics[4].topic]);
  assert.deepEqual(pick("science"),[topics[0].topic,topics[4].topic]);
  assert.deepEqual(pick("sport"),[topics[1].topic]);
  assert.deepEqual(pick("culture"),[topics[2].topic,topics[3].topic]);
  assert.equal(newsFeed("__proto__"),"mixed");
  assert.equal(Object.keys(NEWS_FEEDS).length,6);
});

test("daily editions are cached independently for each feed",async t=>{
  const dir=pathToFileURL(await mkdtemp(join(tmpdir(),"bf-feeds-"))+"/");
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const generated=[];
  const make=async(day,key,{feed})=>{
    generated.push(feed);
    return {version:2,day,live:true,games:Array(5).fill({topic:feed})};
  };
  const get=feed=>cachedProgramme("2027-01-01","fixture",{dir,make,feed});
  const science=await get("science"),sport=await get("sport");
  assert.equal(science.feed,"science");
  assert.equal(sport.games[0].topic,"sport");
  assert.deepEqual(await get("science"),science);
  assert.deepEqual(await get("sport"),sport);
  assert.equal((await get("unknown")).feed,"mixed");
  assert.deepEqual(generated,["science","sport","mixed"]);
});
