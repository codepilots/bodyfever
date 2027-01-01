import {bulletin,exerciseName,lineup,instruction} from "./broadcast-script.js";
import {createGuide,stepDirections} from "./guidance.js";
import {warmCue,guideCue,endGuide,unlock,prepare,speak,speaking,silence,warmingUp} from "./narrator.js";
import {playfield} from "./playfield.js";
import {MOVES} from "./moves.js";
import {createMoveDetector} from "./detectors.js";
import {createRound} from "./round.js";

const el=id=>document.getElementById(id);
const stage=el("stage"), button=el("daily"), strip=el("bulletin"), panel=el("broadcast");
function text(id,value){
  const node=el(id);
  if(node.textContent===value) return;
  node.textContent=value;
  if(id==="cue") node.classList.toggle("long",value.length>11);
}
const draw=playfield(el("field"),el("props"));
let frame;
export function renderShow(anchors,now){
  if(!frame) return;
  const {game,s,out,end}=frame;
  draw(game,s,out,anchors,s.done ? (now-end)/1000 : 0);
}

el("exit-show").onclick=()=>button.click();
document.addEventListener("keydown",event=>{
  if(playing && event.key==="Escape") button.click();
});
const results=[];
let show,queue,game,detector,advance,waiting,request,playing=false;

function controls(active){
  playing=active;
  if(active) unlock();
  else silence();
  frame=null;
  if(active) stage.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement===stage) document.exitFullscreen().catch(()=>{});
  stage.classList.toggle("on-air",active);
  panel.hidden=!active;
  el("move-select").closest(".move-controls").hidden=active;
  for(const id of ["move-select","next-btn"]) el(id).disabled=active;
  button.textContent=active?"EXIT SHOW":"PLAY DAILY SHOW";
}

button.onclick=async()=>{
  if(playing){
    request?.abort();
    controls(false);
    strip.hidden=true;
    el("move-select").dispatchEvent(new Event("change"));
    return;
  }
  controls(true);
  queue=null;
  el("edition").hidden=true;
  strip.hidden=false;
  text("ticker","Checking the newsroom…");
  text("cue","STAND BY");
  panel.dataset.state="";
  text("clock","");
  el("scene").hidden=true;
  text("detail","Tuning in…");
  const current=request=new AbortController();
  try {
    const response=await fetch("/api/daily",{signal:current.signal});
    if(!response.ok) throw Error();
    show=await response.json();
    if(current!==request || current.signal.aborted) return;
    results.length=0;
    queue=lineup(show);
    show.narration=queue.map((round,i)=>{
      const line=show.narration?.[i];
      return line?.challenge ? line : bulletin(round,show.live && i<5?round.topic:"");
    });
    prepare(show.narration,show.cues,queue.map(stepDirections));
    text("ticker",(show.live?"LIVE TOPICS":"LOCAL EDITION")+" • "+show.day+" • Good evening. The news has escaped. Catch it!");
    text("cue","GET READY");
    text("detail","Five rounds + boss");
    waiting=performance.now()+2500;
    game=null;
  } catch {
    if(current.signal.aborted) return;
    controls(false);
    text("ticker","Newsroom offline. Retry the show or play a practice move.");
  }
};

function next(now){
  if(!queue.length) return paper();
  game=queue.shift();
  // Show the stage and props while the introduction plays, with the clock frozen.
  frame={game,s:{elapsed:0,progress:0,phase:0},out:{step:0}};
  text("cue","GET READY");
  text("detail",exerciseName(game));
  el("meter").value=0;
  el("timebar").style.transform="scaleX(1)";
  game.introUntil=now+1200;
  game.script=show.narration[results.length];
  if(game.script.icon) game.actor={...game.actor,icon:game.script.icon};
  speak(results.length);
  detector=createMoveDetector({...MOVES[game.move],target:Infinity});
  advance=createRound(game);
  game.guide=createGuide(game);
  el("scene").hidden=false;
  const unit=game.move==="march-on-the-spot"?"steps":MOVES[game.move].hold?"sec":game.key==="dodge"?"dodges":game.key==="charge"?"bars":"reps";
  text("clock",game.seconds+"s");
  el("meter").setAttribute("aria-label",game.target+" "+unit);
  text("number",game.key==="boss"?game.topic:"ROUND "+(results.length+1)+" / 5");
  text("game-name",game.title);
  text("goal",game.script.challenge);
  text("story",show.live && game.key!=="boss"?game.topic:"");
  panel.dataset.state="";
  el("score").dataset.unit=unit;
  text("score",game.target+" "+unit);
  text("ticker",[(show.live?"DAILY":"LOCAL"),game.key==="boss"?game.topic:
    (results.length+1)+"/5 • "+game.title+(show.live?" • "+game.topic:""),game.goal+" • "+game.target+" "+unit].join(" — "));
}

function paper(){
  controls(false);
  strip.hidden=true;
  const wins=results.slice(0,5).filter(x=>x.won);
  const boss=results.slice(5).every(x=>x.won);
  const best=wins[0]?.game ?? results[0].game;
  text("dateline",show.day+" • "+(show.live?"Daily":"Local")+" edition • "+wins.length+"/5 wins");
  text("headline",boss?"Local hero breaks the news machine":wins.length?
    best.title+" steals the show":"Underdog demands a recount");
  text("byline",best.actor.icon+" Witnesses report "+best.actor.name+" at the scene. "+
    (boss?"Both boss gears stopped.":"The boss prints another edition."));
  el("scores").replaceChildren(...results.slice(0,5).map(({game,won})=>{
    const item=document.createElement("li");
    item.textContent=(won?"★ ":"○ ")+game.title+" — "+(won?game.script.win:game.script.miss);
    return item;
  }));
  el("transcript").replaceChildren(...results.map(({game},i)=>{
    const item=document.createElement("li");
    item.textContent=game.script.text+" "+instruction(game)+" "+(results[i].won?game.script.win:game.script.miss);
    if(show.live && game.key!=="boss"){
      const article=/[.!?]$/.test(game.topic)?"Portal:Current_events":encodeURIComponent(game.topic.replaceAll(" ","_"));
      const link=document.createElement("a");
      link.href="https://en.wikipedia.org/wiki/"+article;
      link.textContent="Wikipedia";
      item.append(" ",link);
    }
    return item;
  }));
  el("edition").hidden=false;
  el("edition").scrollIntoView({block:"nearest"});
}

function animate(s,out){
  frame={game,s,out,end:performance.now()};
  const value=s.progress*game.target;
  text("score",Math.floor(value+0.00001)+" / "+game.target+" "+el("score").dataset.unit);
  el("meter").value=s.progress;
  el("timebar").style.transform="scaleX("+s.left/game.seconds+")";
  panel.dataset.state=!s.ready?"paused":s.left<=3?"urgent":"";
  text("detail",exerciseName(game));
}

export function broadcast(pose,now){
  button.disabled=!stage.classList.contains("live");
  if(!playing || !queue || now<waiting) return;
  if(!game){
    if(speaking()) return;
    if(!results.length && now<waiting+3000 && warmingUp()) return;
    next(now);
    if(!playing) { queue=null; return; }
  }
  if(game.introUntil){
    if(now<game.introUntil || speaking()) return;
    game.introUntil=0;
    warmCue(game.script.win);
    endGuide();
  }
  const out=detector.update(pose,now);
  const s=advance(out,now);
  const help=game.guide(out,s,Boolean(pose),now);
  if(help.say) guideCue(help.say);
  animate(s,out);
  text("clock",s.ready?Math.ceil(s.left)+"s":"Paused");
  if(help.cue) text("cue",help.cue.toUpperCase());
  if(s.done){
    endGuide();
    const payoff=s.won?game.script.win:game.script.miss;
    guideCue(payoff);
    results.push({game,won:s.won});
    panel.dataset.state=s.won?"win":"miss";
    text("cue",s.won?"NAILED IT!":"OOPS!");
    text("detail",payoff);
    text("ticker",game.title+" • "+payoff);
    waiting=now+1800;
    game=null;
  }
  return out;
}
