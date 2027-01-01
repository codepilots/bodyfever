import {punchUp} from "./writer.js";
import {NEWS_FEEDS,newsFeed} from "../src/news-feeds.js";
import {selectTopics} from "./news-feeds.js";
import {directions} from "../src/guidance.js";
import {clipId} from "./speech.js";
import {bulletin,lineup,repsChoice} from "../src/broadcast-script.js";
import {mkdir, writeFile} from "node:fs/promises";
import {direct} from "./newsroom.js";
import {openLibrary} from "./library.js";
import {cacheDir,fileName,fillers,pastShows,readShow} from "./archive.js";
import {safe} from "./safety.js";
import rules from "../data/mechanics.json" with {type:"json"};

async function read(url, options = {}) {
  const response = await fetch(url, {signal:AbortSignal.timeout(options.body ? 120000 : 4500),
    ...options, headers:{"User-Agent":"Bodyfever/1.0 (https://github.com/codepilots/bodyfever)",...options.headers}});
  if (!response.ok) throw Error("Upstream unavailable");
  return response.json();
}

// Keep short event summaries only. Ignore navigation, parent lists and source links.
export function eventTopics(html) {
  return html.split(/<div class="current-events-content(?: [^"]*)?">/).slice(1,11)
    .flatMap(section=>section.split("</div>")[0].split("<li>").slice(1))
    .map(item=>item.split("</li>")[0].replace(/<[^>]*>/g,"")
      .replace(/(?:\s*\([^()]*\))+\s*$/,"").replaceAll("&amp;","&").trim())
    .filter(line=>line.length>40 && safe(line) && /[.!?]$/.test(line)).slice(0,50);
}

// Short descriptions tell the director what a title means, and let us leave out living people.
async function describe(titles) {
  const batches=[];
  for(let i=0;i<titles.length;i+=50) batches.push(titles.slice(i,i+50));
  const replies=await Promise.allSettled(batches.map(batch=>read("https://en.wikipedia.org/w/api.php?"+
    new URLSearchParams({action:"query",format:"json",formatversion:"2",prop:"description",titles:batch.join("|")}))));
  const about=new Map(replies.flatMap(r=>r.value?.query?.pages ?? []).map(p=>[p.title,p.description]));
  // A title we know nothing about is left out too.
  return titles.filter(t=>safe(about.get(t)) && !/\bborn\b/i.test(about.get(t)))
    .map(topic=>({topic,about:about.get(topic),source:"trending"}));
}

async function topics(day,feed) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate()-1);
  const path = date.toISOString().slice(0,10).replaceAll("-","/");
  const feeds = await Promise.allSettled([
    feed==="trending"?[]:read("https://en.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&prop=text&page=Portal:Current_events")
      .then(d=>eventTopics(d.parse.text).map(topic=>({topic,about:"",source:"current"}))),
    feed==="current"?[]:read("https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/"+path)
      .then(d=>describe([...new Set(d.items[0].articles.map(a=>a.article.replaceAll("_"," "))
        .filter(s=>!s.includes(":") && s!=="Main Page" && safe(s)))].slice(0,100))),
  ]);
  return selectTopics(feeds.flatMap(f=>f.value ?? []),feed);
}

export const localGames=["launch/squat","freeze/chest-stretch","beat/march-on-the-spot","reel/biceps-curls",
    "race/knee-lifts","balance/posture","press/mini-squats","charge/shoulder-rolls",
    "smash/pull-up","inflate/biceps-curls","dodge/knee-bends","stack/wide-squat"];

// Without Gemini the show still runs, with shipped art and no news.
function local(day,library,feed) {
  // Each feed starts somewhere else in the list, so a long show is not the same edition three times.
  const offset=Math.floor(Date.parse(day)/86400000)+5*Object.keys(NEWS_FEEDS).indexOf(feed);
  const defaults=localGames;
  const pick=(type,i)=>{ const all=library.all(type); return all[(offset+i)%all.length]; };
  return Array.from({length:5},(_,i)=>{
    const [key,move]=defaults[(offset+i)%defaults.length].split("/"), prop=pick("prop",i);
    return {key,move,speed:2,target:2,topic:prop.name,title:rules[key].label+" the "+prop.name.split(" ").at(-1),
      prop,backdrop:pick("backdrop",i)};
  });
}

export async function programme(day,key,{library,log,options,past=[],punch=punchUp,feed:requestedFeed}={}) {
  const feed=newsFeed(requestedFeed);
  library ??= await openLibrary();
  const spare=(games,count)=>fillers(past,{day,feed,games,count});
  let rows;
  if(key) {
    try {
      const headlines=await topics(day,feed);
      // Fresh news leads. Games from previous days fill any gap.
      const fresh=await direct({key,headlines,library,spare:spare([],5).length,log,options});
      const show=[...fresh,...spare(fresh,5-fresh.length)];
      if(show.length<5) throw Error("Too few games to fill the show");
      rows=show;
    } catch(error) { log?.("Local edition: "+error.message); }
  }
  const live=Boolean(rows);
  const picture=({name,art})=>({name,art});
  if(!live && key) {
    // No news at all: play past games, then generic ones for whatever is still missing.
    rows=spare([],5);
    rows.push(...local(day,library,feed).filter(g=>!rows.some(r=>r.key===g.key || r.move===g.move)).slice(0,5-rows.length));
    if(rows.length<5) rows=null;
  }
  let games=(rows ?? local(day,library,feed)).map((game,i)=>({...game,goal:rules[game.key].goal,seconds:13-i,
    prop:picture(game.prop),backdrop:picture(game.backdrop)}));
  const press=library.search("backdrop","printing newspaper press",1)[0];
  // Saving each story's wording means a replay can use the same recorded speech.
  const summaries=live?await summarise(games,true):[];
  // Games from past shows keep the jokes they were written with.
  if(live){
    const fresh=games.filter(g=>!g.big), told=summaries.filter((_,i)=>!games[i].big);
    const funnier=await punch(fresh,told,{key,library,log});
    games=games.map(g=>fresh.includes(g)?funnier[fresh.indexOf(g)]:g);
  }
  return {version:2,day,feed,live,games:games.map((game,i)=>live?{...game,summary:summaries[i]}:game),...(press && {press:picture(press)})};
}

// A live programme is good for its whole day, so keep it on disk and don't ask
// Gemini again. Fallback programmes are never saved. Disk errors are ignored:
// a read-only host just goes without the cache.
export async function cachedProgramme(day,key,{dir=cacheDir,make=programme,log,feed:requestedFeed}={}) {
  const feed=newsFeed(requestedFeed);
  const saved=await readShow(day,feed,dir);
  if(saved) return saved;
  const show={...await make(day,key,{log,feed,past:await pastShows(day,dir)}),feed};
  if(show.live) {
    try {
      await mkdir(dir,{recursive:true});
      await writeFile(new URL(fileName(day,feed),dir),JSON.stringify(show));
    } catch { /* Serving the show matters more than saving it. */ }
  }
  return show;
}

// Portal items are already short summaries. A pageview title is a trend, not
// evidence that a particular event took place. Supply context from Wikipedia.
async function summarise(games,live) {
  const told=game=>game.key!=="boss" && game.summary===undefined && (live || game.from);
  const titles=games.filter(told).map(g=>g.topic).filter(t=>!/[.!?]$/.test(t) && !t.includes("|"));
  const descriptions=new Map();
  if(titles.length){
    try {
      const params=new URLSearchParams({action:"query",format:"json",formatversion:"2",
        prop:"extracts|description",exintro:"1",explaintext:"1",exsentences:"1",exlimit:"5",
        titles:titles.join("|")});
      const result=await read("https://en.wikipedia.org/w/api.php?"+params);
      for(const page of result.query.pages){
        const first=page.extract?.replace(/\s*\([^()]*\)/g,"").trim();
        const description=[first,page.description].find(s=>safe(s) && s.split(/\s+/).length<=15);
        if(description) descriptions.set(page.title,description===first?first:page.title+", "+description+".");
      }
    } catch { /* Keep the attributed trending title. */ }
  }
  return games.map(game=>{
    let summary=game.summary ?? "";
    if(told(game)){
      const title=game.topic.replace(/ \([^()]+\)$/,"");
      const description=descriptions.get(game.topic)?.replace(game.topic,title);
      summary=titles.includes(game.topic)
        ? "Trending on Wikipedia. "+(description??title+".")
        : "In the news. "+game.topic;
    }
    // Old news must not be read out as today's.
    return game.from?summary.replace(/^(In the news|Trending on Wikipedia)\. /,"From our archive. "):summary;
  });
}

export async function narrate(show) {
  const games=lineup(show);
  const summaries=await summarise(games,show.live);
  const narration=games.map((game,i)=>{
    const script=bulletin(game,summaries[i]);
    return {...script,id:clipId(script.text)};
  });
  const lines=games.flatMap((game,i)=>[...directions(game),narration[i].win,narration[i].miss]);
  const cues=[...new Set(lines)].map(text=>({text,id:clipId(text)}));
  return {...show,narration,cues};
}

// Coalesce concurrent requests and retry failed editions after 15 minutes.
const log=message=>console.log("newsroom: "+message);
const cache=new Map(), replays=new Map();

/** A show from a previous day, exactly as it was. Null if it was never saved. */
export async function pastShow(day,requestedFeed,requestedReps,dir=cacheDir) {
  const feed=newsFeed(requestedFeed), reps=repsChoice(requestedReps), name=[dir,day,feed,reps].join(" ");
  if(!replays.has(name)) {
    if(!(day<new Date().toISOString().slice(0,10))) return null;
    const show=(await pastShows("9999",dir)).find(s=>s.day===day && s.feed===feed);
    if(!show) return null;
    replays.set(name,narrate({...show,reps,replay:true}));
    if(replays.size>24) replays.delete(replays.keys().next().value);
  }
  return replays.get(name);
}

/** The show a request asks for: today's, or the day it names. */
export function requestedShow(params) {
  const [day,feed,reps]=["day","feed","reps"].map(name=>params.get(name));
  return day && day!==new Date().toISOString().slice(0,10)?pastShow(day,feed,reps):currentShow(feed,reps);
}

export async function currentShow(requestedFeed,requestedReps) {
  const feed=newsFeed(requestedFeed), reps=repsChoice(requestedReps);
  const day=new Date().toISOString().slice(0,10);
  let entry=cache.get(feed);
  if(entry?.day!==day || Date.now()>=entry.retry) {
    entry={day,retry:Infinity,promise:cachedProgramme(day,process.env.GEMINI_API_KEY,{log,feed}),narrated:new Map()};
    cache.set(feed,entry);
  }
  // Every choice of reps shares one programme. Only the script changes.
  if(!entry.narrated.has(reps)) entry.narrated.set(reps,entry.promise.then(show=>narrate({...show,reps})));
  const show=await entry.narrated.get(reps);
  if(!show.live && entry.retry===Infinity) entry.retry=Date.now()+900000;
  return show;
}

export default async function daily(req,res) {
  if(req.method!=="GET") return res.writeHead(405).end();
  const params=new URL(req.url,"http://localhost").searchParams;
  const show=await requestedShow(params);
  if(!show) return res.writeHead(404,{"Cache-Control":"no-store"}).end();
  res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"public, max-age=60, s-maxage=300"});
  res.end(JSON.stringify(show));
}
