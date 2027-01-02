// The prop store: drawings kept so they can be reused instead of redrawn.
// data/library.json ships with the game (checked by eye). New drawings that make
// it into a published show are added to .cache/library/, one JSON file each.

import {createHash} from "node:crypto";
import {mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {checkArt} from "../src/art.js";

const shipped=new URL("../data/library.json",import.meta.url);
const folder=new URL("../.cache/library/",import.meta.url);
export const words=s=>s.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2).map(w=>w.replace(/(?<=..)s$/,""));

export function makeItem(type,name,tags,art,by) {
  const slug=words(name).join("-").slice(0,40)||type;
  const id=slug+"-"+createHash("sha256").update(JSON.stringify(art)).digest("hex").slice(0,6);
  return {id,type,name,tags,art,...(by && {by})};
}

// Saved shows embed an art snapshot instead of a library id. Small rounding
// differences can occur when a prop has been normalised more than once.
function sameDrawing(a,b,type){
  if(!a?.shapes || !b?.shapes || a.shapes.length!==b.shapes.length) return false;
  if(type==="backdrop" && ["sky","horizon","floor"].some(key=>a[key]!==b[key])) return false;
  return a.shapes.every((shape,i)=>{
    const other=b.shapes[i];
    return Array.isArray(other?.points) && shape.kind===other.kind && shape.color===other.color &&
      (shape.outline!==false)===(other.outline!==false) && Boolean(shape.dots)===Boolean(other.dots) &&
      (shape.motion??"none")===(other.motion??"none") && Math.abs((shape.width??0)-(other.width??0))<=.3 &&
      shape.points.length===other.points.length && shape.points.every((n,j)=>Math.abs(n-other.points[j])<=.3);
  });
}

export async function openLibrary({dir=folder,seed=shipped}={}) {
  const items=new Map();
  const add=item=>{
    try {
      const previous=items.get(item.id);
      // A deployed cache may still have the original file after the shipped
      // library has retired it. An older copy must not revive that drawing.
      const replacedBy=item.replacedBy??previous?.replacedBy;
      items.set(item.id,{...item,art:checkArt(item.art,item.type),
        ...((item.replaced || previous?.replaced || replacedBy) && {replaced:true}),...(replacedBy && {replacedBy})});
    } catch { /* Skip damaged entries. */ }
  };
  try { JSON.parse(await readFile(seed,"utf8")).forEach(add); } catch { /* No shipped library. */ }
  try {
    for(const name of (await readdir(dir)).filter(n=>n.endsWith(".json")).sort()){
      try { add(JSON.parse(await readFile(new URL(name,dir),"utf8"))); } catch { /* Skip it. */ }
    }
  } catch { /* Nothing saved yet. */ }
  return {
    get:id=>items.get(id),
    all:type=>[...items.values()].filter(i=>i.type===type),
    /** Refresh a retired picture without changing the saved story or its spoken name. */
    resolve(type,picture){
      if(!picture?.art) return picture;
      let old=items.get(picture.id);
      if(old?.type!==type || !old.replacedBy){
        old=[...items.values()].find(item=>item.type===type && item.replacedBy &&
          typeof picture.name==="string" && item.name.toLowerCase()===picture.name.toLowerCase() && sameDrawing(item.art,picture.art,type));
      }
      if(!old?.replacedBy) return picture;
      const visited=new Set([old.id]);
      let item=old;
      while(item.replacedBy){
        const next=items.get(item.replacedBy);
        if(!next || next.type!==type || visited.has(next.id)) return picture;
        visited.add(next.id); item=next;
      }
      return item.replaced?picture:{...picture,art:item.art};
    },
    /** Best matches first. A word in the name counts for more than a tag. */
    search(type,query,limit=6){
      const wanted=new Set(words(query));
      const score=item=>{
        const name=words(item.name), tags=words(item.tags.join(" "));
        return [...wanted].reduce((n,w)=>n+(name.includes(w)?3:tags.includes(w)?1:0),0);
      };
      return this.all(type).filter(item=>!item.replaced).map(item=>[score(item),item]).filter(([n])=>n)
        .sort((a,b)=>b[0]-a[0]).slice(0,limit).map(([,item])=>item);
    },
    async save(item){
      if(items.has(item.id)) return;
      items.set(item.id,item);
      try {
        await mkdir(dir,{recursive:true});
        await writeFile(new URL(item.id+".json",dir),JSON.stringify(item));
      } catch { /* A read-only host keeps it in memory only. */ }
    },
  };
}
