// The list of shows from previous days. Picking one plays it again.
import {replayLabel} from "./programme.js";
import {chooseReplay} from "./show.js";

const $=id=>document.getElementById(id);
const screen=$("replay-screen"), list=$("replay-list"), status=$("replay-status");

function row(show){
  const item=document.createElement("li"), words=document.createElement("div");
  const name=document.createElement("strong"), games=document.createElement("span"), play=document.createElement("button");
  name.textContent=replayLabel(show);
  games.textContent=show.games.join(", ");
  play.type="button";
  play.textContent="Play";
  play.setAttribute("aria-label","Play "+name.textContent);
  play.onclick=()=>{ screen.close(); chooseReplay({day:show.day,feed:show.feed}); };
  words.append(name,games);
  item.append(words,play);
  return item;
}

$("close-replays").onclick=()=>screen.close();
$("open-replays").onclick=async()=>{
  screen.showModal();
  list.replaceChildren();
  status.textContent="Looking in the archive…";
  try {
    const response=await fetch("/api/shows");
    if(!response.ok) throw Error();
    const shows=await response.json();
    list.replaceChildren(...shows.map(row));
    status.textContent=shows.length?"":"No past shows yet. Today’s show will be here tomorrow.";
  } catch { status.textContent="The archive could not be opened. Close this and try again."; }
};
