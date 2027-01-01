import {settings,saveSettings} from "./settings.js";
import {NEWS_FEEDS} from "./news-feeds.js";
import {bulletin,exerciseName,lineup} from "./broadcast-script.js";
import {framingHint} from "./framing.js";
import {createGuide,directions,tips} from "./guidance.js";
import {guideCue,endGuide,unlock,prepare,preload,forget,resumeAudio,speaking,silence,reelAudio,voiceFor,soundStage,audioContext,isMuted} from "./narrator.js";
import {FLOOR,COLORS,paintArt} from "./art.js";
import {playfield} from "./playfield.js";
import {MOVES} from "./moves.js";
import {BREATHER,LENGTHS,dayLabel,editionsFor,highlights,replayLabel,runningOrder,shortName} from "./programme.js";
import {createCloseup} from "./closeup.js";
import {createMoveDetector} from "./detectors.js";
import {createRound} from "./round.js";
import {createSpectacle,plan,ENDING} from "./spectacle.js";
import {playCountdown,playEnding,playGroove,playHit,playTitle,preloadEffects} from "./effects.js";
import {propPan} from "./sound-design.js";
import {headlineOf} from "./headline.js";
import {createGroove} from "./groove.js";
import {SPARE,createClock,createMusic,readTrack} from "./track.js";
import {caption,createFilm,makeReel,post} from "./reel.js";
import {videoType} from "./reel-recorder.js";

const el=id=>document.getElementById(id);
const stage=el("stage"), button=el("daily"), strip=el("bulletin"), panel=el("broadcast");
function text(id,value){
  const node=el(id);
  if(node.textContent===value) return;
  node.textContent=value;
  if(id==="cue") node.classList.toggle("long",value.length>11);
}
const draw=playfield(el("field"),el("props"));
const spectacle=createSpectacle(el("spectacle"),el("avatar"));
const clock=createClock(), music=createMusic(clock), groove=createGroove(clock);
const calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
let song=null; // the show's track, once it is ready
let frame, big=null, payoffLine=null, film=null, camera=null;
export function renderShow(anchors,now){
  if(!frame) return;
  const {game,s,out,end}=frame;
  if(game.key==="wave") game.soundPosition=anchors?.pelvis?.x??.5;
  // Film what the player chose to share, and only that. The avatar has just been drawn.
  if(film && settings().reel==="camera") film.grab(camera && {source:camera,mirror:!stage.classList.contains("rear"),photo:true},now);
  else if(film && stage.classList.contains("avatar-on")) film.grab({source:el("avatar")},now);
  const pop=clock.pulse(now);
  if(!calm) el("cue").style.scale=String(1+pop*.05);
  draw(game,{...s,pop},out,anchors,s.done ? (now-end)/1000 : 0);
  // The big moments go over everything. `big` is the newest: a title, a rep or the ending.
  if(!big || big.game!==game) return;
  const t=Math.max(0,(now-big.at)/1000);
  for(const id of ["avatar","props","field"]) el(id).style.transform=spectacle.shake(t-(big.delay ?? 0),big.force);
  const going=big.kind==="title"?spectacle.title(game,t)
    :big.kind==="hit"?spectacle.hit(game,big.number,game.target,t,big.groove)
    :(spectacle.ending(game,big.won,big.line,big.tip,t),true);
  if(!going){ big=null; spectacle.clear(); }
}

el("exit-show").onclick=()=>button.click();
document.addEventListener("keydown",event=>{
  if(playing && event.key==="Escape") button.click();
});
const results=[];
let editions=[], turn=0, breather=null, replay=null;
let show,queue,game,detector,advance,waiting,request,playing=false;

function controls(active){
  playing=active;
  if(active) unlock();
  else { silence(); music.stop(); }
  frame=big=payoffLine=null;
  spectacle.clear();
  for(const id of ["avatar","props","field"]) el(id).style.transform="";
  breather=null;
  el("breather").hidden=true;
  el("audio-setup").hidden=!active;
  if(active) stage.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement===stage) document.exitFullscreen().catch(()=>{});
  stage.classList.toggle("on-air",active);
  panel.hidden=!active;
  el("open-settings").disabled=active;
  for(const id of ["move-select","next-btn"]) el(id).disabled=active;
  button.textContent=active?"EXIT SHOW":replay?"PLAY REPLAY":"PLAY DAILY SHOW";
}

/** Play a show from a previous day next, at once if the camera is on. */
export function chooseReplay(choice){
  replay=choice;
  button.textContent=replay?"PLAY REPLAY":"PLAY DAILY SHOW";
  el("teaser-show").hidden=Boolean(replay);
  el("teaser-replay").hidden=!replay;
  if(!replay) return;
  text("replay-label",replayLabel(replay));
  if(!button.disabled) button.click();
}
el("cancel-replay").onclick=()=>chooseReplay(null);

button.onclick=async()=>{
  if(playing){
    request?.abort();
    closeup.hide();
    showEffort({});
    game=queue=null;
    // Leaving early still prints a front page for the rounds already played.
    if(results.length) paper(true);
    else {
      controls(false);
      chooseReplay(null);
      strip.hidden=true;
    }
    el("move-select").dispatchEvent(new Event("change"));
    return;
  }
  controls(true);
  stopReel();
  film=null;
  queue=null;
  game=null;
  results.length=0;
  groove.reset();
  waiting=Infinity;
  el("audio-start").hidden=true;
  el("audio-retry").hidden=true;
  el("audio-progress").removeAttribute("value");
  text("audio-title","Preparing today's show");
  text("audio-status","Getting the headlines…");
  text("audio-note","The show downloads to your device before the first round.");
  el("edition").hidden=true;
  strip.hidden=false;
  text("ticker","Checking the newsroom…");
  text("cue","STAND BY");
  panel.dataset.state="";
  text("clock","");
  el("scene").hidden=true;
  text("detail","Tuning in…");
  const current=request=new AbortController();
  const {feed,reps,length}=settings(), {signal}=current;
  const used=new Set(), {games}=LENGTHS[length];
  editions=editionsFor({length,feed,replay}).map(ask=>({...ask,reps}));
  turn=0;
  text("audio-title","Preparing "+NEWS_FEEDS[editions[0].feed]);
  // The newsroom can work on every edition at once. Nothing else waits for the later ones.
  for(const edition of editions){
    edition.asked=ask(edition,signal);
    edition.asked.catch(()=>{});
  }
  try {
    await open(editions[0],used);
    if(current!==request || signal.aborted) return;
    film=settings().reel!=="off" && videoType()?createFilm():null;
    ({show,queue}=editions[0]);
    current.effects=preloadEffects(audioContext(),queue.map(item=>item.game));
    text("ticker",(replay?"REPLAY · "+replayLabel(replay):
      (show.live?NEWS_FEEDS[show.feed]:"LOCAL EDITION · "+NEWS_FEEDS[show.feed]+" unavailable")+" • "+show.day));
    current.used=used;
    // A new track takes about as long to write as the speech. Start without it if it is slower still.
    song=null;
    const late=new Promise(resolve=>setTimeout(resolve,90000,null));
    current.song=Promise.race([loadSong(editions[0],signal),late]).then(track=>{ if(current===request) song=track; });
    await prepareAudio(current);
  } catch {
    if(signal.aborted) return;
    controls(false);
    text("ticker","Newsroom offline. Retry the show or play a practice move.");
  }
};

async function ask({feed,reps,day},signal){
  const response=await fetch("/api/daily?"+new URLSearchParams({feed,reps,...(day && {day})}),{signal});
  if(!response.ok) throw Error("No show");
  return response.json();
}

/** Turn a show from the server into an edition ready to play: its order and its speech. */
async function open(edition,used){
  const show=await edition.asked;
  show.feed??=edition.feed;
  const items=lineup(show).map((game,i)=>{
    const line=show.narration?.[i];
    return {game,script:line?.challenge?line:bulletin(game,show.live && game.key!=="boss"?game.topic:"")};
  });
  const queue=runningOrder(items,{games:LENGTHS[settings().length].games,used,live:show.live,
    closing:editions.length>1 && edition===editions.at(-1)});
  if(!queue.length) throw Error("Nothing new to play");
  // Include framing, every movement step, and both endings for every round.
  const supplied=new Map((show.cues ?? []).map(clip=>[clip.text,clip]));
  const lines=queue.flatMap(({game,script})=>[script,
    ...[...directions(game),script.win,script.miss].map(text=>supplied.get(text) ?? {text})]);
  // Naming the day keeps the speech available if midnight passes during the show.
  const speech=prepare(lines,{feed:edition.feed,reps:edition.reps,day:show.day});
  Object.assign(edition,{show,queue,speech});
}

/** The day's own track, or the spare one. Games keep time without either. */
async function loadSong({feed,day},signal){
  if(!settings().music || !audioContext()) return null;
  const get=async(url,about)=>{
    const response=await fetch(url,{signal});
    if(!response.ok) throw Error("No track");
    const {headers}=response;
    return readTrack(audioContext(),await response.arrayBuffer(),about ?? {bpm:Number(headers.get("x-track-bpm")),title:decodeURIComponent(headers.get("x-track-title"))});
  };
  try { return await get("/api/track?"+new URLSearchParams({feed,...(day && {day})})); }
  catch {
    try { return await get(SPARE.url,SPARE); } catch { return null; }
  }
}

/** Get the later editions ready, one after another, while the first is played. */
async function loadAhead(current){
  for(const edition of editions.slice(1)){
    try {
      await open(edition,current.used);
      if(current!==request || current.signal.aborted) return;
      await Promise.all([preload(()=>{},edition.speech),preloadEffects(audioContext(),edition.queue.map(item=>item.game))]);
      edition.ready=true;
    } catch { edition.failed=true; }
    if(current!==request || current.signal.aborted) return;
  }
}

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
  },editions[0].speech);
  if(current!==request || current.signal.aborted || result.aborted) return;
  text("audio-status","Mixing the workout track…");
  await Promise.all([current.song,current.effects]);
  if(current!==request || current.signal.aborted) return;
  text("audio-status",song?"Today’s track: "+song.title:"");
  text("audio-title",result.missing?"Some speech is unavailable":"Ready to play!");
  const fallback=Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const unavailable=show.live?"":"Live "+NEWS_FEEDS[show.feed]+" is unavailable. This is a local edition. ";
  const ready=editions.length>1?"The first edition is ready. The rest load while you play.":"All speech is downloaded and decoded. Tap start when you're ready.";
  text("audio-note",unavailable+(result.missing
    ?fallback?"Retry the missing clips, or start with your device’s voice for those lines."
      :"Retry the missing clips, or start with on-screen instructions for those lines."
    :ready));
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
    loadAhead(current);
  } finally {
    el("audio-start").disabled=false;
  }
};

const forecasts=[
  "Warm, with sunny spells and a light drizzle of confetti.",
  "High pressure at the news desk. Brighter later.",
];
/** A pause between editions, dressed up as the weather. */
function rest(now){
  frame=big=null;
  spectacle.clear();
  for(const id of ["avatar","props","field"]) el(id).style.transform="";
  forget(results.filter(r=>r.show===show).map(r=>r.game.script.text));
  breather={until:now+BREATHER*1000,skip:false};
  el("breather").hidden=false;
  text("forecast",forecasts[turn%forecasts.length]);
  rested(now);
}
function rested(now){
  // An edition that could not be made is passed over.
  while(editions[turn+1]?.failed) editions.splice(turn+1,1);
  const coming=editions[turn+1];
  if(!coming) return paper();
  const left=Math.ceil((breather.until-now)/1000);
  el("skip-break").disabled=!coming.queue;
  text("coming","Next: "+NEWS_FEEDS[coming.feed]);
  text("break-clock",left>0?String(left):coming.ready?"0":"…");
  text("break-status",coming.ready?"Ready when you are.":left>0?"Getting the next edition ready…"
    :coming.queue?"Still loading the voices. Skip the break to start without some of them."
    :"The newsroom is still writing. Hang on, or finish here.");
  if(!(coming.queue && (breather.skip || (left<=0 && coming.ready)))) return;
  breather=null;
  el("breather").hidden=true;
  turn++;
  ({show,queue}=coming);
  waiting=now;
}
el("skip-break").onclick=()=>{ if(breather) breather.skip=true; };
el("finish-show").onclick=()=>button.click();

function next(now){
  if(!queue.length) return editions[turn+1]?rest(now):paper();
  const item=queue.shift();
  ({game}=item);
  const {number,of,closing}=item;
  const real=game.key!=="boss" && (show.live || game.from);
  // Show the stage and props while the introduction plays, with the clock frozen.
  frame={game,s:{elapsed:0,progress:0,phase:0},out:{step:0}};
  // The title lands .3 s in, so start it that long before a beat.
  const titleCue=music.cue(now,1,.3), start=titleCue.at-300;
  big={kind:"title",game,at:start,force:14,delay:.3};
  playTitle(undefined,titleCue,game);
  music.accent(titleCue,.65,.22);
  text("cue","GET READY");
  text("detail",exerciseName(game));
  el("meter").value=0;
  el("timebar").style.transform="scaleX(1)";
  game.introUntil=now+1200;
  game.script=item.script;
  game.news=real?headlineOf({...game,summary:game.summary || game.script.text}):null;
  if(game.news && show.replay) game.news.label="NEWS FROM "+dayLabel(show.day).toUpperCase();
  if(game.key!=="boss") film?.start(game);
  guideCue(game.script.text);
  detector=createMoveDetector({...MOVES[game.move],target:Infinity});
  advance=createRound(game,clock);
  game.tried=new Map();
  groove.round();
  game.guide=createGuide(game);
  el("scene").hidden=false;
  const unit=game.move==="march-on-the-spot"?"steps":MOVES[game.move].hold?"sec":game.key==="dodge"?"dodges":game.key==="charge"?"bars":"reps";
  text("clock",game.seconds+"s");
  el("meter").setAttribute("aria-label",game.target+" "+unit);
  text("number",game.key==="boss"?game.topic:closing?"LAST STORY":
    (editions.length>1?shortName(show.feed).toUpperCase():"ROUND")+" "+number+" / "+of);
  text("game-name",game.title);
  text("goal",game.script.challenge);
  text("story",real?game.topic:"");
  panel.dataset.state="";
  el("score").dataset.unit=unit;
  text("score",game.target+" "+unit);
  text("ticker",[show.replay?"REPLAY":show.live?"DAILY":"LOCAL",game.key==="boss"?game.topic:
    game.title+(real?" • "+game.topic:""),game.goal+" • "+game.target+" "+unit].join(" — "));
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

/** The results page. `early` means the player stopped before the end. */
function paper(early=false){
  const footage=film;
  film=null;
  controls(false);
  strip.hidden=true;
  request?.abort();
  const stories=results.filter(x=>x.game.key!=="boss"), bosses=results.filter(x=>x.game.key==="boss");
  const rounds=stories.length, wins=stories.filter(x=>x.won);
  const boss=bosses.length>0 && bosses.every(x=>x.won), several=new Set(results.map(x=>x.show)).size>1;
  const first=results[0].show;
  const best=wins[0]?.game ?? results[0].game;
  text("dateline",[first.day,first.replay?"Replay":"",several?"Long show":first.live?NEWS_FEEDS[first.feed]:"Local edition",
    early?"Early edition":""].filter(Boolean).join(" • ")+" • "+wins.length+"/"+rounds+" wins");
  text("headline",boss?"Local hero breaks the news machine":wins.length?
    best.title+" steals the show":"Underdog demands a recount");
  frontPage(best);
  text("byline","“"+(wins[0]?best.script.win:best.script.miss).replace(/^(Relax|Stand up)\. /,"")+"” say witnesses. "+
    (!bosses.length?"The boss never got a turn.":boss?"Every boss gear stopped.":"The boss prints another edition.")+
    (groove.total?" "+groove.total+(groove.total===1?" move":" moves")+" landed on the beat!":""));
  el("scores").replaceChildren(...stories.flatMap(({game,won,why,show},i)=>{
    const item=document.createElement("li"), heading=document.createElement("li");
    item.textContent=(won?"★ ":"○ ")+game.title+" — "+(won?game.script.win:game.script.miss)+(why?" "+why:"")+(game.onBeat?` ♪ ${game.onBeat} on the beat`:"");
    if(!several || show===stories[i-1]?.show) return [item];
    heading.className="edition-name";
    heading.textContent=shortName(show.feed);
    return [heading,item];
  }));
  el("transcript").replaceChildren(...results.map(({game,show},i)=>{
    const item=document.createElement("li");
    item.textContent=game.script.text+" "+(results[i].won?game.script.win:game.script.miss);
    if(game.key!=="boss" && (show.live || game.from)){
      // A news sentence is found on the page for its own day.
      const [year,month,date]=(game.from ?? show.day).split("-");
      const page=new Date(game.from ?? show.day).toLocaleDateString("en-GB",{month:"long",timeZone:"UTC"});
      const article=/[.!?]$/.test(game.topic)?`Portal:Current_events/${year}_${page}_${Number(date)}`:encodeURIComponent(game.topic.replaceAll(" ","_"));
      const link=document.createElement("a");
      link.href="https://en.wikipedia.org/wiki/"+article;
      link.textContent="Wikipedia";
      item.append(" ",link);
    }
    return item;
  }));
  el("edition").hidden=false;
  el("edition").scrollIntoView({block:"start"});
  if(footage) footage.scenes.splice(0,Infinity,...highlights(footage.scenes));
  filmReel(footage,{headline:el("headline").textContent,wins:wins.length,rounds,
    stories:stories.map(r=>r.game.news?.text).filter(Boolean),live:stories.some(r=>r.game.news),past:Boolean(first.replay),boss,prop:best.prop,day:first.day,music:Boolean(song),groove:groove.total});
  chooseReplay(null);
}

// The reel plays on the results page as it is recorded, then can be watched and posted.
let reelJob, reelUrl;
function stopReel(){
  reelJob?.abort();
  reelJob=null;
  el("reel").hidden=true;
  el("reel-video").pause();
  el("reel-video").removeAttribute("src");
  if(reelUrl) URL.revokeObjectURL(reelUrl);
  reelUrl=null;
}
async function filmReel(footage,facts){
  stopReel();
  if(!footage?.scenes.length) return;
  const job=reelJob=new AbortController(), {signal}=job;
  el("reel").hidden=false;
  el("reel-film").hidden=false;
  for(const id of ["reel-video","reel-actions"]) el(id).hidden=true;
  el("reel-progress").hidden=false;
  text("reel-status","Cutting your reel…");
  const audio=await reelAudio();
  try {
    if(signal.aborted) return;
    const date=new Date(facts.day+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
    const video=await makeReel(el("reel-film"),{scenes:footage.scenes,cover:{...facts,date},credits:facts,audio,track:song,signal,
      onProgress:(part,left)=>{ el("reel-progress").value=part; text("reel-status",`Cutting your reel… ${left} s`); }});
    if(signal.aborted) return;
    const name=`bodyfever-${facts.day}.${video.type.includes("mp4")?"mp4":"webm"}`, file=new File([video],name,{type:video.type});
    reelUrl=URL.createObjectURL(video);
    el("reel-video").src=reelUrl;
    Object.assign(el("reel-save"),{href:reelUrl,download:name});
    for(const button of el("reel-actions").querySelectorAll("button")) button.onclick=async()=>{
      const note=await post(button.dataset.site,file,caption(facts,button.dataset.site),{save:()=>el("reel-save").click()});
      if(note) text("reel-status",note);
    };
    el("reel-film").hidden=el("reel-progress").hidden=true;
    for(const id of ["reel-video","reel-actions"]) el(id).hidden=false;
    text("reel-status","Ready! Only you can see it until you post it.");
  } catch {
    if(signal.aborted) return;
    for(const id of ["reel-film","reel-progress"]) el(id).hidden=true;
    text("reel-status","Your browser couldn’t make the reel this time.");
  } finally { audio?.close(); }
}
el("settings-music").checked=settings().music;
el("settings-music").onchange=()=>saveSettings({music:el("settings-music").checked});
el("reel-select").value=settings().reel;
el("reel-select").onchange=()=>saveSettings({reel:el("reel-select").value});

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

export function broadcast(pose,now,landmarks,picture){
  button.disabled=!stage.classList.contains("live");
  // The host waits for the picture to land before telling the joke.
  if(playing && payoffLine && now>=payoffLine.at){ guideCue(payoffLine.text); payoffLine=null; }
  camera=picture?.source ?? null;
  // The music steps back whenever the host talks.
  if(playing && queue && song && waiting<Infinity && !music.playing && soundStage()) music.start(soundStage(),song);
  if(playing) music.volume(isMuted()?0:speaking()?.32:breather?.6:1);
  if(!playing || !queue || now<waiting) return;
  if(breather) return rested(now);
  if(!game){
    if(speaking()) return;
    next(now);
    if(!playing) queue=null;
    if(!playing || breather) return;
  }
  if(game.introUntil){
    if(now<game.introUntil || speaking()) return;
    game.startAt??=clock.next(now,2);
    if(now<game.startAt) return;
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
  closeup.update({id:game.move,move:MOVES[game.move],picture:picture?.source,landmarks,out,now,
    aspect:picture?.aspect,stuck:Boolean(help.tip),mirror:!stage.classList.contains("rear")});
  if(out.visible && out.tip) game.tried.set(out.tip,(game.tried.get(out.tip) ?? 0)+1);
  if(unseen) game.unseen=(game.unseen ?? 0)+1;
  game.frames=(game.frames ?? 0)+1;
  if(help.cue) text("cue",help.cue.toUpperCase());
  // Every full rep, second or bar is a hit. A bar that drains and refills is not a new one.
  const reached=Math.floor(s.progress*game.target+.00001);
  // Reps in time with the music earn a bonus. Holds have no moment to judge, and a dodge is timed already.
  const scored=reached>(game.reached ?? 0), timed=scored && out.counted && game.key!=="dodge" && !MOVES[game.move].hold && music.playing && !isMuted();
  const inTime=timed?groove.judge(now):0;
  if(inTime) game.onBeat=(game.onBeat ?? 0)+1;
  if(scored && !s.done){
    game.reached=reached;
    // Nudged to the nearest sixteenth note: too little to feel late, enough to sound played.
    const hitCue=music.cue(now,.25), at=hitCue.at;
    big={kind:"hit",game,at,number:reached,groove:inTime,force:10+reached*3+(inTime?8:0)};
    const pan=propPan(game,s.progress,reached,game.soundPosition);
    playHit(reached,undefined,{...hitCue,pan},game);
    if(inTime) playGroove(inTime,undefined,hitCue);
    music.accent(hitCue,inTime ? .65 : .8,.15);
    if(game.key!=="boss") film?.hit(reached,now,inTime,pan);
  }
  // The last three beats receive short rising ticks. Pause with the player and avoid
  // adding a tick over a confirmed hit or terminal outcome.
  const remaining=Math.ceil(s.left*clock.bpm/60);
  if(s.ready && !s.done && remaining>=1 && remaining<=3 && remaining!==(game.countdown??0)){
    game.countdown=remaining;
    const tick=music.cue(now,1);
    if(!scored && tick.at<=now+s.left*1000){
      playCountdown(remaining,undefined,tick);
      if(game.key!=="boss") film?.countdown(remaining,tick.at);
    }
  }
  if(s.done){
    endGuide();
    const payoff=s.won?game.script.win:game.script.miss;
    const why=s.won?"":reason(game);
    showEffort({});
    closeup.hide();
    game.won=s.won;
    if(game.key!=="boss") film?.finish({won:s.won,line:payoff,speech:voiceFor(payoff)},now);
    results.push({game,show,won:s.won,why});
    panel.dataset.state=s.won?"win":"miss";
    text("cue",s.won?"NAILED IT!":"OOPS!");
    text("detail",[payoff,why].filter(Boolean).join(" "));
    const [,win,miss]=plan(game);
    const endCue=music.cue(now,.5), at=endCue.at;
    big={kind:"ending",game,at,won:s.won,line:payoff.replace(/^(Relax|Stand up)\. /,""),tip:why,force:22,delay:.35};
    playEnding(s.won?win:miss,s.won,undefined,endCue,game);
    music.accent(endCue,.5,.45);
    payoffLine={text:payoff,at:at+1150};
    text("ticker",game.title+" • "+payoff);
    waiting=at+ENDING*1000;
    game=null;
  }
  return out;
}
