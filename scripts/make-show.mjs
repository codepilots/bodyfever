// Make today's show now, even while the server is paused: npm run show [-- world]
import {cachedProgramme} from "../api/daily.js";
import {newsFeed} from "../src/news-feeds.js";
import {cost,spent} from "../api/usage.js";

const [asked="mixed"]=process.argv.slice(2), feed=newsFeed(asked), since=new Date().toISOString(), day=since.slice(0,10);
if(feed!==asked) { console.error(`There is no ${asked} feed.`); process.exit(1); }
if(!process.env.GEMINI_API_KEY) { console.error("Set GEMINI_API_KEY first."); process.exit(1); }
const show=await cachedProgramme(day,process.env.GEMINI_API_KEY,{feed,log:console.log});
console.log(show.live?`${day} ${feed}: ${show.games.map(g=>g.title).join(", ")}`:"No new show could be made.");
console.log("Cost: $"+(await spent(day,{since})).reduce((sum,r)=>sum+(cost(r.model,r) ?? 0),0).toFixed(3));
