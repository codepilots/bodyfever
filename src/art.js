// Bodyfever's drawing format: flat shapes listed back to front, in named colours.
// Gemini draws in it, the browser paints it, and the server previews it.
// It is data only, and everything is checked before use. Nothing here is executed.

export const COLORS = {
  ink:"#1a123c", milk:"#fff8db", white:"#ffffff", grey:"#9a94b8", slate:"#4b4673",
  pink:"#ff4b78", rose:"#ff9fb8", red:"#d92b45", orange:"#ff8a2b", gold:"#ffca32", brown:"#8a4b2a", tan:"#d99a5b",
  mint:"#baff48", green:"#2fa866", forest:"#17624a", teal:"#16b5a8", blue:"#49e9ff", azure:"#2f8df0", navy:"#27357e",
  purple:"#7a4be0", lilac:"#b9a2ff", plum:"#54216f",
};
export const KINDS = ["ellipse","rect","polygon","blob","line"];
// Light enough that the player and the landmarks stand out against them.
export const HORIZONS = ["milk","rose","orange","gold","tan","mint","teal","blue","lilac"];
export const FLOORS = ["navy","plum","forest","brown","slate","purple","green","ink"];
export const MOTIONS = ["none","drift","bob","twinkle"];
export const SIZES = {prop:[100,100], backdrop:[160,100]};
const LIMITS = {prop:[4,60], backdrop:[8,90]};
export const FLOOR = 84; // backdrops: the player stands here

const turn = (points,cx,cy,degrees) => {
  if(!degrees) return points;
  const a=degrees*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  return points.map(([x,y])=>[cx+(x-cx)*c-(y-cy)*s, cy+(x-cx)*s+(y-cy)*c]);
};

/** Any shape as a list of [x,y] corners (closed, except for lines). */
export function trace({kind,points:p}) {
  if(kind==="ellipse"){
    const [cx,cy,rx,ry,angle]=p;
    return turn(Array.from({length:36},(_,i)=>[cx+rx*Math.cos(i*Math.PI/18),cy+ry*Math.sin(i*Math.PI/18)]),cx,cy,angle);
  }
  if(kind==="rect"){
    const [x,y,w,h,corner=0,angle]=p, r=Math.min(Math.max(corner,0),w/2,h/2), out=[];
    for(const [cx,cy,from] of [[x+w-r,y+r,-90],[x+w-r,y+h-r,0],[x+r,y+h-r,90],[x+r,y+r,180]]){
      for(let i=0;i<=(r?5:0);i++){
        const a=(from+i*18)*Math.PI/180;
        out.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);
      }
    }
    return turn(out,x+w/2,y+h/2,angle);
  }
  const corners=[];
  for(let i=0;i+1<p.length;i+=2) corners.push([p[i],p[i+1]]);
  if(kind!=="blob") return corners;
  // A smooth closed curve through the points.
  const at=i=>corners[(i+corners.length)%corners.length], out=[];
  for(let i=0;i<corners.length;i++){
    const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];
    for(let k=0;k<8;k++){
      const t=k/8;
      out.push([0,1].map(j=>0.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3)));
    }
  }
  return out;
}

const few={ellipse:[4,5],rect:[4,6],polygon:[6,48],blob:[6,48],line:[4,32]};

/** Returns a cleaned copy, or throws an Error whose message tells Gemini what to fix. */
export function checkArt(art,type) {
  const [w,h]=SIZES[type], [least,most]=LIMITS[type];
  const fail=message=>{throw Error(message);};
  if(!Array.isArray(art?.shapes)) fail("shapes must be a list.");
  if(art.shapes.length<least || art.shapes.length>most) fail(`Use ${least} to ${most} shapes. You sent ${art.shapes.length}.`);
  const shapes=art.shapes.map((s,i)=>{
    const name=`Shape ${i+1}`;
    if(!KINDS.includes(s?.kind)) fail(`${name}: kind must be one of ${KINDS.join(", ")}.`);
    if(!Object.hasOwn(COLORS,s.color)) fail(`${name}: unknown color. Use ${Object.keys(COLORS).join(", ")}.`);
    const pairs=["polygon","blob","line"].includes(s.kind), [min,max]=few[s.kind];
    // One stray number at the end is a slip, not a reason to redraw everything.
    const p=Array.isArray(s.points) && pairs && s.points.length%2?s.points.slice(0,-1):s.points;
    if(!Array.isArray(p) || p.length<min || p.length>max || !p.every(Number.isFinite)) fail(`${name}: ${s.kind} needs ${min} to ${max} numbers in points.`);
    if(["ellipse","rect"].includes(s.kind) && (p[2]<=0 || p[3]<=0)) fail(`${name}: size must be above 0.`);
    const clean={kind:s.kind,color:s.color,points:p.map(n=>Math.round(n*10)/10)};
    if(trace(clean).some(([x,y])=>x<-w*.5 || x>w*1.5 || y<-h*.5 || y>h*1.5)) fail(`${name}: too far outside the ${w}x${h} canvas.`);
    if(s.kind==="line") clean.width=Math.min(Math.max(Number(s.width)||3,1),14);
    if(s.outline===false) clean.outline=false;
    if(s.dots===true) clean.dots=true;
    if(type==="backdrop" && MOTIONS.includes(s.motion) && s.motion!=="none") clean.motion=s.motion;
    return clean;
  });
  if(type==="prop"){
    // Scale and centre the object to fill its canvas, whatever size it was drawn.
    const all=shapes.flatMap(trace), xs=all.map(a=>a[0]), ys=all.map(a=>a[1]);
    const [x,y,wide,tall]=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
    if(Math.max(wide,tall)<5) fail("Too small to see. Fill most of the 100x100 canvas.");
    const k=88/Math.max(wide,tall), round=n=>Math.round(n*10)/10;
    const X=n=>round(50+(n-x-wide/2)*k), Y=n=>round(50+(n-y-tall/2)*k);
    for(const s of shapes){
      const q=s.points;
      s.points=["ellipse","rect"].includes(s.kind)
        ?[X(q[0]),Y(q[1]),round(q[2]*k),round(q[3]*k),...(s.kind==="rect" && q.length>4?[round(q[4]*k)]:[]),...q.slice(s.kind==="rect"?5:4)]
        :q.map((n,i)=>i%2?Y(n):X(n));
      if(s.width) s.width=round(s.width*k);
    }
    return {shapes};
  }
  for(const key of ["sky","horizon","floor"]) if(!Object.hasOwn(COLORS,art[key])) fail(`${key} must be a colour name.`);
  if(!HORIZONS.includes(art.horizon)) fail(`horizon must be light: ${HORIZONS.join(", ")}.`);
  if(!FLOORS.includes(art.floor)) fail(`floor must be dark: ${FLOORS.join(", ")}.`);
  return {sky:art.sky,horizon:art.horizon,floor:art.floor,shapes};
}

export const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
/** Blend colour a towards b. */
export const blend=(a,b,t)=>{
  const [x,y]=[rgb(a),rgb(b)];
  return "#"+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,"0")).join("");
};
// Backdrops are softened towards their horizon so the player always stands out.
export const SOFTEN=0.22;
/** Outline width for a shape. Thin shapes get thin outlines, and specks get none. */
export function inkWidth(type,points) {
  const xs=points.map(a=>a[0]), ys=points.map(a=>a[1]);
  // Area over length finds thin shapes even when they are tilted.
  let area=0;
  points.forEach(([x,y],i)=>{const [u,v]=points[(i+1)%points.length]; area+=x*v-u*y;});
  const long=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  const thin=Math.abs(area)/2/(long||1), full=type==="prop"?3:0.9;
  return thin<full*1.2?0:Math.min(full,thin*.25);
}

const ready=new WeakMap();
function build(art,type){
  const soft=type==="backdrop";
  const shade=name=>soft?blend(COLORS[name],COLORS[art.horizon],SOFTEN):COLORS[name];
  return art.shapes.map(s=>{
    const points=trace(s), color=shade(s.color), path=new Path2D(), isLine=s.kind==="line";
    points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
    if(!isLine) path.closePath();
    let dots;
    if(s.dots && !isLine){
      dots=new Path2D();
      const xs=points.map(a=>a[0]), ys=points.map(a=>a[1]), step=soft?4:6, r=step*.24;
      for(let row=Math.floor(Math.min(...ys)/step);row*step<=Math.max(...ys);row++){
        for(let x=Math.floor(Math.min(...xs)/step)*step+(row%2?step/2:0);x<=Math.max(...xs);x+=step){
          dots.moveTo(x+r,row*step);
          dots.arc(x,row*step,r,0,7);
        }
      }
    }
    const ink=s.outline===false?0:isLine?(soft?0.8:2.4):inkWidth(type,points);
    return {path,color,dots,ink,line:isLine?s.width:0,motion:s.motion,
      dark:blend(color,COLORS.ink,.22),outline:shade("ink")};
  });
}

/** Paint onto a 2D canvas whose units are the art's own units. Paths are made once. */
export function paintArt(c,art,type,time=0) {
  if(!ready.has(art)) ready.set(art,build(art,type));
  c.save();
  c.lineJoin=c.lineCap="round";
  ready.get(art).forEach((s,i)=>{
    c.save();
    if(s.motion && time){
      const wave=Math.sin(time*1.6+i);
      if(s.motion==="drift") c.translate(wave*3,0);
      if(s.motion==="bob") c.translate(0,wave*1.6);
      if(s.motion==="twinkle") c.globalAlpha*=0.65+0.35*Math.sin(time*4+i*2);
    }
    if(s.line){
      if(s.ink){ c.strokeStyle=s.outline; c.lineWidth=s.line+s.ink*2; c.stroke(s.path); }
      c.strokeStyle=s.color; c.lineWidth=s.line; c.stroke(s.path);
    } else {
      c.fillStyle=s.color; c.fill(s.path);
      if(s.dots){ c.save(); c.clip(s.path); c.fillStyle=s.dark; c.fill(s.dots); c.restore(); }
      if(s.ink){ c.strokeStyle=s.outline; c.lineWidth=s.ink; c.stroke(s.path); }
    }
    c.restore();
  });
  c.restore();
}
