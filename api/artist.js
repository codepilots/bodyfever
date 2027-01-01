// Gemini draws one prop or backdrop as shapes, following the house style.
import {COLORS,FLOORS,HORIZONS,KINDS,MOTIONS,checkArt} from "../src/art.js";
import {ask,calls} from "./gemini.js";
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

export async function draw(key,type,brief,options) {
  let note="";
  for(let attempt=0;attempt<2;attempt++){
    const content=await ask(key,{
      systemInstruction:{parts:[{text:type==="prop"?PROP_STYLE:BACKDROP_STYLE}]},
      contents:[{role:"user",parts:[{text:`Draw: ${brief}${note}`}]}],
      tools:[{functionDeclarations:[{name:"draw",description:"Draw the picture.",parametersJsonSchema:tool[type]}]}],
      toolConfig:{functionCallingConfig:{mode:"ANY"}},generationConfig:{thinkingConfig:{thinkingLevel:"low"}},
    },options);
    try { return checkArt(calls(content)[0]?.args,type); }
    catch(error) { note=`\nYour last attempt was refused: ${error.message}`; }
  }
  throw Error("The drawing could not be used. Try a simpler subject.");
}
