// The over-the-top layer: title slams, rep hits and full-screen endings, drawn over the
// whole stage. Units are hundredths of the screen height. Big shapes, few flashes: the
// background changes once per moment, never in a strobe.
import {paintArt} from "./art.js";

const ink="#1a123c", milk="#fff8db", pink="#ff3d8b", gold="#ffca32", lime="#baff48", blue="#35dcff", orange="#ff7a2f", plum="#4b1f8f";

/** What each game shouts on a rep, and how it ends when won and missed. */
export const SHOWS={
  launch:["WHOOSH!","orbit","fizzle"], press:["STAMP!","page","deflate"], dodge:["PHEW!","stampede","splat"],
  inflate:["PUMP!","grow","deflate"], smash:["SMASH!","page","bury"], reel:["YOINK!","tower","splat"],
  freeze:["BRRR!","disco","melt"], balance:["STEADY!","disco","bury"], beat:["BOOM!","disco","deflate"],
  race:["ZOOM!","stampede","snail"], charge:["ZAP!","disco","fizzle"], stack:["THUD!","tower","bury"],
  carry:["HUP!","tower","bury"], twist:["SQUEEZE!","grow","melt"], step:["UP!","orbit","fizzle"],
  wave:["SPLASH!","stampede","melt"], kick:["BOOT!","orbit","splat"], flamingo:["WOBBLE!","disco","melt"],
  eavesdrop:["OOH!","page","deflate"], shove:["SHOVE!","stampede","splat"],
  singalong:["TOE-TALLY!","disco","snail"], punch:["POW!","orbit","fizzle"], boss:["CLANG!","grow","page"]
};
export const plan=({key,big})=>{
  const [shout,win,miss]=SHOWS[key] ?? ["BAM!","disco","splat"];
  return [big?.shout ?? shout,big?.win?.scene ?? win,big?.miss?.scene ?? miss];
};

export const ENDING=3.2; // seconds
export const SLAM=1.5;
const HIT=.75;

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const part=(t,from,to)=>clamp((t-from)/(to-from));
const mix=(a,b,t)=>a+(b-a)*t;
// Overshoots, then settles.
const back=x=>1+2.7*(x-1)**3+1.7*(x-1)**2;
const bounce=(t,at,size=.25)=>t<at?0:size*Math.exp(-(t-at)*6)*Math.cos((t-at)*22);
const noise=i=>{const x=Math.sin(i*127.1+11.7)*43758.5;return x-Math.floor(x);};

/** Break words into the lines that can be drawn biggest. `measure` gives a width at size 1. */
export function fit(words,width,height,measure){
  const list=words.split(/\s+/).filter(Boolean);
  let best={size:0,lines:[words]};
  for(let rows=1;rows<=Math.min(4,list.length);rows++){
    // Fill lines greedily to the narrowest width that still makes this many rows.
    const widths=list.map(measure), gap=measure(" ");
    let low=Math.max(...widths), high=widths.reduce((a,b)=>a+b+gap,0), lines;
    const wrap=limit=>{
      const out=[[]]; let used=0;
      list.forEach((word,i)=>{
        if(out.at(-1).length && used+gap+widths[i]>limit){out.push([]);used=0;}
        used+=(out.at(-1).length?gap:0)+widths[i];
        out.at(-1).push(word);
      });
      return out.map(x=>x.join(" "));
    };
    for(let i=0;i<18;i++){
      const middle=(low+high)/2;
      if(wrap(middle).length<=rows) high=middle; else low=middle;
    }
    lines=wrap(high+1e-6);
    const size=Math.min(width/Math.max(...lines.map(measure)),height/(lines.length*.98));
    if(size>best.size) best={size,lines};
  }
  return best;
}

/**
 * `avatar` is a canvas showing the player. In the highlight reel the canvas keeps its own
 * size (`fixed`), and the player can be a camera `photo`, which is square and needs less room.
 */
export function createSpectacle(canvas,avatar,{fixed=false,shown=()=>avatar.closest(".avatar-on"),photo=()=>false}={}){
  const c=canvas.getContext("2d");
  const still=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sprites=new Map();
  let W=100, sprite;

  function begin(){
    const ratio=Math.min(2,devicePixelRatio);
    const w=fixed?canvas.width:Math.round(canvas.clientWidth*ratio), h=fixed?canvas.height:Math.round(canvas.clientHeight*ratio);
    if(!w || !h) return false;
    if(canvas.width!==w || canvas.height!==h) Object.assign(canvas,{width:w,height:h});
    c.setTransform(h/100,0,0,h/100,0,0);
    W=w/h*100;
    c.clearRect(0,0,W,100);
    c.lineJoin=c.lineCap="round";
    c.globalAlpha=1;
    return true;
  }
  // The prop is painted once, large, then stamped as often as needed.
  function load(item){
    sprite=sprites.get(item);
    if(sprite || !item) return;
    if(sprites.size>12) sprites.clear();
    sprite=document.createElement("canvas");
    sprites.set(item,sprite);
    sprite.width=sprite.height=640;
    const p=sprite.getContext("2d");
    p.scale(6.4,6.4);
    paintArt(p,item.art,"prop");
  }
  function at(x,y,angle,draw,sx=1,sy=sx){ c.save(); c.translate(x,y); c.rotate(angle); c.scale(sx,sy); draw(); c.restore(); }
  const shape=(color,line=1.2)=>{ c.fillStyle=color; c.fill(); if(line){ c.strokeStyle=ink; c.lineWidth=line; c.stroke(); } };
  const dot=(x,y,r,color,line)=>{ c.beginPath(); c.arc(x,y,Math.max(0,r),0,7); shape(color,line); };
  const box=(x,y,w,h,color,r=1,line)=>{ c.beginPath(); c.roundRect(x,y,w,h,r); shape(color,line); };
  const stroke=(points,color,width)=>{ c.beginPath(); points.forEach(([x,y])=>c.lineTo(x,y)); c.strokeStyle=color; c.lineWidth=width; c.stroke(); };
  function prop(x,y,size,angle=0,sx=1,sy=1){
    if(sprite) at(x,y,angle,()=>c.drawImage(sprite,-size/2,-size/2,size,size),sx,sy);
    else at(x,y,angle,()=>star(0,0,size*.45,gold,8),sx,sy);
  }
  function star(x,y,r,color,points=12,inner=.66,line=1.4){
    c.beginPath();
    for(let i=0;i<points*2;i++){ const a=i*Math.PI/points, q=i%2?r*inner:r; c.lineTo(x+Math.sin(a)*q,y-Math.cos(a)*q); }
    c.closePath(); shape(color,line);
  }
  function rays(x,y,a,b,turn,count=12){
    c.fillStyle=a; c.fillRect(0,0,W,100);
    c.fillStyle=b;
    const far=W+120;
    for(let i=0;i<count;i++){
      const from=turn+i*2*Math.PI/count, to=from+Math.PI/count;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x+Math.cos(from)*far,y+Math.sin(from)*far); c.lineTo(x+Math.cos(to)*far,y+Math.sin(to)*far); c.fill();
    }
  }
  /** Huge outlined lettering that fills its space and slams in. */
  function shout(words,{x=W/2,y=80,width=W*.94,height=32,color=milk,shade=pink,t=1,tilt=-.03}){
    if(t<=0) return;
    const face=size=>`1000 ${size}px system-ui, sans-serif`;
    c.font=face(10);
    const {size,lines}=fit(words.toUpperCase(),width,height,s=>c.measureText(s).width/10+.12);
    const grow=still?1:mix(3,1,back(clamp(t/.22)))+bounce(t,.22,.07);
    at(x,y,tilt,()=>{
      c.font=face(size); c.textAlign="center"; c.textBaseline="middle";
      lines.forEach((line,i)=>{
        const row=(i-(lines.length-1)/2)*size*.94;
        c.lineWidth=size*.2; c.strokeStyle=ink;
        c.strokeText(line,size*.05,row+size*.07);
        c.fillStyle=shade; c.fillText(line,size*.05,row+size*.07);
        c.lineWidth=size*.13; c.strokeText(line,0,row);
        c.fillStyle=color; c.fillText(line,0,row);
      });
    },grow);
  }
  // The player, live. Only while the avatar is standing in for the camera.
  function player(y=-6,height=80,x=W/2,angle=0){
    if(!avatar.width || !shown()) return;
    if(photo()){ y+=height*.2; height=Math.min(height*.55,W*.8); }
    const w=height*avatar.width/avatar.height;
    at(x,y+height/2,angle,()=>c.drawImage(avatar,-w/2,-height/2,w,height));
  }
  /** The news story, on a strip of newspaper. */
  function ribbon(news,t,y=W>90?15.5:12){
    if(!news || t<=0) return;
    c.font="900 10px Georgia, serif";
    // As wide as the words need, up to the whole screen.
    const most=Math.min(W*.95,124), width=Math.min(most,Math.max(W>90?56:most,c.measureText(news.text).width*.52+10)), height=W>90?9:10.5, drop=still?0:(1-back(part(t,0,.3)))*-30;
    at(W/2,y+drop,-.012,()=>{
      box(-width/2,-height/2,width,height,milk,.8,.9);
      c.font="900 10px Georgia, serif"; c.fillStyle=ink; c.textAlign="center"; c.textBaseline="middle";
      const {size,lines}=fit(news.text,width-5,height*.8,s=>c.measureText(s).width/10), px=Math.min(size,5.2);
      c.font=`900 ${px}px Georgia, serif`;
      lines.forEach((line,i)=>c.fillText(line,0,.5+(i-(lines.length-1)/2)*px*1.02));
      c.font="1000 2.5px system-ui, sans-serif";
      const tag=c.measureText(news.label).width+3;
      at(-width/2+tag/2+1.5,-height/2-.6,-.03,()=>{ box(-tag/2,-2,tag,4,pink,.7,.7); c.fillStyle=milk; c.fillText(news.label,0,.15); });
    });
  }
  function confetti(t,count=70){
    for(let i=0;i<count;i++){
      const fall=t*(38+noise(i)*45)-25-noise(i+9)*45, y=still?noise(i+3)*100:fall;
      if(y<-5 || y>105) continue;
      at(noise(i+50)*W+Math.sin(t*3+i)*3,y,t*(3+noise(i)*5)+i,()=>{ c.fillStyle=[pink,gold,lime,blue,milk][i%5]; c.fillRect(-1.3,-.7,2.6,1.4); });
    }
  }
  function burst(x,y,t,color=milk,count=14,reach=60){
    if(t<=0 || t>.6) return;
    const q=t/.6;
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count+.2, near=reach*Math.sqrt(q), far=near+reach*.25*(1-q);
      stroke([[x+Math.cos(a)*near,y+Math.sin(a)*near],[x+Math.cos(a)*far,y+Math.sin(a)*far]],color,2.4*(1-q)+.2);
    }
  }
  const puff=(x,y,r,alpha)=>{ c.globalAlpha=alpha; dot(x,y,r,"#d9d3ea",.8); c.globalAlpha=1; };
  // A cuff and a single continuous gloved-hand silhouette. The fingers and thumb
  // move together around the wrist while the sleeve stays behind the pile.
  const sleeve=(x,y,side)=>at(x,y,side*.12,()=>{
    box(-3.1,0,6.2,29,gold,2.5,1.1);
    box(1.2,2,1.5,24,orange,.7,0);
  });
  const glove=(x,y,angle,side)=>at(x,y,angle,()=>{
    c.beginPath();
    c.moveTo(-3.4,.4);
    c.bezierCurveTo(-4.5,-1.6,-4.9,-3.7,-5.5,-5.4);
    c.bezierCurveTo(-6.4,-7.3,-9,-7.2,-8.5,-9.1);
    c.bezierCurveTo(-8,-11,-5.7,-10.4,-4.2,-8.8);
    // Index, middle, ring and little finger, with rounded tips and short valleys.
    c.lineTo(-4.2,-14.3); c.quadraticCurveTo(-4.2,-16.8,-2.6,-16.8);
    c.quadraticCurveTo(-.8,-16.8,-.8,-14.5); c.lineTo(-.8,-11.4);
    c.lineTo(-.4,-17); c.quadraticCurveTo(-.3,-19,1.4,-18.9);
    c.quadraticCurveTo(3,-18.8,2.8,-16.6); c.lineTo(2.5,-11.4);
    c.lineTo(3.2,-15.2); c.quadraticCurveTo(3.7,-17.1,5.2,-16.5);
    c.quadraticCurveTo(6.6,-15.9,6,-13.9); c.lineTo(5.2,-10.2);
    c.lineTo(6.3,-12.2); c.quadraticCurveTo(7.3,-13.9,8.5,-12.7);
    c.quadraticCurveTo(9.5,-11.6,8.5,-9.5); c.lineTo(6.2,-4.5);
    c.quadraticCurveTo(5.3,-1.5,3.5,.4); c.closePath(); shape(milk,1.1);
    // Soft folds on the palm, and a continuous cuff around the wrist.
    stroke([[-3.6,-7.9],[-2,-6.2],[-2.2,-4.4]],"#b5a8c5",.65);
    stroke([[.2,-9.1],[.4,-6.5]],"#b5a8c5",.55);
    stroke([[2.7,-9.1],[2.7,-6.8]],"#b5a8c5",.55);
    stroke([[-2.8,-14.9],[-2.8,-12.7]],"#ffffff",.9);
    box(-3.9,-.6,7.8,3.9,blue,1.2,1);
    box(-2.8,.1,5.6,.9,milk,.4,0);
  },side,1);

  const hero=()=>Math.min(W*.86,66);
  const WINS={
    orbit(t){
      const m=Math.min(W*.34,27), hit=.6, x=W/2, y=27, squash=bounce(t,hit,.35);
      at(x,y+4,0,()=>{
        dot(0,0,m,"#fff0b0",1.6);
        for(const [a,b,r] of [[-.45,.35,.17],[.5,.45,.12],[.1,.7,.1]]) dot(a*m,b*m,r*m,"#e6c86a",0);
        if(t>hit){ // It did not see that coming.
          for(const s of [-1,1]){ stroke([[s*m*.38-2,-3],[s*m*.38+2,1]],ink,1.1); stroke([[s*m*.38+2,-3],[s*m*.38-2,1]],ink,1.1); }
          dot(0,m*.38,m*.15,ink,0);
        } else { for(const s of [-1,1]) dot(s*m*.35,-1,1.5,ink,0); stroke([[-m*.2,m*.35],[0,m*.45],[m*.2,m*.35]],ink,1); }
      },1+squash,1-squash);
      const fly=part(t,.1,hit);
      if(t<hit){ prop(x,mix(120,y+m,fly*fly),hero()*.55,0,1,1+fly*.25); for(let i=1;i<5;i++) puff(x+(noise(i+t)-.5)*8,mix(120,y+m,fly*fly)+16+i*9,5-i*.6,.7); }
      else prop(x+Math.sin(t*2)*m*1.6,y-m*.5+Math.cos(t*2)*6,hero()*.42,(t-hit)*3);
      burst(x,y,t-hit,gold,18,70);
      player(-4,92,W>90?W*.2:W*.22);
    },
    grow(t){
      const pop=.95, x=W/2, y=36;
      if(t<pop){ const q=part(t,0,pop), steps=Math.floor(q*4)/4; prop(x,y,hero()*mix(.3,1.5,mix(q,steps,.5)),Math.sin(t*40)*.05*q,1+Math.sin(t*26)*.06*q,1-Math.sin(t*26)*.06*q); player(4,70); }
      else {
        player(4,70);
        burst(x,y,t-pop,milk,20,90);
        for(let i=0;i<16;i++){ const a=i*2.4, q=t-pop, r=q*(55+noise(i)*60); prop(x+Math.cos(a)*r,y+Math.sin(a)*r+q*q*45,13+noise(i)*12,a+q*6); }
      }
    },
    tower(t){
      const size=Math.min(W*.4,30), x=W/2;
      for(let i=0;i<7;i++){
        const land=.14*i+.12, q=part(t,land-.16,land), s=bounce(t,land,.3);
        if(q>0) prop(x+(i%2?3:-3)+Math.sin(t*2.4+i*.5)*i*.35*part(t,1.1,1.6),mix(-40,64-i*size*.44,q*q),size,(i%2?1:-1)*.08,1+s,1-s);
      }
      burst(x,20,t-.98,gold,18,70);
      if(W>90){ player(6,72,W*.2); player(6,72,W*.8); }
    },
    stampede(t){
      for(let i=0;i<9;i++){
        const size=20+noise(i)*16, y=10+noise(i+4)*52, x=(t*(1.2+noise(i+2)*.9)-.15*i)*W*1.1-20;
        if(x<-30 || x>W+30) continue;
        for(let j=0;j<3;j++) stroke([[x-size*.6-j*3,y-5+j*5],[x-size*.6-22-j*3,y-5+j*5]],milk,1.3);
        prop(x,y+Math.abs(Math.sin(t*14+i))*-4,size,Math.sin(t*14+i)*.2);
      }
      const q=part(t,.9,1.15);
      if(q>0) prop(W/2,32,hero()*mix(.1,.95,back(q)),Math.sin(t*5)*.08);
      player(4,70);
    },
    disco(t){
      for(let i=0;i<6;i++){
        const a=Math.PI/2+(i-2.5)*.36+Math.sin(t*2+i)*.16;
        c.globalAlpha=.3; c.fillStyle=[lime,pink,blue,gold,lime,pink][i];
        const x=W*(i+.5)/6;
        c.beginPath(); c.moveTo(x,-4); c.lineTo(x+Math.cos(a-.1)*120,Math.sin(a-.1)*120); c.lineTo(x+Math.cos(a+.1)*120,Math.sin(a+.1)*120); c.fill(); c.globalAlpha=1;
      }
      const beat=Math.abs(Math.sin(t*6.5)), q=back(part(t,.05,.3));
      prop(W/2,32-beat*5,hero()*q,Math.sin(t*6.5)*.14,1+.08*(1-beat),1-.1*(1-beat));
      for(const s of [-1,1]) prop(W/2+s*Math.min(W*.37,62),48-(1-beat)*9,hero()*.42*q,-s*Math.sin(t*6.5)*.3);
      player(4-beat*2,70);
    },
    page(t,{topic}){
      const q=part(t,0,.5), e=1-(1-q)**3, w=Math.min(W*.92,92), h=62;
      at(W/2,35,mix(-12.6,-.05,e)+bounce(t,.5,.05),()=>{
        box(-w/2,-h/2,w,h,"#fff6dd",1,1.6);
        c.fillStyle=ink; c.textAlign="center"; c.textBaseline="middle";
        c.font=`900 ${Math.min(9,w*.11)}px Georgia, serif`; c.fillText("THE DAILY FEVER",0,-h/2+7);
        c.fillRect(-w*.46,-h/2+12.5,w*.92,.8);
        c.save(); c.beginPath(); c.rect(-w*.46,-h/2+15,w*.92,h-18); c.clip();
        c.translate(0,7); rays(0,0,pink,orange,t*.3); c.restore();
        prop(0,7,43+bounce(t,.5,12),Math.sin(t*4)*.07);
      },Math.max(.01,e));
      const stamp=part(t,.75,.9);
      if(stamp>0) at(W/2+w*.3,14,.25,()=>{ star(0,0,13,lime,14,.8); c.fillStyle=ink; c.font="1000 6.4px system-ui"; c.textAlign="center"; c.textBaseline="middle"; c.fillText("EXTRA!",0,.4); },mix(3,1,stamp));
    }
  };
  const MISSES={
    splat(t){
      player(4,70);
      const hit=.38, x=W/2, size=Math.max(W*.62,74);
      if(t<hit){ const q=t/hit; prop(x,mix(20,38,q),size*(.06+.94*q**3),q*9); return; }
      const slide=Math.max(0,t-1)**2*9, s=bounce(t,hit,.3);
      for(let i=0;i<11;i++){ // The screen cracks.
        const a=i*.571+.2, r=size*(.5+noise(i)*.5);
        stroke([[x,38],[x+Math.cos(a)*r*.5,38+Math.sin(a+.15)*r*.5],[x+Math.cos(a+.1)*r,38+Math.sin(a+.1)*r]],milk,.9);
      }
      if(slide>1){ c.globalAlpha=.35; box(x-size*.3,38-size*.1,size*.6,slide,milk,4,0); c.globalAlpha=1; }
      prop(x,38+slide,size,9+Math.sin(t*3)*.02,1.12+s,.94-s);
      burst(x,38,t-hit,milk,20,95);
    },
    fizzle(t){
      player(4,70,W*.5-Math.min(W*.27,45));
      const x=W/2+Math.min(W*.16,26), size=hero()*.85, go=.75, fall=back(part(t,1.05,1.4));
      const hop=t>go?Math.max(0,Math.sin(part(t,go,1.05)*Math.PI))*5:0, shake=t<go?Math.sin(t*70)*t*1.6:0;
      for(let i=0;i<6;i++){ const q=part(t,go+i*.07,go+1+i*.07); if(q>0 && q<1) puff(x+(i-2.5)*9*q*2,64-q*9,4+q*9,1-q); }
      at(x+shake,62-hop,fall*1.35,()=>prop(0,-size*.42,size));
      if(t>go) at(x+size*.1,16,.12,()=>{ c.font="1000 9px system-ui"; c.textAlign="center"; c.strokeStyle=ink; c.lineWidth=2; c.strokeText("pfft.",0,0); c.fillStyle=milk; c.fillText("pfft.",0,0); },back(part(t,go,go+.2)));
    },
    bury(t){
      player(4,70);
      const size=Math.min(W*.3,25), across=Math.max(4,Math.round(W/(size*.55))), rows=5;
      const up=back(part(t,1.35,1.6));
      const hands=t>1.35?[-1,1].map(side=>({side,x:W/2+side*Math.min(13,W*.18),y:mix(60,29,up)})):[];
      for(const {x,y,side} of hands) sleeve(x,y,side);
      for(let n=0;n<across*rows;n++){
        const row=Math.floor(n/across), i=n%across, land=.15+row*.2+noise(n)*.18, q=part(t,land-.25,land);
        // Piled highest in the middle, where the player is.
        const mound=Math.sin(Math.PI*(i+.5)/across);
        if(q>0) prop((i+.5+(row%2?.4:0))*W/across,mix(-30,74-row*size*.44*mound,q*q),size,(noise(n+5)-.5)*1.6);
      }
      for(const {x,y,side} of hands) glove(x,y,side*.13+Math.sin(t*9+side*.65)*.25,side);
    },
    deflate(t){
      player(4,70);
      const q=part(t,.3,1.7), size=hero()*mix(1.1,.16,q);
      const x=W/2+Math.sin(q*17)*W*.42*Math.sin(q*Math.PI), y=36+Math.cos(q*13)*26*Math.sin(q*Math.PI)+q**6*24;
      for(let i=1;i<7;i++){ const p=Math.max(0,q-i*.025); if(q>0 && q<1) puff(W/2+Math.sin(p*17)*W*.42*Math.sin(p*Math.PI),36+Math.cos(p*13)*26*Math.sin(p*Math.PI),4-i*.4,.6-i*.08); }
      prop(x,y,size,q*26,1+Math.sin(t*50)*.08*(q<1),1);
    },
    melt(t){
      player(4,70,W/2-Math.min(W*.27,45));
      const q=part(t,.25,1.8)**1.5, size=hero(), x=W/2+Math.min(W*.14,22);
      c.beginPath(); c.ellipse(x,64,mix(4,size*.85,q),mix(1,7,q),0,0,7); shape(blue);
      at(x,65,0,()=>prop(0,-size*.44,size,Math.sin(t*5)*.04*(1-q)),1+q*.5,1-q*.8);
      for(let i=0;i<7;i++){ const d=(t*1.4+noise(i))%1; if(q<.95) dot(x+(noise(i+7)-.5)*size*.8,mix(64-size*.6*(1-q),64,d*d),1.6,blue,.7); }
    },
    snail(t){
      player(4,70,W*.2,-.06);
      const x=mix(-50,W*.56,1-(1-part(t,.1,1.5))**2), k=Math.min(.88,W/100);
      at(x,62,0,()=>{
        box(-34,-9,66,11,lime,5.5); box(22,-28,9,24,lime,4.5);
        for(const s of [0,8]){ stroke([[24+s,-26],[24+s,-38]],ink,2.4); dot(24+s,-40,3.6,milk); dot(25+s,-40,1.5,ink,0); }
        stroke([[27,-15],[30,-13],[33,-16]],ink,1.2);
        dot(-5,-26,22,pink,1.8); dot(-5,-26,14,gold,1.5); dot(-5,-26,6,pink,1.5);
        at(-5,-58,Math.sin(t*6)*.1,()=>{ box(-7,-8,14,13,gold,3); box(-2,4,4,5,gold,.5); box(-6,8,12,3.5,gold,1); });
      },k);
      confetti(t,40);
    },
    page(t,game){ WINS.page(t,game); }
  };
  const skyOf=(key,won)=>{
    const sets=won?[[pink,orange],["#00b3e6","#36d6ff"],["#ff9a1f",gold],["#7a35ff","#a45bff"]]:[["#3b1a78",plum],["#0d4b66","#126480"],["#7d2140","#9a2c4f"]];
    return sets[[...key].reduce((a,ch)=>a+ch.charCodeAt(0),0)%sets.length];
  };

  function paintHit(game,number,total,t,groove=0){
    const last=number>=total-1, q=t/HIT, [word]=plan(game), x=W/2, y=40, size=mix(44,62,clamp(number/total));
    c.globalAlpha=1-part(q,.7,1);
    const alpha=c.globalAlpha;
    burst(x,y,t,last?gold:milk,20,95);
    at(x,y,still?0:-.12+t*.2,()=>star(0,0,Math.min(W*.48,size),last?gold:lime,14,.74,2),still?1:back(clamp(t/.16)));
    c.globalAlpha=alpha;
    shout(String(number),{y:y-7,height:46,width:W*.5,t:still?1:t+.06,color:milk,shade:pink,tilt:-.08});
    if(t>.1 || still) shout(word,{y:y+19,height:17,width:Math.min(W*.92,92),t:still?1:t-.1,color:gold,shade:orange,tilt:-.08});
    if(groove){
      // Rings beat outwards, and a badge lands over the top.
      const ring=part(t,0,.5);
      if(!still) for(const k of [1,1.35]){ c.beginPath(); c.arc(x,y,ring*70*k,0,7); c.strokeStyle=blue; c.lineWidth=3*(1-ring)+.1; c.stroke(); }
      shout(groove>1?`On the beat x${groove}!`:"On the beat!",{y:y-34,height:11,width:Math.min(W*.88,80),t:still?1:t-.04,color:blue,shade:pink,tilt:.04});
    }
    c.globalAlpha=1;
  }

  return {
    clear(){ c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,canvas.width,canvas.height); },
    /** The title card at the start of a round. Returns false once it is over. */
    title(game,t){
      if(t>=SLAM || !begin()) return false;
      load(game.prop);
      const leave=part(t,SLAM-.25,SLAM);
      c.translate(still?0:-leave*leave*W*1.1,0);
      const [a,b]=skyOf(game.key,true);
      rays(W/2,36,a,b,still?0:t*.4);
      const q=still?1:back(part(t,.05,.3));
      prop(W/2,36,hero()*1.15*q,still?0:Math.sin(t*9)*.07);
      shout(game.title,{t:still?1:t-.28,shade:pink,color:gold,y:79,height:36});
      return true;
    },
    /** Reel: the player in action, with the story above and any rep that just counted. */
    action(game,t,hit){
      if(!begin()) return;
      load(game.prop);
      const [a,b]=skyOf(game.key,true), push=1+t*.035, bob=Math.sin(t*8);
      rays(W/2,48,a,b,t*.3);
      prop(W*.17,31,22,-.2+bob*.06);
      prop(W*.84,62,19,.2-bob*.06);
      at(W/2,58,0,()=>player(-32,66,0),push);
      ribbon(game.news,1);
      shout(game.title,{y:game.news?23:12,height:10,color:gold,t:1});
      if(hit && hit.t<HIT) at(W/2,84,0,()=>{ c.translate(-W/2,-40); paintHit(game,hit.number,game.target,hit.t,hit.groove); },.62);
    },
    /** Reel: the front page. */
    cover({date,headline,prop:lead},t){
      if(!begin()) return;
      load(lead);
      rays(W/2,48,"#ff8a1f","#ffb52e",t*.4);
      box(-2,7,W+4,15,milk,0,1.1);
      c.fillStyle=ink; c.textAlign="center"; c.textBaseline="middle";
      c.font="900 6.6px Georgia, serif"; c.fillText("The Daily Fever",W/2,13);
      c.font="800 2.3px system-ui, sans-serif"; c.fillText(date.toUpperCase(),W/2,18.8);
      prop(W/2,45,44*back(part(t,.05,.35)),Math.sin(t*9)*.07);
      shout(headline,{t:t-.3,y:81,height:28,color:gold});
    },
    /** Reel: the score and the credits. */
    credits({wins,rounds,live,boss,music,groove},t){
      if(!begin()) return;
      rays(W/2,40,"#7b35ff","#a25bff",t*.4);
      confetti(t+.6);
      at(W/2,36,t*.15,()=>star(0,0,Math.min(25,W*.46),lime,16,.8,2),back(clamp(t/.2)));
      shout(`${wins}/${rounds}`,{t:t+.02,y:34,height:20,width:W*.6,tilt:-.08});
      shout(boss?"Boss beaten!":wins===1?"round won":"rounds won",{t:t-.2,y:47,height:7,width:W*.7,color:gold,shade:orange,tilt:-.08});
      if(groove) shout(`${groove} on the beat`,{t:t-.35,y:57,height:6,width:W*.7,color:lime,shade:blue,tilt:-.08});
      shout("Bodyfever",{t:t-.45,y:73,height:15,color:gold});
      c.fillStyle=milk; c.textAlign="center"; c.textBaseline="middle";
      c.font="900 2.8px system-ui, sans-serif"; c.fillText("Today’s news, played with your body",W/2,83);
      c.font="700 2px system-ui, sans-serif"; if(music) c.fillText("Music: AI-generated with Google Lyria",W/2,91);
      if(live) c.fillText("News: Wikipedia contributors, CC BY-SA 4.0",W/2,94);
    },
    /** A rep counted `t` seconds ago. */
    hit(game,number,total,t,groove){
      if(t>=HIT || !begin()) return false;
      paintHit(game,number,total,t,groove);
      return true;
    },
    /** The ending. `line` is the joke; `tip` follows once it has landed. */
    ending(game,won,line,tip,t){
      if(!begin()) return;
      load(game.prop);
      if(still) t=2.2;
      const [,win,miss]=plan(game), [a,b]=skyOf(game.key,won);
      // The colour bursts out of the middle and swallows the screen.
      c.save();
      c.beginPath(); c.arc(W/2,38,part(t,0,.22)*Math.hypot(W/2,70)+.1,0,7); c.clip();
      rays(W/2,38,a,b,t*(won?.5:.12));
      if(won) confetti(t-.5);
      const news=game.news;
      c.save();
      if(news) c.translate(0,W>90?12:8); // room for the headline
      (won?WINS[win]:MISSES[miss])(t,game);
      c.restore();
      // The surprise that completes the joke.
      const extra=game.big?.[won?"win":"miss"]?.extra, land=won?.95:1.2;
      if(extra && t>land){
        load(extra);
        const wide=W>90, size=wide?50:Math.min(W*.58,40)*(photo()?.75:1), x=wide?W*.83:W*.7, y=wide?(news?43:33):photo()?60:50, s=bounce(t,land+.16,.25), q=part(t,land,land+.16);
        at(x,y,still?0:t*.25,()=>star(0,0,size*.62*q,won?lime:gold,16,.8,1.6));
        prop(x,y,size*mix(2.6,1,q),.08+(still?0:Math.sin(t*6)*.06),1+s,1-s);
        load(game.prop);
      }
      c.restore();
      ribbon(news,still?1:t-.2);
      shout(line,{t:t-(won?.75:1),color:won?milk:"#ffd9e6",shade:won?pink:orange,y:tip?79:82,height:tip?24:31});
      if(tip && t>1.7){
        const q=still?1:back(part(t,1.7,1.9)), width=Math.min(W*.94,120);
        at(W/2,95,0,()=>{
          box(-width/2,-3.6,width,7.2,lime,3.6,.8);
          c.fillStyle=ink; c.textAlign="center"; c.textBaseline="middle";
          let size=4.4; c.font=`900 ${size}px system-ui`;
          size*=Math.min(1,(width-6)/c.measureText(tip).width);
          c.font=`900 ${size}px system-ui`; c.fillText(tip,0,.2);
        },q);
      }
    },
    /** How far to shake the stage, in pixels, `t` seconds after something big. */
    shake(t,force){
      if(still || t<0 || t>.45) return "";
      const k=force*(1-t/.45)**2;
      return `translate(${(Math.sin(t*75)*k).toFixed(1)}px,${(Math.cos(t*91)*k).toFixed(1)}px)`;
    }
  };
}
