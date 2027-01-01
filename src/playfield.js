// Draw in a 600 × 360 safe area, extending the skyline to the edges.
const ink="#1a123c", milk="#fff8db", pink="#ff4b78", gold="#ffca32", mint="#baff48", blue="#49e9ff";
const skies=[
  ["#4133ac","#ef68ae","#7442c5"],["#009fce","#8df9ed","#3274c9"],
  ["#ea5166","#ffd066","#af3e76"],["#241951","#775def","#4430a2"]
];
const palette={launch:3,press:2,inflate:1,dodge:0,smash:2,reel:1,freeze:3,balance:0,
  beat:3,race:1,charge:0,stack:2,boss:3};

export function playfield(canvas){
  const c=canvas.getContext("2d");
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

  return function draw(game,s,out){
    const ratio=Math.min(2,devicePixelRatio);
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
    if(!w || !h) return;
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    const scale=Math.min(w/600,h/360);
    c.setTransform(scale,0,0,scale,w/2-300*scale,h/2-180*scale);
    c.lineJoin="round";
    const {progress,elapsed,phase}=s;
    if(previousGame!==game){previousGame=game; last=fill=0; pulse=-10;}
    if(progress>last+0.1 || (s.won && last<1)) pulse=elapsed;
    last=progress;
    fill=reduce || s.done ? progress : fill+(progress-fill)*0.32;
    const p=fill, age=elapsed-pulse, t=reduce?0:elapsed, bob=Math.sin(t*5)*5;
    const down=out.step>0, kick=reduce?0:Math.max(0,1-age*3);
    city(game.key,t);
    // The same little newsreader wears the topic as a hat in every game.
    function hero(x,y,size=1,tilt=0){
      local(x,y,tilt,()=>{
        const z=size*(1+kick*0.14);
        c.scale(z,z);
        box(-44,29,38,23,ink,11); box(6,29,38,23,ink,11);
        box(-55,-44,110,90,milk,32,7);
        box(-50,-38,100,72,"white",28,0);
        for(const side of [-1,1]){
          box(19*side-5,-12,11,20,ink,6,0);
          dot(35*side,12,7,"#ff91a6");
        }
        if(s.done&&!s.won) dot(0,20,9,ink);
        else box(-11,10,22,12,pink,6,4);
        box(-43,-59,85,24,gold,10);
        box(-54,-43,108,12,pink,6);
        dot(0,-65,30,milk,5);
        type(game.actor.icon,0,-64,36);
      });
    }
    const count=Math.round(progress*game.target);
    switch(game.key){
      case "launch": {
        const y=235-147*p+(down?12:0);
        poly(gold,265,y+46,300,y+112+bob,335,y+46);
        poly(pink,222,y+65,300,y-75,378,y+65);
        box(246,y-82,108,148,milk,52);
        hero(300,y,.76);
        for(let i=0;i<9;i++) dot(193+i*27,333+Math.cos(i+t)*9,22+19*p,milk);
        break;
      }
      case "stack":
        box(124,297,352,24,milk,12);
        for(let i=0;i<Math.round(game.target*2*p);i++){
          const y=268-i*25;
          box(155+i%2*9,y,276,34,"#cb6129",17);
          box(156+i%2*9,y-6,275,27,gold,14);
          box(185+i%2*9,y-1,91,6,milk,3,0);
        }
        hero(300,238-game.target*2*p*25+(down?10:bob),down ? .85 : 1);
        break;
      case "boss": {
        // A walking printing press loses a cog with each successful move.
        for(const x of [160,440]){
          local(x,226,(x>300?1:-1)*t*3,()=>{
            for(let i=0;i<8;i++) local(0,0,i*Math.PI/4,()=>box(-12,-82,24,43,blue));
            dot(0,0,64,blue,6);dot(0,0,38,ink);
          });
        }
        box(134,58,332,161,pink,19,8);
        box(169,82,262,69,ink,13);
        for(const side of [-1,1]){
          local(300+side*67,114,-side*.28,()=>box(-36,-11,72,24,gold,5,0));
          if(count>(side===1?1:0)) type("×",300+side*67,117,68,milk);
        }
        box(182,172,236,26,ink);
        const length=down?123:86+bob;
        box(202,185,196,length,milk,2);
        type("EXTRA!",300,211,33,ink);
        for(let i=0;i<3;i++) box(222,236+i*10,156,5,ink,0,0);
        break;
      }
      case "press": {
        for(const x of [142,412]) box(x,40,46,270,blue);
        box(122,290,356,39,pink);
        hero(300,234,down ? .56 : .88);
        const y=down?117:41+bob;
        box(109,y,382,65,gold);
        type("BF • PRINT",300,y+34,35,ink);
        for(let i=0;i<count;i++) local(455+i*25,264-i*30,.2+i*.12,()=>{
          box(-48,-43,96,86,milk);type("NEWS",0,-19,22,ink);
          for(let j=0;j<3;j++) box(-32,j*10,64,4,ink,0,0);
        });
        break;
      }
      case "dodge":
        hero(366,down?264:169,1.12);
        box(80,109,106,92,ink);
        box(165,132,52,47,blue);
        dot(118,151,24,pink,4);
        if(phase>.31 && phase<.79)
          poly(phase>.7?milk:"#ffda5477",217,130,577,61,577,212,217,177);
        box(202,237,322,93,gold);
        type("PRESS PIT",364,283,41,ink);
        break;
      case "inflate":
        box(296,141,8,182,milk,3,2);
        dot(300,150,72+p*78,pink,7);
        dot(268-34*p,109-48*p,16,milk);
        hero(300,172,.7+.6*p);
        break;
      case "smash":
        hero(300,180+bob,1.3);
        for(let i=0;i<20;i++){
          if(i<Math.floor(p*20)) continue;
          const x=81+i%5*88,y=103+Math.floor(i/5)*53;
          box(x,y,87,52,pink);box(x+9,y+8,64,7,"#ff9c91",4,0);
        }
        break;
      case "reel":
        box(-500,199,1600,200,"#106bbf",0,0);
        for(let i=0;i<23;i++) dot(i*42-160,205+9*Math.sin(i+t*3),25,blue);
        box(298,-80,5,310-154*p,ink,0,0);
        hero(300,259-155*p+bob,.88,down ? .18 : -.1);
        break;
      case "freeze":
        hero(300,206+bob*(1-p),1.37);
        if(p>0) box(165,313-265*p,270,265*p,"#85faffbb",14);
        for(let i=0;i<42;i++) dot(i*89%610,(i*73+t*70)%365,4,milk);
        break;
      case "balance":
        local(300,235,out.holding?0:Math.sin(t*5)*.3,()=>{
          box(-194,0,388,26,mint);
          hero(0,-55);
          poly(gold,-64,-126,-79,-189,-30,-157,0,-209,30,-157,79,-189,64,-126);
          dot(0,-154,10,pink,4);
        });
        poly(pink,230,327,300,259,370,327);
        break;
      case "beat": {
        const color=s.green?mint:gold;
        hero(300,157+bob,1.08);
        box(154,205,292,79,color,22);type(s.green?"FINISH!":"READY",300,246,44,ink);
        box(74,302,452,22,gold);box(232,302,294,22,mint);
        dot(74+452*phase,313,16,milk,5);
        break;
      }
      case "race":
        for(const y of [181,294]) box(-100,y,800,26,milk,0);
        for(let i=0;i<12;i++) box(494+(i%2)*16,119+i*16,16,16,ink,0,0);
        hero(85+p*412,140+bob,.78);
        type("🐌",85+412*Math.min(1,elapsed/game.seconds),251,86);
        break;
      case "charge":
        box(107,110,370,162,ink,25);
        box(476,155,28,70,milk);
        if(p) box(119,122,346*p,138,mint,14,0);
        hero(148+285*p,198+bob,.93);
        break;
    }
    if(!reduce && age<.55){
      for(let i=0;i<26;i++){
        const angle=i*2.4, radius=93+age*(210+i*12);
        local(300+Math.cos(angle)*radius,175+Math.sin(angle)*radius+age*age*220,angle+age*6,
          ()=>box(-6,-10,12,20,[mint,pink,gold,blue][i%4],2,2));
      }
    }
  };
}
