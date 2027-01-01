// What Bodyfever refuses, in headlines and in anything Gemini writes or names.
// Word lists catch the obvious. newsroom.js also asks Gemini to judge topics by meaning.

import profanity from "../data/profanity.json" with {type:"json"};
import stoplist from "../data/stoplist.json" with {type:"json"};

// Whole words only, or "grape", "skill" and "comedies" would be refused. "*" allows a longer ending.
const escape=w=>w.replace(/[.+?^${}()|[\]\\]/g,"\\$&").replaceAll("*","[a-z]*");
const words=[...Object.values(stoplist.words).flat(),...profanity.words];
const blocked=new RegExp("(?<![a-z0-9])(?:"+words.map(escape).join("|")+")(?![a-z0-9])","i");

const plain=s=>s.normalize("NFKD").replace(/\p{M}/gu,"").replace(/[’']s\b/g,"");

/** The word that makes a text unsuitable, if there is one. */
export const blockedWord=s=>plain(s).match(blocked)?.[0];
export const safe=s=>typeof s==="string" && s.length>2 && s.length<=120 && !/[<>]/.test(s) && !blockedWord(s);
