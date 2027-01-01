// What the host says about a story: enough to know why it is worth a game.
import {blockedWord} from "./safety.js";

const count=s=>s.split(/\s+/).length;
const plain=s=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();

/** Wikipedia's introduction as clean sentences, without brackets or anything unsuitable. */
export function sentences(intro=""){
  let text=intro.replace(/\s+/g," ");
  for(let was;was!==text;){ was=text; text=text.replace(/\s*\([^()]*\)/g,""); }
  return text.replace(/\s+([.,;])/g,"$1").split(/(?<=[\p{Ll}\d)%"”]{2}[.!?]["”]?)(?<!\b(?:Bros|Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|No|Inc|Ltd|Co)\.)\s+(?=["“]?[\p{Lu}\d])/u)
    .map(s=>s.trim()).filter(s=>/[.!?]["”]?$/.test(s) && !/[<>=]/.test(s) && !blockedWord(s));
}

/** Two sentences without any help from Gemini: what it is, then the newest thing about it. */
export function tell(title,intro,description,year=new Date().getUTCFullYear()){
  const all=sentences(intro), short=s=>count(s)<=28;
  const named=title+(description && !blockedWord(description)?", "+description:"")+".";
  const first=all[0] && short(all[0])?all[0]:named;
  const rest=all.slice(1).filter(short);
  const recent=s=>s.includes(String(year))?2:s.includes(String(year-1))?1:0;
  const best=rest.reduce((a,b)=>a===undefined || recent(b)>recent(a)?b:a,undefined);
  return [first,best].filter(Boolean).join(" ");
}

/** True if every number and name in a retelling is in its source. Invented facts mostly show up there. */
export function grounded(text,source){
  const known=plain(source), have=new Set(known.match(/[\p{L}\d]+/gu) ?? []);
  const numbers=text.match(/\d[\d,.]*/g) ?? [];
  if(numbers.some(n=>!known.includes(n.replace(/[.,]+$/,"")))) return false;
  // The first word of a sentence has a capital anyway, so only the others tell us something.
  const names=text.replace(/(^|[.!?]["”]?\s+)["“]?[\p{L}\d'’-]+/gu,"$1").match(/[\p{L}\d]+/gu)?.filter(w=>/\p{Lu}/u.test(w)) ?? [];
  return names.every(name=>have.has(plain(name)));
}

/** Pages that are always among the most read have no story behind them. `past` holds earlier counts. */
export const evergreen=(views,past)=>past.length>=3 && past.every(v=>v>0) && views<1.5*Math.min(...past);
