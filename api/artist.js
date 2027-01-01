// Gemini draws one prop or backdrop as shapes, following the house style.
import {COLORS,FLOORS,HORIZONS,KINDS,MOTIONS,checkArt} from "../src/art.js";
import {ask,calls} from "./gemini.js";
import {preview} from "./preview.js";
import {BACKDROP_STYLE,PROP_STYLE} from "./style.js";

const color={type:"string",enum:Object.keys(COLORS)};
const shape={type:"object",required:["kind","color","points"],properties:{
  kind:{type:"string",enum:KINDS},color,points:{type:"array",items:{type:"number"}},
  width:{type:"number"},outline:{type:"boolean"},dots:{type:"boolean"}}};
const tool={
  prop:{type:"object",required:["shapes"],properties:{shapes:{type:"array",items:shape}}},
  backdrop:{type:"object",required:["sky","horizon","floor","shapes"],properties:{
    sky:color,horizon:{type:"string",enum:HORIZONS},floor:{type:"string",enum:FLOORS},
    shapes:{type:"array",items:{...shape,properties:{...shape.properties,motion:{type:"string",enum:MOTIONS}}}}}},
};

// The small model drew the first library. This one is far better, at about two cents a picture.
export const ARTIST="gemini-helium";
const LOOKS=0;
const REVIEW=`Look at it like a strict art director. Would a child name it at once from across a room? Look for parts that float, gaps, wrong overlaps,
lopsided or missing features, muddy colours and empty areas. Then draw the whole picture again, clearly better: fix every fault, improve the silhouette,
and add light, shade and character. Keep what already works.`;
const ARTISTS=[ARTIST,"gemini-3.5-flash-lite"];

/**
 * Draw a picture. With `looks` above 0 the artist is then shown its own work, as the player
 * would see it, and draws it again with the faults put right.
 */
export async function draw(key,type,brief,{looks=LOOKS,...options}={}) {
  const request={
    systemInstruction:{parts:[{text:type==="prop"?PROP_STYLE:BACKDROP_STYLE}]},
    tools:[{functionDeclarations:[{name:"draw",description:"Draw the picture.",parametersJsonSchema:tool[type]}]}],
    toolConfig:{functionCallingConfig:{mode:"ANY"}},
  };
  const attempt=async(parts,thinkingLevel,job)=>{
    let note="";
    for(let n=0;n<2;n++){
      const content=await ask(key,{...request,contents:[{role:"user",parts:[...parts,...(note?[{text:note}]:[])]}],
        generationConfig:{thinkingConfig:{thinkingLevel}}},{models:ARTISTS,timeout:60000,job,...options});
      try { return checkArt(calls(content)[0]?.args,type); }
      catch(error) { note=`Your last attempt was refused: ${error.message}`; }
    }
    throw Error("The drawing could not be used. Try a simpler subject.");
  };
  let art=await attempt([{text:`Draw: ${brief}`}],"low",`drawing ${type}s`);
  for(let n=0;n<looks;n++){
    try { art=await attempt([{text:`The brief: ${brief}\nThis is your first version, and how it looks on screen:\n${JSON.stringify(art)}`},
      {inlineData:{mimeType:"image/png",data:preview(art,type,type==="prop"?3:2).toString("base64")}},{text:REVIEW}],"medium",`redrawing ${type}s`); }
    catch { break; /* The first version was good enough to pass, so keep it. */ }
  }
  return art;
}
