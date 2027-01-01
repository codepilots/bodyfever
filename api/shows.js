import {pastShows} from "./archive.js";

/** Lists the previous shows that can be replayed, newest first. */
export default async function shows(req,res) {
  if(req.method!=="GET") return res.writeHead(405).end();
  const past=await pastShows(new Date().toISOString().slice(0,10));
  res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"public, max-age=60"});
  res.end(JSON.stringify(past.map(({day,feed,games})=>({day,feed,games:games.map(g=>g.title)}))));
}
