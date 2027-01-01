// What Gemini cost on a day: npm run costs [-- 2027-01-01 [from this time]]
import {spent,totals} from "../api/usage.js";
const [day=new Date().toISOString().slice(0,10),since]=process.argv.slice(2);
const rows=await spent(day,{since});
if(!rows.length) console.log("No requests recorded.");
else for(const by of [["model"],["job","model"],["day"]]){
  console.table(Object.fromEntries(totals(rows.map(r=>({...r,day})),...by).map(({name,dollars,...t})=>[name,{...t,price:dollars===null?"unknown":"$"+dollars.toFixed(4)}])));
}
