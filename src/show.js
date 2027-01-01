import {settings} from "./settings.js";
import {NEWS_FEEDS} from "./news-feeds.js";
import {bulletin,exerciseName,lineup,shorten} from "./broadcast-script.js";
import {framingHint} from "./framing.js";
import {createGuide,directions,tips} from "./guidance.js";
import {guideCue,endGuide,unlock,prepare,preload,resumeAudio,speak,speaking,silence} from "./narrator.js";
import {FLOOR,COLORS,paintArt} from "./art.js";
import {playfield} from "./playfield.js";
import {MOVES} from "./moves.js";
import {createCloseup} from "./closeup.js";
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
let rounds=5;
let show,queue,game,detector,advance,waiting,request,playing=false;

function controls(active){
  playing=active;
  if(active) unlock();
  else silence();
  frame=null;
  el("audio-setup").hidden=!active;
  if(active) stage.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement===stage) document.exitFullscreen().catch(()=>{});
  stage.classList.toggle("on-air",active);
  panel.hidden=!active;
  el("open-settings").disabled=active;
  for(const id of ["move-select","next-btn"]) el(id).disabled=active;
  button.textContent=active?"EXIT SHOW":"PLAY DAILY SHOW";
}

button.onclick=async()=>{
  if(playing){
    request?.abort();
    controls(false);
    strip.hidden=true;
    closeup.hide();
    showEffort({});
    el("move-select").dispatchEvent(new Event("change"));
    return;
  }
  controls(true);
  queue=null;
  game=null;
  waiting=Infinity;
  el("audio-start").hidden=true;
  el("audio-retry").hidden=true;
  el("audio-progress").removeAttribute("value");
  text("audio-title","Preparing today's show");
  text("audio-status","Getting the headlines…");
  text("audio-note","The full show downloads to your device before the first round.");
  el("edition").hidden=true;
  strip.hidden=false;
  text("ticker","Checking the newsroom…");
  text("cue","STAND BY");
  panel.dataset.state="";
  text("clock","");
  el("scene").hidden=true;
  text("detail","Tuning in…");
  const current=request=new AbortController();
  const {feed,reps}=settings();
  rounds=settings().rounds;
  const feedLabel=NEWS_FEEDS[feed];
  text("audio-title","Preparing "+feedLabel);
  try {
    const response=await fetch("/api/daily?"+new URLSearchParams({feed,reps}),{signal:current.signal});
    if(!response.ok) throw Error();
    show=await response.json();
    if(current!==request || current.signal.aborted) return;
    results.length=0;
    queue=lineup(show);
    show.narration=queue.map((round,i)=>{
      const line=show.narration?.[i];
      return line?.challenge ? line : bulletin(round,show.live && i<5?round.topic:"");
    });
    queue=shorten(queue,rounds);
    show.narration=shorten(show.narration,rounds);
    // Include framing, every movement step, and both endings for every round.
    const texts=new Set(queue.flatMap((round,i)=>[
      ...directions(round),show.narration[i].win,show.narration[i].miss
    ]));
    const supplied=new Map((show.cues ?? []).map(clip=>[clip.text,clip]));
    prepare(show.narration,[...texts].map(text=>supplied.get(text) ?? {text}),feed,reps);
    text("ticker",(show.live?feedLabel:"LOCAL EDITION · "+feedLabel+" unavailable")+" • "+show.day);
    await prepareAudio(current);
  } catch {
    if(current.signal.aborted) return;
    controls(false);
    text("ticker","Newsroom offline. Retry the show or play a practice move.");
  }
};

async function prepareAudio(current){
  el("audio-start").hidden=true;
  el("audio-retry").hidden=true;
  text("audio-title","Loading speech");
  text("audio-note","First-time clips may take a moment to generate. Cached shows load faster.");
  const result=await preload(({completed,total,missing})=>{
    if(current!==request || current.signal.aborted) return;
    el("audio-progress").max=total;
    el("audio-progress").value=completed;
    text("audio-status",`${completed-missing} / ${total} clips ready`+
      (missing?` · ${missing} unavailable so far`:""));
  });
  if(current!==request || current.signal.aborted || result.aborted) return;
  text("audio-title",result.missing?"Some speech is unavailable":"Ready to play!");
  const fallback=Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const unavailable=show.live?"":"Live "+NEWS_FEEDS[show.feed ?? settings().feed]+" is unavailable. This is a local edition. ";
  text("audio-note",unavailable+(result.missing
    ?fallback?"Retry the missing clips, or start with your device’s voice for those lines."
      :"Retry the missing clips, or start with on-screen instructions for those lines."
    :"All speech is downloaded and decoded. Tap start when you're ready."));
  text("audio-start",result.missing?(fallback?"START WITH DEVICE VOICE":"START WITH MISSING AUDIO"):"START SHOW");
  el("audio-start").hidden=false;
  el("audio-retry").hidden=!result.missing;
}

el("audio-retry").onclick=()=>prepareAudio(request);
el("audio-start").onclick=async()=>{
  const current=request;
  el("audio-start").disabled=true;
  try {
    await resumeAudio();
    if(current!==request || current.signal.aborted) return;
    el("audio-setup").hidden=true;
    waiting=performance.now();
    game=null;
    text("cue","GET READY");
  } finally {
    el("audio-start").disabled=false;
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
  speak(results.length);
  detector=createMoveDetector({...MOVES[game.move],target:Infinity});
  advance=createRound(game);
  game.tried=new Map();
  game.guide=createGuide(game);
  el("scene").hidden=false;
  const unit=game.move==="march-on-the-spot"?"steps":MOVES[game.move].hold?"sec":game.key==="dodge"?"dodges":game.key==="charge"?"bars":"reps";
  text("clock",game.seconds+"s");
  el("meter").setAttribute("aria-label",game.target+" "+unit);
  text("number",game.key==="boss"?game.topic:"ROUND "+(results.length+1)+" / "+rounds);
  text("game-name",game.title);
  text("goal",game.script.challenge);
  text("story",show.live && game.key!=="boss"?game.topic:"");
  panel.dataset.state="";
  el("score").dataset.unit=unit;
  text("score",game.target+" "+unit);
  text("ticker",[(show.live?"DAILY":"LOCAL"),game.key==="boss"?game.topic:
    (results.length+1)+"/"+rounds+" • "+game.title+(show.live?" • "+game.topic:""),game.goal+" • "+game.target+" "+unit].join(" — "));
}

// The lead story's own set and prop, printed as the front-page picture.
function frontPage({prop,backdrop}){
  const canvas=el("front-picture"), c=canvas.getContext("2d"), k=canvas.width/160;
  canvas.hidden=!(prop && backdrop);
  if(canvas.hidden) return;
  canvas.setAttribute("aria-label",prop.name+" at the "+backdrop.name);
  const sky=c.createLinearGradient(0,0,0,FLOOR*k);
  sky.addColorStop(0,COLORS[backdrop.art.sky]);
  sky.addColorStop(1,COLORS[backdrop.art.horizon]);
  c.fillStyle=sky;
  c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle=COLORS[backdrop.art.floor];
  c.fillRect(0,FLOOR*k,canvas.width,canvas.height);
  c.save(); c.scale(k,k);
  paintArt(c,backdrop.art,"backdrop");
  c.translate(50,32); c.scale(.6,.6);
  paintArt(c,prop.art,"prop");
  c.restore();
}

function paper(){
  controls(false);
  strip.hidden=true;
  const wins=results.slice(0,rounds).filter(x=>x.won);
  const boss=results.slice(rounds).every(x=>x.won);
  const best=wins[0]?.game ?? results[0].game;
  text("dateline",show.day+" • "+(show.live?NEWS_FEEDS[show.feed ?? settings().feed]:"Local edition")+" • "+wins.length+"/"+rounds+" wins");
  text("headline",boss?"Local hero breaks the news machine":wins.length?
    best.title+" steals the show":"Underdog demands a recount");
  frontPage(best);
  text("byline","“"+(wins[0]?best.script.win:best.script.miss).replace(/^(Relax|Stand up)\. /,"")+"” say witnesses. "+
    (boss?"Both boss gears stopped.":"The boss prints another edition."));
  el("scores").replaceChildren(...results.slice(0,rounds).map(({game,won,why})=>{
    const item=document.createElement("li");
    item.textContent=(won?"★ ":"○ ")+game.title+" — "+(won?game.script.win:game.script.miss)+(why?" "+why:"");
    return item;
  }));
  el("transcript").replaceChildren(...results.map(({game},i)=>{
    const item=document.createElement("li");
    item.textContent=game.script.text+" "+(results[i].won?game.script.win:game.script.miss);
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

// The bar fills with the movement. Full means it counted.
function showEffort({amount}){
  const bar=el("effort");
  bar.hidden=amount===undefined;
  if(bar.hidden) return;
  bar.firstElementChild.style.transform="scaleX("+amount+")";
  bar.dataset.close=amount>=.98?"yes":amount>=.6?"nearly":"";
}

/** What most often stopped the move counting in a missed round. */
function reason(game){
  if((game.unseen ?? 0)>game.frames*.4) return "Tip: I couldn’t see enough of you. Check the camera view.";
  const known=tips(game.move);
  const [tip]=[...game.tried].filter(([t])=>known.includes(t)).sort((a,b)=>b[1]-a[1])[0] ?? [];
  return tip?"Tip: "+tip[0].toLowerCase()+tip.slice(1)+".":"";
}

const closeup=createCloseup(el("closeup"));

function animate(s,out){
  frame={game,s,out,end:performance.now()};
  const value=s.progress*game.target;
  text("score",Math.floor(value+0.00001)+" / "+game.target+" "+el("score").dataset.unit);
  el("meter").value=s.progress;
  el("timebar").style.transform="scaleX("+s.left/game.seconds+")";
  panel.dataset.state=!s.ready?"paused":s.left<=3?"urgent":"";
  text("detail",exerciseName(game));
}

/** The round being played, or null between rounds. */
export const currentRound=()=>game?.introUntil?null:game;

export function broadcast(pose,now,landmarks){
  button.disabled=!stage.classList.contains("live");
  if(!playing || !queue || now<waiting) return;
  if(!game){
    if(speaking()) return;
    next(now);
    if(!playing) { queue=null; return; }
  }
  if(game.introUntil){
    if(now<game.introUntil || speaking()) return;
    game.introUntil=0;
    endGuide();
  }
  const out=detector.update(pose,now);
  const s=advance(out,now);
  const help=game.guide(out,s,Boolean(pose),now);
  if(help.say) guideCue(help.say);
  animate(s,out);
  text("clock",s.ready?Math.ceil(s.left)+"s":"Paused");
  // Say what is wrong in the small line under the big direction.
  const unseen=!out.visible && pose && landmarks?framingHint(out.missing,landmarks):"";
  if(help.tip || unseen) text("detail",help.tip || unseen);
  showEffort(s.ready?out:{});
  closeup.update({id:game.move,move:MOVES[game.move],picture:el("video"),landmarks,out,now,
    aspect:el("video").videoWidth/el("video").videoHeight,stuck:Boolean(help.tip),mirror:!stage.classList.contains("rear")});
  if(out.visible && out.tip) game.tried.set(out.tip,(game.tried.get(out.tip) ?? 0)+1);
  if(unseen) game.unseen=(game.unseen ?? 0)+1;
  game.frames=(game.frames ?? 0)+1;
  if(help.cue) text("cue",help.cue.toUpperCase());
  if(s.done){
    endGuide();
    const payoff=s.won?game.script.win:game.script.miss;
    guideCue(payoff);
    const why=s.won?"":reason(game);
    showEffort({});
    closeup.hide();
    game.won=s.won;
    results.push({game,won:s.won,why});
    panel.dataset.state=s.won?"win":"miss";
    text("cue",s.won?"NAILED IT!":"OOPS!");
    text("detail",why || payoff);
    text("ticker",game.title+" • "+payoff);
    waiting=now+1800;
    game=null;
  }
  return out;
}
