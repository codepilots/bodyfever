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
import {forFeed,paperFor} from "./reporter.js";
import {evergreen,sentences,tell} from "./story.js";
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

/** The most-read articles `ago` days before a show. */
async function mostRead(day,ago) {
  const path=new Date(Date.parse(day)-ago*86400000).toISOString().slice(0,10).replaceAll("-","/");
  const data=await read("https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/"+path);
  return data.items[0].articles;
}

/** Yesterday's most-read titles, without the ones that are there every week. */
async function trending(day) {
  const [now,...past]=await Promise.allSettled([1,8,15,29].map(ago=>mostRead(day,ago)));
  if(!now.value) throw now.reason;
  const before=past.filter(p=>p.value).map(p=>new Map(p.value.map(a=>[a.article,a.views])));
  return [...new Set(now.value.filter(a=>!evergreen(a.views,before.map(b=>b.get(a.article) ?? 0)))
    .map(a=>a.article.replaceAll("_"," ")).filter(s=>!s.includes(":") && !/^(Main Page|List of )/.test(s) && safe(s)))].slice(0,100);
}

/** Wikipedia's introductions, by title. Missing ones are simply left out. */
async function introductions(titles) {
  const batches=[];
  for(let i=0;i<titles.length;i+=20) batches.push(titles.slice(i,i+20));
  const replies=await Promise.allSettled(batches.map(batch=>read("https://en.wikipedia.org/w/api.php?"+
    new URLSearchParams({action:"query",format:"json",formatversion:"2",prop:"extracts|description",exintro:"1",explaintext:"1",
      exlimit:"20",titles:batch.join("|")}))));
  return new Map(replies.flatMap(r=>r.value?.query?.pages ?? []).map(p=>[p.title,p]));
}

/** The editor's stories, or, if there is no paper today, popular topics and current events. */
async function topics(day,feed,key,log,paper) {
  try {
    const stories=forFeed(await paper(day,key,{log}),feed);
    if(stories.length>=5) return stories.map(({article,kind,headline,story,source,game})=>({topic:article,source:kind,kind,headline,story,intro:source,
      about:`${kind==="news"?"today's news":"odd fact"}: ${headline}. ${story}${game?` Game idea: ${game}`:""}`}));
    log?.(`only ${stories.length} stories for ${feed}`);
  } catch(error) { log?.("no stories: "+error.message); }
  const feeds = await Promise.allSettled([
    read("https://en.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&prop=text&page=Portal:Current_events")
      .then(d=>eventTopics(d.parse.text).map(topic=>({topic,about:"",source:"current"}))),
    trending(day).then(describe),
  ]);
  const chosen=selectTopics(feeds.flatMap(f=>f.value ?? []),feed);
  // A title says little. The start of the article gives the director something to joke about.
  const intros=await introductions(chosen.filter(t=>t.source==="trending").map(t=>t.topic));
  return chosen.map(item=>{
    const intro=sentences(intros.get(item.topic)?.extract).join(" ").slice(0,1200);
    return intro?{...item,intro,about:item.about+". "+intro.slice(0,320)}:item;
  });
}

export const localGames=["launch/squat","freeze/chest-stretch","beat/march-on-the-spot","reel/biceps-curls",
    "race/knee-lifts","balance/posture","press/mini-squats","charge/shoulder-rolls",
    "smash/pull-up","inflate/biceps-curls","dodge/knee-bends","stack/wide-squat",
    "singalong/head-shoulders-knees-toes","punch/punch"];

// Without Gemini the show still runs, with shipped art and no news.
function local(day,library,feed) {
  // Each feed starts somewhere else in the list, so a long show is not the same edition three times.
  const offset=Math.floor(Date.parse(day)/86400000)+5*Object.keys(NEWS_FEEDS).indexOf(feed);
  const punchProps=library.all("prop").filter(item=>!item.replaced && ["sponge","corkboard","orange basketball","traffic cone"].includes(item.name));
  const defaults=punchProps.length?localGames:localGames.filter(rule=>rule!=="punch/punch");
  const pick=(type,i)=>{ const active=library.all(type).filter(item=>!item.replaced), good=active.filter(item=>item.by), all=good.length>=5?good:active; return all[(offset+i)%all.length]; };
  const games=Array.from({length:5},(_,i)=>{
    const [key,move]=defaults[(offset+i)%defaults.length].split("/");
    return {key,move,prop:pick("prop",i),backdrop:pick("backdrop",i)};
  });
  const otherProps=new Set(games.filter(g=>g.key!=="punch").map(g=>g.prop.id));
  return games.map(({key,move,prop,backdrop})=>{
    if(key==="punch") prop=punchProps.find(item=>!otherProps.has(item.id))??punchProps[0];
    return {key,move,speed:2,target:2,topic:prop.name,title:rules[key].label+" the "+prop.name.split(" ").at(-1),
      prop,backdrop};
  });
}

/** New shows cost money. MAKE_SHOWS=no keeps to the ones already saved, until `npm run show`. */
export const makesShows=()=>process.env.MAKE_SHOWS!=="no";

export async function programme(day,key,{fresh:make=true,library,log,options,past=[],punch=punchUp,paper=paperFor,feed:requestedFeed}={}) {
  const feed=newsFeed(requestedFeed);
  library ??= await openLibrary();
  const spare=(games,count)=>fillers(past,{day,feed,games,count});
  let rows, intros=new Map(), told=new Map();
  if(key && make) {
    try {
      const headlines=await topics(day,feed,key,log,paper);
      intros=new Map(headlines.map(h=>[h.topic,h.intro]));
      told=new Map(headlines.filter(h=>h.story).map(h=>[h.topic,h]));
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
  games=games.map(g=>{
    const item=!g.from && told.get(g.topic);
    return item?{...g,summary:item.story,headline:item.headline,kind:item.kind}:g;
  });
  const summaries=live?await summarise(games,true):[];
  // Games from past shows keep the jokes they were written with.
  if(live){
    const fresh=games.filter(g=>!g.big), sources=summaries.map((s,i)=>[told.get(games[i].topic)?.story,intros.get(games[i].topic) ?? s].filter(Boolean).join(" ")).filter((_,i)=>!games[i].big);
    const funnier=await punch(fresh,sources,{key,library,log});
    games=games.map((g,i)=>{
      if(!fresh.includes(g)) return g;
      const {story,...game}=funnier[fresh.indexOf(g)];
      // A news item is already a full sentence. A title needs its story told.
      if(story && intros.get(g.topic) && !told.has(g.topic)) summaries[i]=story;
      return g.headline?{...game,headline:g.headline}:game;
    });
  }
  return {version:2,day,feed,live,games:games.map((game,i)=>live?{...game,summary:summaries[i]}:game),...(press && {press:picture(press)})};
}

// A live programme is good for its whole day, so keep it on disk and don't ask
// Gemini again. Fallback programmes are never saved. Disk errors are ignored:
// a read-only host just goes without the cache.
export async function cachedProgramme(day,key,{dir=cacheDir,make=programme,fresh=true,log,feed:requestedFeed}={}) {
  const feed=newsFeed(requestedFeed);
  const saved=await readShow(day,feed,dir);
  if(saved) return saved;
  const show={...await make(day,key,{fresh,log,feed,past:await pastShows(day,dir)}),feed};
  if(show.live) {
    try {
      await mkdir(dir,{recursive:true});
      await writeFile(new URL(fileName(day,feed),dir),JSON.stringify(show));
    } catch { /* Serving the show matters more than saving it. */ }
  }
  return show;
}

// Portal items are already short summaries. A pageview title is a trend, not
// evidence that a particular event took place, so say what Wikipedia says about it.
async function summarise(games,live) {
  const told=game=>game.key!=="boss" && game.summary===undefined && (live || game.from);
  const titles=games.filter(told).map(g=>g.topic).filter(t=>!/[.!?]$/.test(t) && !t.includes("|"));
  const pages=titles.length?await introductions(titles):new Map();
  return games.map(game=>{
    let summary=game.summary ?? "";
    if(told(game)){
      const title=game.topic.replace(/ \([^()]+\)$/,""), page=pages.get(game.topic);
      summary=titles.includes(game.topic)
        ? tell(title,page?.extract,page?.description)
        : "In the news. "+game.topic;
    }
    // Old news must not be read out as today's.
    return game.from && summary?"From our archive. "+summary.replace(/^(In the news|Trending on Wikipedia|From our archive)\. /,""):summary;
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
    entry={day,retry:Infinity,promise:cachedProgramme(day,process.env.GEMINI_API_KEY,{log,feed,fresh:makesShows()}),narrated:new Map()};
    cache.set(feed,entry);
  }
  // Every choice of reps shares one programme. Only the script changes.
  if(!entry.narrated.has(reps)) entry.narrated.set(reps,entry.promise.then(show=>narrate({...show,reps})));
  const show=await entry.narrated.get(reps);
  if(!show.live && entry.retry===Infinity) entry.retry=Date.now()+(makesShows()?900000:20000);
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
