// Two transparent layers sandwich the 3D player. Coordinates are in stage-height units.
const ink="#1a123c", milk="#fff8db", pink="#ff4b78", gold="#ffca32", mint="#baff48", blue="#49e9ff";
const skies=[
  ["#4133ac","#ef68ae","#7442c5"],["#009fce","#8df9ed","#3274c9"],
  ["#ea5166","#ffd066","#af3e76"],["#241951","#775def","#4430a2"]
];
const palette={launch:3,press:2,inflate:1,dodge:0,smash:2,reel:1,freeze:3,balance:0,
  beat:3,race:1,charge:0,stack:2,boss:3};

export function playfield(canvas,props){
  let c;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last=0, pulse=-10, fill=0, previousGame;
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
    if(previousGame!==game){previousGame=game; last=fill=0; pulse=-10;}
    if(s.progress>last+.1 || (s.won && last<1)) pulse=elapsed;
    last=s.progress;
    fill=reduce?s.progress:fill+(s.progress-fill)*.23;
    const p=fill, age=elapsed-pulse, t=reduce?0:elapsed;
    const kick=reduce?0:Math.max(0,1-age*2);
    layer(canvas);
    local(middle-300,38,0,()=>city(game.key,t));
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
    const topic=(x,y,r=23)=>{
      dot(x,y,r,milk,4);
      type(game.actor.icon,x,y,1.3*r);
    };
    const gloves=color=>hands.forEach(a=>dot(a.x,a.y,12,color,4));
    switch(game.key){
      case "launch":
        for(const foot of feet){
          const y=foot.y+6;
          poly(gold,foot.x-10,y,foot.x,y+10+kick*42,foot.x+10,y);
          box(foot.x-17,y-12,34,16,pink,6,3);
        }
        // Rocket boosters follow the feet. Each thrust lifts the cargo.
        local(middle+side,307-241*p+(down?10:0),0,()=>{
          poly(pink,-40,35,0,-51,40,35);
          box(-26,-48,52,90,milk,25);
          poly(gold,-15,43,0,61+kick*40,15,43);
          topic(0,-2,20);
        });
        break;
      case "stack":
        for(const [i,a] of hands.entries()){
          const x=a.x+(i?1:-1)*28;
          box(x-43,a.y-4,86,11,milk,5,3);
          const n=Math.floor((count+1-i)/2);
          for(let j=0;j<n;j++){
            box(x-33,a.y-22-j*17,66,17,"#cd6128",8,3);
            box(x-33,a.y-26-j*17,66,12,gold,7,3);
          }
          if(n) box(x-9,a.y-16-n*17,18,11,milk,3,2);
        }
        break;
      case "press":
        box(hip.x-65,hip.y-5,130,19,gold,6);
        for(let i=0;i<count;i++) local(middle-side,315-i*49,-.08,()=>{
          box(-48,-43,96,86,milk); type("NEWS",0,-19,22,ink);
          for(let j=0;j<3;j++) box(-32,j*10,64,4,ink,0,0);
        });
        break;
      case "boss":
        for(const [i,a] of hands.entries()){
          const x=middle+(i?side:-side);
          line(a,{x,y:157},gold,7);
          dot(a.x,a.y,13,pink,4);
          local(x,157,(i?1:-1)*t*3,()=>{
            for(let j=0;j<8;j++) local(0,0,j*Math.PI/4,()=>box(-9,-52,18,30,blue));
            dot(0,0,39,count>i?mint:blue,5);
          });
          type(count>i?"✓":"!",x,157,40,ink);
        }
        break;
      case "dodge": {
        const x=middle-side;
        const y=down?head.y-51:head.y;
        if(s.phase>.31 && s.phase<.79)
          poly(s.phase>.7?"#fff8db99":"#ffda5477",x,y-15,width,y-30,width,y+24,x,y+15);
        box(x-32,y-28,64,56,ink);
        dot(x,y,21,blue); dot(x,y,13,ink); dot(x-4,y-5,5,milk);
        break;
      }
      case "inflate": {
        const a=hands[0], r=27+36*p;
        const x=middle-side,y=Math.max(r+10,a.y-110);
        line(a,{x,y},ink);
        dot(x,y,r,pink,5);dot(x-r*.5,y-r*.5,r*.17,milk);
        topic(x,y,17);
        break;
      }
      case "smash":
        for(const [i,a] of hands.entries()){
          const x=middle+(i?side:-side);
          line(a,{x,y:a.y},ink,8);
          box(x-31,a.y-20,62,40,gold);
          for(let j=0;j<game.target-count;j++) box(x-38,317-j*31,76,30,pink);
        }
        gloves(blue);
        break;
      case "reel": {
        const a=hands[1],x=middle+side;
        const y=326-p*200+Math.sin(t*5)*4;
        box(0,337,width,64,"#0099ee88",0,0);
        line(a,{x,y:50},ink,9); line({x,y:50},{x,y},milk,3);
        topic(x,y);
        break;
      }
      case "freeze":
        for(const a of hands){
          const r=14+p*40;
          box(a.x-r,a.y-r,2*r,2*r,"#85faffbb",12);
          type("❄",a.x,a.y,1.3*r,ink);
        }
        for(let i=0;i<42*p;i++) dot(i*89%width,(i*73+t*70)%400,4,milk);
        break;
      case "balance":
        local(head.x,Math.max(40,head.y-32),Math.atan2(shoulders[1].y-shoulders[0].y,shoulders[1].x-shoulders[0].x),()=>{
          poly(gold,-34,0,-40,-31,-17,-16,0,-39,17,-16,40,-31,34,0);
          dot(0,-12,5,pink,2);
        });
        break;
      case "beat":
        for(const foot of feet){
          box(foot.x-28,floor,56,15,s.green?mint:gold);
          dot(foot.x,foot.y,9,s.green?mint:gold,3);
        }
        box(middle-side-42,155,84,75,s.green?mint:gold,15);
        type(s.green?"GO!":"WAIT",middle-side,194,25,ink);
        break;
      case "race":
        for(const f of feet) box(f.x-20,f.y-9,40,17,pink);
        box(0,351,width,46,ink,0,0);
        type("🐌",27+(width-54)*Math.min(1,s.elapsed/game.seconds),374,32);
        topic(27+(width-54)*p,349,16);
        break;
      case "charge":
        for(const [i,a] of shoulders.entries()){
          const x=middle+(i?side:-side);
          line(a,{x,y:202},gold,6);
          dot(a.x,a.y,11,blue,3);
          box(x-26,127,52,150,ink);
          box(x-12,116,24,12,milk,2);
          if(p) box(x-19,270-136*p,38,136*p,mint,4,0);
          type("⚡",x,204,37);
        }
        break;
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
