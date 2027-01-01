import {newsFeed} from "./news-feeds.js";
import {repsChoice} from "./broadcast-script.js";

const KEY="bodyfever.settings.v1";
const defaults={
  feed:"mixed", reps:0, length:"standard", body:"auto", hair:"", hairColor:"#3b2418", skin:"#c68a63",
  muted:false, camera:"", cameraShape:"auto", zoom:null, practiceMove:"squat", practiceMode:"all", record:false, rotation:"auto", turn:0, reel:"avatar", music:true
};

function choice(value,allowed,fallback){
  return allowed.includes(value)?value:fallback;
}
function color(value,fallback){
  return typeof value==="string" && /^#[0-9a-f]{6}$/i.test(value)?value:fallback;
}
function string(value,fallback){
  return typeof value==="string" && value.length<=256?value:fallback;
}
export function normalizeSettings(value={}){
  value=value && typeof value==="object"?value:{};
  return {
    feed:newsFeed(value.feed),
    reps:repsChoice(value.reps),
    length:choice(value.length,["quick","standard","long"],value.rounds<=3?"quick":defaults.length),
    body:choice(value.body,["auto","female","male"],defaults.body),
    hair:choice(value.hair,["","ponytail","bob","curls","short","long"],defaults.hair),
    hairColor:color(value.hairColor,defaults.hairColor),
    skin:choice(value.skin,["#f2c9a8","#dba47c","#c68a63","#9a6340","#6b422b"],defaults.skin),
    muted:value.muted===true,
    camera:string(value.camera,defaults.camera),
    cameraShape:choice(value.cameraShape,["auto","4:3","16:9"],defaults.cameraShape),
    zoom:typeof value.zoom==="number" && Number.isFinite(value.zoom) && value.zoom>=0?value.zoom:null,
    practiceMove:string(value.practiceMove,defaults.practiceMove),
    practiceMode:choice(value.practiceMode,["all","seated","head"],defaults.practiceMode),
    record:value.record===true,
    music:value.music!==false,
    reel:choice(value.reel,["avatar","camera","off"],defaults.reel),
    rotation:choice(value.rotation,["auto","0","90","180","270"],defaults.rotation),
    turn:choice(value.turn,[0,90,180,270],defaults.turn) // last one found automatically
  };
}

let preferences;
export function settings(){
  if(!preferences){
    try {preferences=normalizeSettings(JSON.parse(globalThis.localStorage.getItem(KEY)));}
    catch {preferences={...defaults};}
  }
  return {...preferences};
}
export function saveSettings(changes){
  preferences=normalizeSettings({...settings(),...changes});
  try {globalThis.localStorage.setItem(KEY,JSON.stringify(preferences));}
  catch { /* Private or restricted storage still allows preferences for this session. */ }
  return {...preferences};
}
