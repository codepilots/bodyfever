// Shows from previous days, kept in .cache/ as they were first played.
// They can be replayed, and their games can fill in on a day short of news.

import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {newsFeed} from "../src/news-feeds.js";
import recipes from "../data/minigames.json" with {type:"json"};
import {openLibrary} from "./library.js";

export const cacheDir=new URL("../.cache/",import.meta.url);
export const fileName=(day,feed)=>`daily-${day}${feed==="mixed"?"":"-"+feed}.json`;

/** A saved show, or null if there isn't one that can still be played. */
export async function readShow(day,feed,dir=cacheDir,library) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || newsFeed(feed)!==feed) return null;
  try {
    const show=JSON.parse(await readFile(new URL(fileName(day,feed),dir),"utf8"));
    const playable=show.version===2 && show.day===day && (show.feed ?? "mixed")===feed && show.live && show.games?.length===5;
    if(!playable) return null;
    library??=await openLibrary({dir:new URL("library/",dir)});
    // Keep the archive file exactly as it was first played. Explicitly retired
    // drawings get a visual refresh when the edition is served.
    const games=show.games.map(game=>{
      const big=game.big && {...game.big};
      for(const side of ["win","miss"]) if(big?.[side]?.extra){
        big[side]={...big[side],extra:library.resolve("prop",big[side].extra)};
      }
      return {...game,...(game.prop && {prop:library.resolve("prop",game.prop)}),
        ...(game.backdrop && {backdrop:library.resolve("backdrop",game.backdrop)}),...(big && {big})};
    });
    return {...show,feed,games,...(show.press && {press:library.resolve("backdrop",show.press)})};
  } catch { return null; }
}

// The templates change over time, so an old game may no longer have its move.
const current=game=>Boolean(recipes[game.key]?.includes(game.move) && game.prop && game.backdrop);

/** Every playable show from before the given day, newest first. */
export async function pastShows(before,dir=cacheDir) {
  let names=[];
  try { names=await readdir(dir); } catch { /* Nothing saved yet. */ }
  const found=names.map(name=>name.match(/^daily-(\d{4}-\d{2}-\d{2})(?:-([a-z]+))?\.json$/))
    .filter(m=>m && m[1]<before).sort((a,b)=>b[1].localeCompare(a[1]) || a[0].localeCompare(b[0]));
  const library=await openLibrary({dir:new URL("library/",dir)});
  const shows=await Promise.all(found.slice(0,120).map(([,day,feed="mixed"])=>readShow(day,feed,dir,library)));
  return shows.filter(show=>show?.games.every(current));
}

/** Games to fill a show: the same feed first, in an order that changes each day, never repeating a movement or joke. */
export function fillers(shows,{day,feed,games=[],count}) {
  const order=game=>createHash("sha256").update(day+game.topic).digest("hex");
  const pool=shows.flatMap(show=>show.games.filter(game=>!game.from).map(game=>({...game,from:show.day,near:show.feed===feed})))
    .sort((a,b)=>b.near-a.near || order(a).localeCompare(order(b)));
  const picked=[];
  for(const {near,...game} of pool) {
    if(picked.length>=count) break;
    const clash=[...games,...picked].some(other=>other.key===game.key || other.move===game.move ||
      other.topic===game.topic || other.prop.name===game.prop.name);
    if(!clash) picked.push(game);
  }
  return picked;
}
