// Draws art to a small PNG on the server, so Gemini can look at what it drew.
// A plain scanline filler: no dependencies, and it follows src/art.js closely.

import {crc32,deflateSync} from "node:zlib";
import {COLORS,FLOOR,SIZES,SOFTEN,blend,inkWidth,rgb,trace} from "../src/art.js";

export function preview(art,type,scale=3.2) {
  const [w,h]=SIZES[type].map(n=>Math.round(n*scale)), sub=2;
  const [W,H]=[w*sub,h*sub], k=scale*sub, pixels=new Uint8Array(W*H*3);
  const soft=name=>type==="backdrop"?blend(COLORS[name],COLORS[art.horizon],SOFTEN):COLORS[name];
  const put=(x,y,color)=>pixels.set(color,(y*W+x)*3);

  for(let y=0;y<H;y++){
    const t=y/H*100/FLOOR;
    const row=rgb(type==="prop"?"#6f67a8":t>1?COLORS[art.floor]:blend(COLORS[art.sky],COLORS[art.horizon],t));
    for(let x=0;x<W;x++) put(x,y,row);
  }
  function fill(points,hex,dots){
    const color=rgb(hex), dark=rgb(blend(hex,COLORS.ink,.22)), step=(type==="prop"?6:4)*k;
    const p=points.map(([x,y])=>[x*k,y*k]), ys=p.map(a=>a[1]);
    for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<=Math.min(H-1,Math.ceil(Math.max(...ys)));y++){
      const cuts=[];
      for(let i=0;i<p.length;i++){
        const [a,b]=[p[i],p[(i+1)%p.length]], at=y+.5;
        if((a[1]<=at)!==(b[1]<=at)) cuts.push([a[0]+(at-a[1])/(b[1]-a[1])*(b[0]-a[0]),a[1]<b[1]?1:-1]);
      }
      cuts.sort((a,b)=>a[0]-b[0]);
      for(let i=0,wind=0;i<cuts.length-1;i++){
        wind+=cuts[i][1];
        if(!wind) continue;
        for(let x=Math.max(0,Math.round(cuts[i][0]));x<Math.min(W,Math.round(cuts[i+1][0]));x++){
          const row=Math.round(y/step), dx=(x+(row%2?step/2:0))%step-step/2, dy=y-row*step;
          put(x,y,dots && Math.abs(Math.hypot(Math.abs(dx)-step/2,dy))<step*.24?dark:color);
        }
      }
    }
  }
  function stroke(points,size,hex,closed){
    const r=size/2;
    points.forEach((a,i)=>{
      fill(trace({kind:"ellipse",points:[...a,r,r]}),hex);
      const b=points[i+1]??(closed?points[0]:null);
      if(!b) return;
      const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1, nx=(a[1]-b[1])/d*r, ny=(b[0]-a[0])/d*r;
      fill([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]],hex);
    });
  }
  for(const s of art.shapes){
    const points=trace(s), ink=s.kind==="line"?(type==="prop"?2.4:0.8):inkWidth(type,points);
    if(s.kind==="line"){
      if(s.outline!==false) stroke(points,s.width+ink*2,soft("ink"));
      stroke(points,s.width,soft(s.color));
    } else {
      fill(points,soft(s.color),s.dots);
      if(s.outline!==false && ink) stroke(points,ink,soft("ink"),true);
    }
  }
  // Average the 2x2 samples, then wrap as PNG.
  const raw=Buffer.alloc((w*3+1)*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) for(let c=0;c<3;c++){
    let sum=0;
    for(let j=0;j<sub;j++) for(let i=0;i<sub;i++) sum+=pixels[((y*sub+j)*W+x*sub+i)*3+c];
    raw[y*(w*3+1)+1+x*3+c]=sum/(sub*sub);
  }
  const chunk=(name,body)=>{
    const data=Buffer.concat([Buffer.from(name),body]), size=Buffer.alloc(4), sum=Buffer.alloc(4);
    size.writeUInt32BE(body.length); sum.writeUInt32BE(crc32(data));
    return Buffer.concat([size,data,sum]);
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(w,0); header.writeUInt32BE(h,4); header.set([8,2,0,0,0],8);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),
    chunk("IDAT",deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
}
