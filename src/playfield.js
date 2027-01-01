import {DODGE} from "./round.js";
import {COLORS,FLOOR,paintArt} from "./art.js";
import {createStaging} from "./staging.js";

// Two transparent layers sandwich the 3D player. Coordinates are in stage-height units.
const ink="#1a123c", milk="#fff8db", pink="#ff4b78", gold="#ffca32", mint="#baff48", blue="#49e9ff";
const skies=[
  ["#4133ac","#ef68ae","#7442c5"],["#009fce","#8df9ed","#3274c9"],
  ["#ea5166","#ffd066","#af3e76"],["#241951","#775def","#4430a2"]
];
const palette={launch:3,press:2,inflate:1,dodge:0,smash:2,reel:1,freeze:3,balance:0,
  beat:3,race:1,charge:0,stack:2,carry:1,twist:3,step:2,wave:1,kick:2,flamingo:1,eavesdrop:3,shove:0,singalong:3,punch:2,boss:3};

export function playfield(canvas,props){
  let c;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last=0, pulse=-10, fill=0, pop=0, previousGame, staging;
  function paint(color,line){
    c.fillStyle=color;
    c.fill();
    if(line){ c.lineWidth=line; c.strokeStyle=ink; c.stroke(); }
  }
  function box(x,y,w,h,color,r=8,line=5){
    c.beginPath(); c.roundRect(x,y,w,h,r); paint(color,line);
  }
  function dot(x,y,r,color,line=0){
    c.beginPath(); c.arc(x,y,r,0,2*Math.PI); paint(color,line);
  }
  function poly(color,...points){
    c.beginPath();
    for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    c.closePath(); paint(color,5);
  }
  function local(x,y,angle,draw){
    c.save(); c.translate(x,y); c.rotate(angle); draw(); c.restore();
  }
  function type(str,x,y,size,color=milk){
    c.fillStyle=color; c.font="1000 "+size+"px system-ui";
    c.textAlign="center"; c.textBaseline="middle"; c.fillText(str,x,y);
  }
  function city(key,t){
    const [top,low,tower]=skies[palette[key]];
    const sky=c.createLinearGradient(0,-40,0,300);
    sky.addColorStop(0,top); sky.addColorStop(1,low);
    box(-900,-500,2400,1400,sky,0,0);
    dot(475,96,70,"#fff0af60"); dot(475,96,57,"#fff5bc");
    for(let i=0;i<30;i++){
      const x=(i*157)%790-90, y=(i*71)%220-30;
      const r=4+2*Math.sin(t*3+i);
      box(x-r,y-1,2*r,2,milk,1,0); box(x-1,y-r,2,2*r,milk,1,0);
    }
    for(let i=0;i<28;i++){
      const x=i*46-330, y=160+(i*73)%104;
      box(x,y,48,205,tower,2,0);
      box(x+10,y-18,4,20,tower,0,0);
      for(let j=0;j<9;j++) box(x+8+j%3*12,y+9+Math.floor(j/3)*17,6,9,(i+j)%3?"#ffffff44":gold,1,0);
    }
    box(-900,301,2400,480,ink,0,0);
    for(let i=0;i<9;i++) box(-900,307+i*i*4,2400,2,"#884bf6",0,0);
    for(let i=-18;i<=18;i++){
      c.beginPath();c.moveTo(300+i*50,302);c.lineTo(300+i*200,640);
      c.strokeStyle="#884bf6";c.lineWidth=2;c.stroke();
    }
  }

  // The day's own set. It stands on the floor line and always covers the full width.
  function set(art,width,t){
    const k=Math.max(2.2,width/155), floor=336, top=floor-FLOOR*k;
    const sky=c.createLinearGradient(0,Math.min(0,top),0,floor);
    sky.addColorStop(0,COLORS[art.sky]); sky.addColorStop(1,COLORS[art.horizon]);
    c.fillStyle=sky; c.fillRect(0,0,width,400);
    c.fillStyle=COLORS[art.floor]; c.fillRect(0,floor,width,64);
    c.save(); c.translate(width/2-80*k,top); c.scale(k,k);
    paintArt(c,art,"backdrop",t);
    c.restore();
    // A veil of the horizon colour pushes the set back, so the player and props lead.
    c.globalAlpha=.28; c.fillStyle=COLORS[art.horizon]; c.fillRect(0,0,width,floor); c.globalAlpha=1;
  }
  function prop(item,x,y,size,angle=0,alpha=1){
    if(!item) return;
    local(x,y,angle,()=>{
      c.globalAlpha*=alpha;
      // Every prop squashes and springs up on the beat.
      c.scale(size/100*(1+pop*.05),size/100*(1-pop*.07)); c.translate(-50,-50);
      paintArt(c,item.art,"prop");
    });
  }
  function flake(x,y,r,color=milk){
    for(let i=0;i<3;i++) local(x,y,i*Math.PI/3,()=>line({x:-r,y:0},{x:r,y:0},color,Math.max(1.5,r*.22)));
  }
  function bolt(x,y,k){
    local(x,y,0,()=>{ c.scale(k,k); poly(gold,4,-22,-13,4,-2,4,-5,22,13,-5,2,-5); });
  }
  function snail(x,y){
    line({x:x-20,y:y+12},{x:x+18,y:y+12},ink,15); line({x:x-20,y:y+12},{x:x+18,y:y+12},mint,8);
    line({x:x+17,y:y+10},{x:x+22,y:y-10},ink,4); dot(x+22,y-11,4,milk,2);
    dot(x-4,y,15,pink,4); dot(x-4,y,7,gold,3);
  }

  function line(a,b,color,width=4){
    c.strokeStyle=color; c.lineWidth=width;
    c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke();
  }
  return function draw(game,s,out,joints,after=0){
    const ratio=Math.min(2,devicePixelRatio);
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w || !h) return;
    const scale=h/400, width=w/scale, middle=width/2;
    function layer(surface){
      if(surface.width!==w || surface.height!==h){surface.width=w;surface.height=h;}
      c=surface.getContext("2d");
      c.setTransform(scale,0,0,scale,0,0);
      c.clearRect(0,0,width,400);
      c.lineJoin="round";
    }
    const elapsed=s.elapsed+Math.max(0,after);
    if(previousGame!==game){previousGame=game; last=fill=0; pulse=-10; staging=null;}
    if(s.progress>last+.1 || (s.won && last<1)) pulse=elapsed;
    last=s.progress;
    fill=reduce?s.progress:fill+(s.progress-fill)*.23;
    const p=fill, age=elapsed-pulse, t=reduce?0:elapsed;
    const kick=reduce?0:Math.max(0,1-age*2);
    pop=reduce?0:s.pop ?? 0;
    layer(canvas);
    if(game.backdrop) set(game.backdrop.art,width,t);
    else local(middle-300,38,0,()=>city(game.key,t));
    layer(props);
    if(!joints) return; // Leave the camera unobstructed while the player gets into frame.
    const pt=name=>({x:joints[name].x*width,y:joints[name].y*400});
    const head=pt("Head"), hip=pt("pelvis");
    const hands=[pt("hand_l"),pt("hand_r")].sort((a,b)=>a.x-b.x);
    const feet=[pt("foot_l"),pt("foot_r")];
    const shoulders=[pt("upperarm_l"),pt("upperarm_r")].sort((a,b)=>a.x-b.x);
    const floor=Math.max(...feet.map(f=>f.y))+10;
    const side=Math.min(width*.34,250);
    const count=Math.round(s.progress*game.target);
    const down=out.step>0;
    const star=game.prop, big=Math.min(104,width*.25);
    const gloves=color=>hands.forEach(a=>dot(a.x,a.y,12,color,4));
    switch(game.key){
      case "launch":
        for(const foot of feet){
          const y=foot.y+6;
          poly(gold,foot.x-10,y,foot.x,y+10+kick*42,foot.x+10,y);
          box(foot.x-17,y-12,34,16,pink,6,3);
        }
        // Boosters follow the feet. Each thrust lifts the cargo.
        local(middle+side,282-205*p+(down?10:0),down?Math.sin(t*40)*.03:0,()=>{
          for(const x of [-1,1]){
            poly(gold,x*big*.42-9,big*.42,x*big*.42,big*.55+18+kick*44,x*big*.42+9,big*.42);
            box(x*big*.42-11,-big*.3,22,big*.74,pink,9,4);
            poly(milk,x*big*.42-11,-big*.3,x*big*.42,-big*.52,x*big*.42+11,-big*.3);
          }
          prop(star,0,0,big);
          box(-big*.5,big*.12,big,9,gold,3,3);
        });
        break;
      case "stack":
      case "carry": {
        staging??=createStaging(game,{still:reduce});
        const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
        const now=staging({hip,shoulder:mid(...shoulders),foot:mid(...feet),hand:mid(...hands)},out,count);
        const size=Math.min(78,width*.2), gap=Math.min(side,90+size), shelf=170, table=floor-112;
        const holding={x:hip.x,y:Math.min(mid(...hands).y,hip.y-8)};
        // Where the nth object sits in each place. Sources are on the left, destinations on the right.
        const spot=(place,n,way)=>{
          const x=middle+way*gap, row=(n-(game.target-1)/2)*size*Math.min(.55,1.1/(game.target-1));
          if(place==="hands") return holding;
          if(place==="pile") return {x:x+(n%2?5:-4),y:floor-size*.42-n*size*.66};
          if(place==="box") return {x:x+(n%2?15:-13),y:floor-size*.72-(n>1?size*.3:0)};
          if(place==="floor") return {x:x+row,y:floor-size*.42};
          return {x:x+row,y:(place==="shelf"?shelf:table)-size*.46};
        };
        const furniture=(place,way)=>{
          const x=middle+way*gap, w=size*(.9+Math.min(3,game.target)*.42);
          if(place==="shelf"){
            for(const i of [-1,1]) poly(gold,x+i*w*.3-5,shelf+8,x+i*w*.3+5,shelf+8,x+i*w*.3,shelf+32);
            box(x-w/2,shelf,w,13,"#8a4b2a",4,4);
          }
          if(place==="table"){
            for(const i of [-1,1]) box(x+i*w*.38-6,table+8,12,floor-table-8,"#8a4b2a",2,4);
            box(x-w/2,table,w,15,gold,4,4);
          }
        };
        const crate=way=>{
          const x=middle+way*gap, w=size*1.45, h=size*.62;
          box(x-w/2,floor-h,w,h,"#d99a5b",5);
          box(x-w/2,floor-h*.62,w,h*.24,"#8a4b2a",0,3);
        };
        furniture(now.from,-1); furniture(now.to,1);
        // Things still waiting to be picked up. The one in hand is not among them.
        if(now.from!=="hands") for(let i=0;i<now.left-(now.held?1:0);i++){ const a=spot(now.from,i,-1); prop(star,a.x,a.y,size); }
        const counts={"-1":0,1:0};
        now.sides.forEach((way,i)=>{
          const a=spot(now.to,counts[way]++,way), fresh=i===now.sides.length-1;
          prop(star,a.x,a.y-(fresh?kick*10:0),size*(fresh?1+kick*.12:1),(i%2?1:-1)*.05);
        });
        if(now.to==="box") for(const way of new Set([...(now.carrying?[now.way]:[]),...now.sides])) crate(way);
        if(now.carrying && (now.from==="hands" || now.held)){
          const a=spot(now.from,now.left-1,-1), b=spot(now.to,counts[now.way],now.way), u=now.travel;
          // Over the top of the pile, never through it.
          const lift=Math.sin(u*Math.PI)*size*.5;
          prop(star,a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u-lift,size,u*now.way*.25);
        }
        break;
      }
      case "press": {
        // The plate comes down with the player. Each rep leaves a printed page.
        const x=middle+side, y=down?232:168;
        line({x:x-44,y:112},{x:x-44,y:318},ink,12); line({x:x+44,y:112},{x:x+44,y:318},ink,12);
        line({x,y:112},{x,y},gold,14);
        box(x-60,92,120,26,pink);
        box(x-52,y,104,24,blue);
        box(x-60,300,120,26,pink);
        const page=(x,y,angle)=>local(x,y,angle,()=>{
          box(-46,-54,92,108,milk,4,4); type("NEWS",0,-40,20,ink);
          box(-36,-27,72,52,gold,2,2); prop(star,0,-1,50);
          for(let j=0;j<2;j++) box(-36,32+j*9,72,4,ink,0,0);
        });
        for(let i=0;i<count;i++) page(middle-side+(i%2?9:-6),296-i*46,(i%2?.08:-.07));
        break;
      }
      case "boss":
        for(const [i,a] of hands.entries()){
          const x=middle+(i?side:-side), fixed=count>=game.target*(i+1)/2;
          line(a,{x,y:157},gold,7);
          dot(a.x,a.y,13,pink,4);
          local(x,157,(i?1:-1)*t*3,()=>{
            for(let j=0;j<8;j++) local(0,0,j*Math.PI/4,()=>box(-9,-52,18,30,blue));
            dot(0,0,39,fixed?mint:blue,5);
          });
          type(fixed?"✓":"!",x,157,40,ink);
        }
        break;
      case "dodge": {
        // It waits at the side, then flies over at head height while the player ducks.
        const y=down?head.y-51:head.y, go=(s.phase-.5)/.44;
        const from=middle-side-20, x=go<0?from+Math.sin(t*30)*(s.phase>DODGE.warn?4:0):from+go*(side*2+90);
        if(s.phase>DODGE.warn && go<1){
          if(go>0) for(let i=1;i<4;i++) line({x:x-big*.4-i*16,y:y-24+i*12},{x:x-big*.4-i*16-34,y:y-24+i*12},milk,5);
          prop(star,x,y,big*.85,go>0?go*5:0);
        }
        if(s.phase>DODGE.warn && go<0) type("!",from,y-big*.62,44,pink);
        break;
      }
      case "inflate": {
        const a=hands[0], size=big*(.55+.85*p)+kick*14, x=middle-side, y=Math.max(size*.52,a.y-96);
        line(a,{x,y},ink,6); line(a,{x,y},milk,2);
        prop(star,x,y,size,Math.sin(t*2)*.08);
        dot(a.x,a.y,10,pink,3);
        break;
      }
      case "smash": {
        const x=middle+side, left=Math.ceil(12*(1-s.progress)-.001);
        prop(star,x,262,big*(1+kick*.15),kick*.2);
        for(let i=0;i<left;i++){
          const row=Math.floor(i/3);
          box(x-63+i%3*42+(row%2?6:-3),306-row*29,40,27,row%2?pink:"#d92b45",4,4);
        }
        if(kick) for(let i=0;i<5;i++) local(x+(i-2)*46*(1.4-kick),220-60*Math.sin(kick*3)+i%2*20,age*9+i,()=>box(-12,-8,24,16,pink,3,3));
        gloves(blue);
        break;
      }
      case "reel": {
        const a=hands[1], x=middle+side, y=338-p*190+Math.sin(t*5)*4, tip={x,y:62+kick*14};
        prop(star,x,y,big*.9,Math.sin(t*4)*.12);
        line(tip,{x,y:y-big*.42},milk,3);
        // Waves cover whatever is still underwater.
        for(let row=0;row<2;row++){
          c.beginPath(); c.moveTo(0,400);
          for(let i=0;i<=width+12;i+=12) c.lineTo(i,322+row*26+Math.sin(i*.045+t*(row?2:-2.6)+row)*6);
          c.lineTo(width+12,400); c.closePath(); c.fillStyle=row?"#2f8df0cc":"#49e9ff99"; c.fill();
        }
        line(a,tip,ink,11); line(a,tip,gold,5);
        dot(a.x,a.y,13,pink,4); dot(a.x,a.y,4,milk);
        break;
      }
      case "freeze": {
        const x=middle+side, y=250, r=big*(.35+.33*p);
        prop(star,x,y,big,p<1?Math.sin(t*14)*.1*(1-p):0);
        box(x-r,y-r,2*r,2*r,"#85faffaa",14);
        line({x:x-r*.6,y:y-r*.2},{x:x-r*.1,y:y-r*.7},milk,6);
        for(const a of hands){
          const q=10+p*24;
          box(a.x-q,a.y-q,2*q,2*q,"#85faffbb",9,4); flake(a.x,a.y,q*.7);
        }
        for(let i=0;i<30*p;i++) flake(i*89%width,(i*73+t*70)%400,5);
        break;
      }
      case "balance": {
        const tilt=Math.atan2(shoulders[1].y-shoulders[0].y,shoulders[1].x-shoulders[0].x);
        const size=Math.min(72,big*.75);
        // Keep it on screen when the head is near the top edge.
        local(head.x,Math.max(size+6,head.y-16),tilt*1.6+(out.holding?0:Math.sin(t*7)*.1),()=>{
          box(-28,-6,56,8,gold,4,3);
          prop(star,0,-4-size*.47,size);
        });
        break;
      }
      case "beat": {
        for(const foot of feet) box(foot.x-28,floor,56,15,s.green?mint:gold);
        const x=middle+side, hop=s.green?(1-pop)*16:0;
        box(x-46,236,92,98,ink,10); dot(x,296,27,s.green?pink:"#4b4673",4); dot(x,296,10+hop*.4,milk); dot(x,253,8,gold,3);
        prop(star,x,236-big*.42-hop,big*.9,s.green?Math.sin(t*6)*.16:0);
        box(middle-side-46,150,92,80,s.green?mint:pink,15);
        type(s.green?"GO!":"WAIT",middle-side,192,27,ink);
        break;
      }
      case "race": {
        box(0,346,width,54,ink,0,0);
        for(let i=-1;i<width/60+1;i++) box(i*60-(t*50)%60,371,32,5,milk,2,0);
        for(let i=0;i<8;i++) box(width-26+(i%2)*9,346+Math.floor(i/2)*13.5,9,13.5,milk,0,0);
        const run=width-90;
        snail(40+run*Math.min(1,s.elapsed/game.seconds),372);
        prop(star,40+run*p,338-Math.abs(Math.sin(t*9))*5,big*.72,kick*-.15);
        break;
      }
      case "charge": {
        const cell=middle-side, x=middle+side;
        line(shoulders[0],{x:cell,y:170},gold,6); line(shoulders[1],{x,y:200},gold,6);
        for(const a of shoulders) dot(a.x,a.y,11,blue,3);
        box(cell-12,150,24,12,milk,2); box(cell-28,161,56,150,ink);
        if(p>.02) box(cell-20,303-134*p,40,134*p,p<.3?pink:mint,4,0);
        bolt(cell,236,1.1);
        for(let i=0;i<10;i++) if(p>.05) local(x,222,i*Math.PI/5+t*.4,()=>box(big*.56,-4,10+p*26,8,gold,3,3));
        prop(star,x,222,big*(.9+.2*p),0,.4+.6*p);
        break;
      }
      case "twist": {
        // Wring the story: every twist squeezes another drop out of the soggy prop.
        const x=middle+side, y=244, twist=p*Math.PI*4;
        prop(star,x,y,big*.9,twist);
        if(kick>0) for(let i=0;i<5;i++){
          const a=i*1.26+twist, r=big*.5+(1-kick)*64;
          local(x+Math.cos(a)*r,y+Math.sin(a)*r+(1-kick)*34,a,()=>box(-5,-3,10,7,blue,2,2));
        }
        // The puddle of squeezed-out news grows with every rep.
        c.beginPath(); c.ellipse(x,floor,18+count*14,5+count*2,0,0,2*Math.PI); paint("#49e9ffaa",0);
        break;
      }
      case "step": {
        // The story waits on a high shelf; each step up brings the player closer.
        const x=middle+side, shelf=128, rise=floor-shelf-54;
        for(let i=0;i<game.target;i++){
          const y=floor-(i+1)*rise/game.target;
          box(x-116+i*22,y,98,14,i<count?mint:"#6b5a8a55",3,3);
        }
        prop(star,x,shelf-big*.34,big*.85,p>=1?Math.sin(t*6)*.12:Math.sin(t*2)*.05);
        box(x-86,shelf,172,12,"#8a4b2a",4,4);
        if(p>=1) type("REACHED!",x,shelf-58,24,mint);
        break;
      }
      case "wave": {
        // The story rides the wave, and the player's shuffle carries it along the crest.
        const x=hip.x, surface=at=>330+Math.sin(at*.03+t*2)*20;
        c.beginPath(); c.moveTo(0,400);
        for(let i=0;i<=width+12;i+=12) c.lineTo(i,surface(i));
        c.lineTo(width+12,400); c.closePath(); c.fillStyle="#2f8df0cc"; c.fill();
        prop(star,x,surface(x)-big*.34,big*.85,Math.cos(x*.03+t*2)*.3);
        for(let i=0;i<4;i++) dot(x-54+i*36,surface(x-54+i*36)+4,4,milk);
        break;
      }
      case "kick": {
        // Boot the story away, one side then the other.
        const dir=count%2?-1:1;
        if(kick>0){
          const gone=1-kick, from=-dir;
          prop(star,middle+from*(side*.6+gone*side),floor-big*.4-gone*170,big*.85,from*gone*8);
        }
        if(p<1) prop(star,middle+dir*side*.7,floor-big*.34,big*.85,0,1-kick);
        else type("BOOTED!",middle,90,34,mint);
        break;
      }
      case "flamingo": {
        // Holding one foot up floats the story higher on the flood.
        const x=middle+side, level=floor+24-p*120, surface=at=>level+Math.sin(at*.04+t*2)*7;
        c.beginPath(); c.moveTo(0,400);
        for(let i=0;i<=width+12;i+=12) c.lineTo(i,surface(i));
        c.lineTo(width+12,400); c.closePath(); c.fillStyle="#2f8df099"; c.fill();
        prop(star,x,surface(x)-big*.34,big*.85,Math.sin(t*2)*.15);
        break;
      }
      case "eavesdrop": {
        // A giant phone by the ear, and the gossip filling a speech bubble.
        const phone=middle-side, x=middle+side, y=170, r=34+p*46;
        local(phone,head.y+20,out.holding?-.5:Math.sin(t*18)*.12,()=>{
          box(-16,-50,32,100,pink,16);
          box(-30,-60,52,30,pink,14); box(-30,30,52,30,pink,14);
        });
        for(let i=1;i<=3;i++) if(p>(i-1)/3){
          c.beginPath(); c.arc(phone+24,head.y+20,14+i*16,-.6,.6); c.strokeStyle=mint; c.lineWidth=5; c.stroke();
        }
        poly(milk,x-r*.6,y+r*.6,x-r*1.1,y+r*1.25,x-r*.1,y+r*.9);
        dot(x,y,r,milk,5);
        prop(star,x,y,r*1.3);
        break;
      }
      case "singalong": {
        // The story hops down the song: head, shoulders, knees, toes.
        const x=middle+side*.75, knees=(hip.y+floor)/2;
        const stops=[head.y,(shoulders[0].y+shoulders[1].y)/2,knees,floor-big*.3];
        const at=Math.min(3,out.step);
        stops.forEach((y,i)=>dot(x+big*.65,y,9,i<at?mint:i===at?gold:"#fff8db55",3));
        prop(star,x,stops[at]-Math.abs(Math.sin(t*5))*8,big*.7,Math.sin(t*5)*.12);
        break;
      }
      case "punch": {
        // A punch bag of a story, swinging further with every hit.
        const dir=count%2?1:-1, y=(shoulders[0].y+shoulders[1].y)/2+24;
        const angle=dir*kick*.9+Math.sin(t*3)*.05, x=middle+side*.75;
        local(x,-10,-angle,()=>{
          line({x:0,y:0},{x:0,y:y-big*.5},ink,6);
          prop(star,0,y+10,big*1.05);
        });
        if(kick>.4) type("POW!",x-big,y-big*.7,30,gold);
        break;
      }
      case "shove": {
        // A giant story in the way, pushed off stage one shove at a time.
        const start=middle+side*.6, size=big*1.5;
        const x=p<1?start+p*(width-size*.4-start):width+size;
        prop(star,x,floor-size*.4,size,kick*.15);
        if(kick>0) for(let i=0;i<3;i++) box(x-size*.75-kick*30,floor-size*.7+i*size*.25,34,6,milk,3,0);
        if(p>=1) type("GONE!",middle+side,200,34,mint);
        break;
      }
    }
    if(!reduce && age<.55){
      for(let i=0;i<26;i++){
        const angle=i*2.4, radius=93+age*(210+i*12);
        local(hip.x+Math.cos(angle)*radius,hip.y+Math.sin(angle)*radius+age*age*220,angle+age*6,
          ()=>box(-6,-10,12,20,[mint,pink,gold,blue][i%4],2,2));
      }
    }
  };
}
