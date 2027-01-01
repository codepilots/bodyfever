import {MOVES} from "./moves.js";
import {createMoveDetector} from "./detectors.js";
import {createRound} from "./round.js";

const el=id=>document.getElementById(id);
const stage=el("stage"), button=el("daily"), strip=el("bulletin"), panel=el("broadcast");
const text=(id,value)=>{if(el(id).textContent!==value) el(id).textContent=value;};
const results=[];
let show,queue,game,detector,advance,waiting,request,playing=false;

function controls(active){
  playing=active;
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
  text("clock","");
  el("scene").hidden=true;
  const current=request=new AbortController();
  try {
    const response=await fetch("/api/daily",{signal:current.signal});
    if(!response.ok) throw Error();
    show=await response.json();
    if(current!==request || current.signal.aborted) return;
    results.length=0;
    // The two halves share one boss score and a combined 14-second limit.
    const spare=["march-on-the-spot","biceps-curls","shoulder-rolls","calf-raises",
      "mini-squats","sideways-bend","knee-lifts"].filter(id=>!show.games.some(g=>g.move===id));
    queue=[...show.games,...spare.slice(0,2).map((move,i)=>({
      key:"boss",title:"Stop the press",actor:{icon:"📰"},prop:"💥",icon:"📣",seconds:7,
      speed:3,move,target:2,topic:"Boss • "+(i+1)+"/2",goal:"Jam the headline machine",
      success:i?"Press stopped!":"One gear left!",failure:"The printer eats your lunch."
    }))];
    text("ticker",(show.live?"LIVE TOPICS":"LOCAL EDITION")+" • "+show.day+" • Good evening. The news has escaped. Catch it!");
    text("cue","GET READY");
    waiting=performance.now()+2500;
    game=null;
  } catch {
    if(current.signal.aborted) return;
    controls(false);
    text("ticker","Newsroom offline. Retry the show or play a practice move.");
  }
};

function next(){
  if(!queue.length) return paper();
  game=queue.shift();
  detector=createMoveDetector({...MOVES[game.move],target:Infinity});
  advance=createRound(game);
  el("scene").hidden=false;
  const unit=MOVES[game.move].hold?"sec":game.key==="dodge"?"dodges":game.key==="charge"?"bars":"reps";
  text("clock",game.seconds+"s");
  el("meter").setAttribute("aria-label",game.target+" "+unit);
  text("star",game.actor.icon);
  text("prop",game.prop);
  text("tool",game.icon);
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
    item.textContent=(won?"★ ":"○ ")+game.title+" — "+(won?game.success:game.failure);
    return item;
  }));
  el("edition").hidden=false;
  el("edition").scrollIntoView({block:"nearest"});
}

function animate(s,out){
  const p=s.progress, t=s.elapsed, down=Boolean(out.step);
  const bounce=Math.sin(t*game.speed*3)*4;
  let x=0,y=bounce,r=0,z=1,h=1;
  let tool=game.icon;
  switch(game.key){
    case "launch": y=35-70*p; r=down?-20:10; break;
    case "press": h=down?0.3:1; tool=tool.repeat(Math.ceil(p*game.target)); break;
    case "inflate": z=0.6+1.5*p; break;
    case "dodge": y=down?35:-15; tool=s.phase>0.68 && s.phase<0.82?"💥":"📸"; break;
    case "smash": r=down?45:0; tool=tool.repeat(Math.ceil(3*(1-p))); break;
    case "reel": y=40-80*p; x=bounce*3; break;
    case "freeze": z=1-p*0.5; tool=tool.repeat(Math.ceil(p*3)); break;
    case "balance": r=out.holding?0:bounce*7; y=20-p*30; break;
    case "beat": z=s.green?1.2:0.7; break;
    case "race": x=80*p-40; tool="🐌"; break;
    case "charge": r=p*360; z=0.8+p; break;
    case "stack": y=25-50*p; tool=tool.repeat(Math.ceil(p*game.target)); break;
    case "boss": r=t*180; z=1.5-p;
  }
  text("tool",tool);
  el("tool").style.transform=game.key==="race"?"translateX("+(80*t/game.seconds-40)+"px)":"";
  el("star").style.transform=`translate(${x}px,${y}px) rotate(${r}deg) scale(${z},${z*h})`;
  el("meter").value=p;
  el("meter").style.accentColor=game.key==="beat"&&!s.green?"orange":"#b7ff3c";
}

export function broadcast(pose,now){
  button.disabled=!stage.classList.contains("live");
  if(!playing || !queue || now<waiting) return;
  if(!game){
    next();
    if(!playing) { queue=null; return; }
  }
  const out=detector.update(pose,now);
  const s=advance(out,now);
  animate(s,out);
  text("clock",Math.ceil(s.left)+"s");
  const move=MOVES[game.move];
  let cue=move.say[out.step].replace("{side}",out.side?"RIGHT":"LEFT");
  const short={
    "BEND A LITTLE":"DIP", "UP ON TIPTOES":"TIPTOES", "ARMS OUT WIDE":"ARMS WIDE",
    "HANDS TOGETHER IN FRONT":"HUG BALL", "ARMS UP HIGH":"REACH UP",
    "ARMS UP WIDE":"REACH WIDE","FEET WIDE, SQUAT":"SQUAT"
  };
  cue=short[cue] ?? cue.replace(/^(LEFT|RIGHT) (KNEE|HEEL|ARM) (UP|FORWARD|DOWN)$/,(_,side,part,action)=>side+" "+(action==="DOWN"?"DOWN":part));
  if(game.key==="dodge") cue=s.phase<0.32 || s.phase>0.77?"STAND UP":"DUCK!";
  if(game.key==="beat") cue=(s.green?"🟢 ":"🟠 ")+cue;
  if(out.holding) cue="HOLD IT!";
  if(!s.ready) cue=out.calibrating?"STAND STILL":pose?"STEP BACK":"STEP IN";
  text("cue",cue);
  if(s.done){
    results.push({game,won:s.won});
    text("cue",s.won?"EXTRA! EXTRA!":"OOPS!");
    text("ticker",game.title+" • "+(s.won?game.success:game.failure));
    waiting=now+1800;
    game=null;
  }
}
