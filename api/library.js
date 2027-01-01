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

export async function openLibrary({dir=folder,seed=shipped}={}) {
  const items=new Map();
  const add=item=>{
    try { items.set(item.id,{...item,art:checkArt(item.art,item.type)}); } catch { /* Skip damaged entries. */ }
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
