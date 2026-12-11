import { box, ground, mix, oval, phase, person, polygon, stroke, trailer, vehicle } from './home-harbor-yard-art.js';
import { curve, feather, heading, windowed } from './home-harbor-scene-art.js';

const steel = ['#7c8781','#576863','#adb09f'];
const wood = ['#938168','#716854','#b5a485'];
const boothGlass = ['#6e8588','#485e64','#a0aaa0'];
const step = (p, a = .1, b = .9) => phase(p,a,b);
const walk = (ctx,x,y,p,extra={}) => person(ctx,x,y,{size:1.07,walk:Math.sin(p*39),...extra});

function articulatedTruck(ctx,p) {
  const t=step(p), lead=[64+15*t,872-19*t*t], back=step(t,.15,.99);
  const tail=[46+22*back,872-13*back*back];
  const cabYaw=heading(15,-38*t), tailYaw=heading(22,-26*back);
  const cab=vehicle(ctx,...lead,cabYaw,'tractor',{scale:.95});
  const bed=trailer(ctx,...tail,tailYaw,.95);
  stroke(ctx,[bed(8.6,0,1.94),cab(-3.1,0,1.9)],'#667370',1.07);
  box(ctx,bed,-8.2,6.8,4.8,2.42,4.27,wood);
}

function openHood(ctx,p) {
  const x=60,y=896, t=windowed(p,.13,.93,.24), pr=vehicle(ctx,x,y,-.27,'van',{scale:1.35});
  const left=pr(4.25,-2.15,2.24),right=pr(4.25,2.15,2.24);
  polygon(ctx,[left,right,pr(6.63-2*t,2.1,2.25+3.8*t),pr(6.63-2*t,-2.1,2.25+3.8*t)],'#9da798');
  if(t>.2) stroke(ctx,[pr(5.85,1.7,2.15),pr(5.22,1.65,2.24+3.44*t)],'#677773',.57);
  walk(ctx,x+11-.75*t,y+.8+1.3*t,p,{face:-1,arm:.65+.2*t,walk:0,size:1.05-.13*t});
}

function bike(ctx,x,y,yaw=0,scale=1) {
  const pr=ground(x,y,yaw,scale);
  for(const d of [-3.9,3.9]) {
    const ring=Array.from({length:13},(_,i)=>pr(d+1.67*Math.cos(i*Math.PI/6),0,1.65+1.65*Math.sin(i*Math.PI/6)));
    stroke(ctx,ring,'#56645e',.60*scale);
    oval(ctx,...pr(d,0,1.67),.38,.31,'#a3a79a');
  }
  stroke(ctx,[pr(-3.9,0,1.65),pr(-1.2,0,3.65),pr(1.2,0,1.72),pr(2.4,0,3.63),pr(-1.2,0,3.65),pr(-.8,0,4.6)],'#9c9c84',.74*scale);
  stroke(ctx,[pr(3.9,0,1.65),pr(2.4,0,3.63),pr(2.7,0,5.02),pr(3.35,1.1,4.91)],'#8d978c',.63*scale);
  return pr;
}

function visor(ctx,p) {
  const depart=step(p,.56,.98), lower=step(p,.16,.52), x=67+29*depart, y=926-8*depart;
  const pr=bike(ctx,x,y,-.32,1.12);
  box(ctx,pr,-2.8,2.7,2.1,1.4,2.63,steel);
  person(ctx,x-1,y-1.4,{size:1.14,arm:.68-.48*lower,hat:'#6e8486'});
  oval(ctx,x-.4,y-7.65,.8,.18+.39*lower,'#98aeb0',-.16);
  stroke(ctx,[[x-1.25,y-7.66-.44*lower],[x+.18,y-7.37+.2*lower]],'#a8b9b4',.42);
}

function tireWash(ctx,p) {
  const x=68,y=851, t=step(p), vx=x-15+30*t, vy=y-3*t;
  const pr=ground(x,y,-.14);
  box(ctx,pr,-5,5,7,.05,.29,steel);
  vehicle(ctx,vx,vy,-.14,'van',{scale:1.13});
  for(const d of [-3.75,3.75]) {
    const [u,v]=pr(.2,d,1.55);
    oval(ctx,u,v,1.73,1.78,'#667e78');
    for(let i=0;i<5;i++) {
      const a=p*46+i*1.256;
      stroke(ctx,[[u,v],[u+1.65*Math.cos(a),v+1.64*Math.sin(a)]],'#a2a995',.51);
    }
    const flow=windowed(p,.26,.73,.11);
    for(let i=0;i<5;i++) {
      const q=(p*4.6+i*.218)%1;
      feather(ctx,u+5*(i%3-1)*q,v+1.9-2.7*Math.sin(q*Math.PI),.68,.55,'181,204,190',flow*.78*(1-q));
    }
  }
}

function unloadLadder(ctx,p) {
  const x=74,y=838, carry=step(p,.18,.67), lowerA=step(p,.39,.78), lowerB=step(p,.61,.92);
  const pr=vehicle(ctx,x,y,-.25,'van',{scale:1.13});
  const a=pr(-8,carry*7,5.35-4.9*lowerA), b=pr(6,carry*7,5.35-4.9*lowerB);
  for(const d of [-.6,.6]) stroke(ctx,[[a[0],a[1]+d],[b[0],b[1]+d]],'#aeb0a1',.64);
  for(let i=1;i<=8;i++) {
    const u=i/9, sx=mix(a[0],b[0],u),sy=mix(a[1],b[1],u);
    stroke(ctx,[[sx,sy-.68],[sx,sy+.68]],'#829083',.5);
  }
  walk(ctx,a[0]-1,y+carry*5,.5,{face:1,arm:.8-.65*lowerA});
  walk(ctx,b[0]+1,y+carry*3,.7,{face:-1,arm:.84-.68*lowerB});
}

function inflateTire(ctx,p) {
  const x=76,y=835, pr=bike(ctx,x,y,-.12,1.12), fill=step(p,.18,.86), strokeDown=Math.sin(p*42)*windowed(p,.14,.89,.15);
  const [a,b]=pr(3.9,0,1.58);
  oval(ctx,a,b+.35,1.65,1.14+.42*fill,'#859080');
  curve(ctx,[a+1.3,b+.9],[x+9,y+3],[x+9,y+.57],'#636e63',.75);
  stroke(ctx,[[x+9,y+.57],[x+9,y-5+strokeDown*1.25]],'#99a294',.76);
  stroke(ctx,[[x+7.8,y-5+strokeDown*1.25],[x+10.2,y-5+strokeDown*1.25]],'#a6ada0',.69);
  walk(ctx,x+11,y+1,p,{walk:0,face:-1,arm:.58+strokeDown*.25});
}

function doorBell(ctx,p) {
  const x=81,y=567, open=windowed(p,.08,.98,.33), swing=Math.sin(p*38)*windowed(p,.14,.88,.18);
  polygon(ctx,[[x-4,y],[x+5,y-1.2],[x+5,y-11.2],[x-4,y-10]],'#526663');
  polygon(ctx,[[x-4,y],[x+5-7.8*open,y-1.2+.8*open],
    [x+5-7.8*open,y-11.2+.9*open],[x-4,y-10]],'#8b968a');
  stroke(ctx,[[x+2,y-12],[x+2+2.1*swing,y-9.45]],'#a9a38a',.54);
  oval(ctx,x+2+2.1*swing,y-9.2,1.2,.87,'#ad986e',swing*.32);
  walk(ctx,x+7-7.5*step(p,.36,.68),y+.5,p,{face:-1,arm:.64});
}

function bulletin(ctx,p) {
  const x=65,y=779, swap=step(p,.29,.7), curl=step(p,.08,.37), pos=step(p,.49,.85);
  polygon(ctx,[[x-7,y],[x+6,y-1],[x+6,y-10],[x-7,y-9]],'#657e7b');
  polygon(ctx,[[x-4,y-8],[x+3,y-8.5],[x+3-2*curl,y-2-3*curl],[x-4,y-1.6-4*curl]],'#b6b19b');
  if(swap>.02) polygon(ctx,[[x-4+8*(1-pos),y-8],[x+3+6*(1-pos),y-8.3],
    [x+3+6*(1-pos),y-2],[x-4+8*(1-pos),y-1.5]],'#d1c5a5');
  const arm=p>.77?.6+.31*Math.sin(p*45):.62;
  walk(ctx,x+6,y+3,p,{walk:0,face:-1,arm});
}

function radioCradle(ctx,p) {
  const x=94,y=783, seat=step(p,.22,.72), pr=ground(x,y,-.22);
  box(ctx,pr,-5,5,4,.19,4,wood);
  box(ctx,pr,-2.45,2.2,2.7,4,4.79,steel);
  box(ctx,pr,-1.75,.47,1.72,4.25+4* (1-seat),7.68+4*(1-seat),['#566a67','#465c5d','#7c8a81']);
  stroke(ctx,[pr(-1,0,7.65+4*(1-seat)),pr(-1.1,0,9.1+4*(1-seat))],'#65766d',.43);
  feather(ctx,...pr(1.6,1.28,4.65),1.23,.65,'163,200,163',step(p,.70,.85)*.8);
  walk(ctx,x+4.8,y+2.2,p,{face:-1,walk:0,arm:1-.46*seat});
}

function slidingRack(ctx,p) {
  const x=67,y=767, slide=step(p,.15,.78), px=x+10+12*slide,py=y-4.9*slide;
  const pr=ground(px,py,-.22);
  stroke(ctx,[[x,y],[x+29,y-7]],'#899284',1.1);
  for(const u of [-4,-1.5,1,3.5]) {
    curve(ctx,pr(u,-1,.4),pr(u,-1,4.9),pr(u,2,.4),'#a0a693',.78);
  }
  const catchDrop=step(p,.77,.91);
  stroke(ctx,[[x+23,y-6.5],[x+24,y-6.5+2.4*catchDrop]],'#a28d70',.8);
  walk(ctx,px-5,py+2,p,{arm:.75,walk:Math.sin(p*38)*(1-slide)});
}

function hillCover(ctx,p) {
  const t=step(p,.05,.95), x=53+34*t, y=751-23*t, yaw=heading(34,-23);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(38,757);ctx.lineTo(73,734);ctx.lineTo(79,734);
  ctx.lineTo(91,744);ctx.lineTo(68,761);ctx.lineTo(39,771);ctx.closePath();ctx.clip();
  vehicle(ctx,x,y,yaw,'van',{scale:1.09});
  ctx.restore();
}

function basketBump(ctx,p) {
  const x=60+37*p,y=876-11*p, t=windowed(p,.34,.63,.12), bag=windowed(p,.41,.74,.13);
  const bump=[75,872];
  stroke(ctx,[[bump[0]-3,bump[1]-1],[bump[0]+3,bump[1]+.2]],'#a5a695',.73);
  const pr=bike(ctx,x,y-t*.77,-.4-.08*t,1.11);
  person(ctx,x-1,y-1.9,{size:1.02,arm:.54,walk:Math.sin(p*48)*.42});
  box(ctx,pr,2.9,5,2.15,3.35,4.78,wood);
  oval(ctx,...pr(4.25,0,4.67+bag*1.71),1.17,.67,'#9aa08a',bag*.39);
}

function paintStencil(ctx,p) {
  const x=71,y=854, align=step(p,.53,.93), lift=windowed(p,.22,.85,.19), mark=step(p,.26,.45);
  const pr=ground(x,y,-.24);
  ctx.save();ctx.globalAlpha*=mark;
  for(const shift of [0,4]) stroke(ctx,[pr(-3,shift,.10),pr(3,shift,.10)],'#c8c8ab',.73);
  ctx.restore();
  const height=lift*2.25, shift=align*7;
  stroke(ctx,[pr(-4,shift,height),pr(4,shift,height),pr(4,shift+3,height),pr(-4,shift+3,height),pr(-4,shift,height)],'#a59a78',.85);
  walk(ctx,x-4,y+2+6*align,p,{arm:.8,walk:Math.sin(p*30)*lift});
}

function risingBollard(ctx,p) {
  const x=73,y=845, travel=step(p,.34,.79), up=1-windowed(p,.08,.92,.23);
  oval(ctx,x,y,2.45,1.16,'#7a847a',-.26);
  vehicle(ctx,x-15+27*travel,y+3-8*travel,-.33,'van',{scale:1.06});
  if(up>.04) {
    stroke(ctx,[[x,y],[x,y-6.1*up]],'#959f90',1.7);
    oval(ctx,x,y-6.1*up,.95,.68,'#c1baa1');
    stroke(ctx,[[x-.63,y-4.43*up],[x+.63,y-4.43*up]],'#be9870',.59);
  }
}

function frostedGlass(ctx,p) {
  const x=94,y=703, frost=step(p,.22,.83), move=step(p,.16,.72);
  const points=[[x-4,y-1],[x+6,y-2],[x+6,y-9],[x-4,y-8]];
  polygon(ctx,points,'#62777b');
  ctx.save();
  polygon(ctx,points,'#647a7c');ctx.clip();
  ctx.globalAlpha*=1-frost*.92;
  walk(ctx,x-4+10*move,y,p,{size:.9,coat:'#4f666b'});
  ctx.restore();
  polygon(ctx,points,'rgba(170,192,185,'+(frost*.76)+')');
  stroke(ctx,[[x+1,y-8.5],[x+1,y-1.5]],'#9fa99a',.69);
}

function lunchbox(ctx,p) {
  const x=66,y=883, pr=ground(x,y,-.1), open=step(p,.13,.61), set=step(p,.53,.87);
  box(ctx,pr,-5,5,5,.07,3.64,wood);
  box(ctx,pr,-2.7,2.7,3.28,3.64,4.52,steel);
  for (const s of [-1,1]) {
    polygon(ctx,[pr(-2.7,s*1.62,4.5),pr(2.7,s*1.62,4.5),pr(2.7,s*(-1+4.3*open),4.47+1.19*Math.sin(open*Math.PI)),
      pr(-2.7,s*(-1+4.3*open),4.47+1.19*Math.sin(open*Math.PI))],'#a9ac98');
  }
  if(open>.21) oval(ctx,...pr(-.5+4.5*set,.4,4.4+1.1*Math.sin(set*Math.PI)),1.12,.6,'#b8a784');
  walk(ctx,x+6,y+2.5,p,{walk:0,face:-1,arm:.49+.36*open});
}

function lanyard(ctx,p) {
  const start=step(p,.05,.51), x=66+19*start,y=909-7*start, settle=windowed(p,.42,.95,.16);
  walk(ctx,x,y,p,{walk:(1-start)*Math.sin(p*53)});
  const swing=Math.sin((p-.4)*29)*settle,x2=x+.76+1.63*swing,y2=y-2.61-.7*Math.abs(swing);
  curve(ctx,[x+.2,y-4.45],[x+.65+.92*swing,y-3.28],[x2,y2],'#b1a888',.49);
  polygon(ctx,[[x2-.79,y2-.55],[x2+.68,y2-.48],[x2+.61,y2+.62],[x2-.72,y2+.57]],'#c8c6ad');
}

function vendingCup(ctx,p) {
  const x=56,y=778, fall=step(p,.15,.41), take=step(p,.62,.91), reach=windowed(p,.43,.95,.2);
  const pr=ground(x,y,-.15);
  box(ctx,pr,-3.4,3.4,3.58,.08,7.95,boothGlass);
  polygon(ctx,[[x-2.6,y-1.45],[x+2.5,y-1.62],[x+2.5,y-5],[x-2.6,y-4.8]],'#485e60');
  const cupX=x+6* take, cupY=y-5.85+3.4*fall-.68*take;
  polygon(ctx,[[cupX-1.07,cupY-1.1],[cupX+1,cupY-1.12],[cupX+.65,cupY+.53],[cupX-.65,cupY+.6]],'#c7bb9f');
  walk(ctx,x+7,y+2,p,{walk:0,face:-1,arm:.44+reach*.46});
  if(reach>.1) stroke(ctx,[[x+4,y-2.45],[cupX+.85,cupY-.4]],'#a79e82',.54);
}

function gravelDust(ctx,p) {
  const x=61,y=921, t=step(p,.02,.97), vx=x+26*t, vy=y-8*t, yaw=heading(26,-8);
  const pr=ground(x+15,y-4.7,yaw);
  polygon(ctx,[pr(0,-4,0),pr(15,-4,0),pr(15,4,0),pr(0,4,0)],'rgba(177,156,124,.27)');
  const car=vehicle(ctx,vx,vy,yaw,'van',{scale:1.13});
  for(const wheel of [3.8,-3.8]) {
    const grit=step(t,wheel>0?.39:.65,wheel>0?.52:.73);
    const [cx,cy]=car(wheel,1.95,.30);
    for(let i=0;i<7;i++) {
      const age=(p*4+i*.196)%1;
      feather(ctx,cx-age*(5+i*.5),cy+age*(i%3-.9),.66+age, .65+age*.32,'187,162,118',.46*grit*(1-age));
    }
  }
}

function washbasin(ctx,p) {
  const x=65,y=796, pr=ground(x,y,-.15), flow=1-step(p,.33,.50), shake=windowed(p,.46,.82,.14), exit=step(p,.76,.98);
  for(const d of [-2.4,2.4])stroke(ctx,[pr(d,.2,.1),pr(d,.2,4)],'#83968b',.69);
  oval(ctx,x,y-3.7,4.6,1.85,'#a6afa0');
  oval(ctx,x,y-4,3.95,1.33,'#758c87');
  stroke(ctx,[[x-2.5,y-4.9],[x-2.5,y-7],[x+.7,y-7],[x+.7,y-6.1]],'#bcc2af',.63);
  if(flow>0) stroke(ctx,[[x+.7,y-5.85],[x+.45,y-4.10]],'rgba(181,214,205,'+(flow*.76)+')',.62);
  const a=Math.sin(p*62)*shake;
  walk(ctx,x+6+8*exit,y+2-1.2*exit,p,{face:exit>.25?1:-1,walk:Math.sin(p*36)*exit,arm:.78+.18*a});
  for(let i=0;i<6;i++) {
    const q=(p*6+i*.158)%1;
    feather(ctx,x+2+q*(i%3-1)*2.6,y-4+3.7*q*q,.51,.43,'183,209,197',shake*(1-q)*.69);
  }
}

export const streetsideScenes = [
  ['articulated-truck',8.5,articulatedTruck],['open-hood',7.9,openHood],['helmet-visor',7.6,visor],
  ['wheel-wash',8.5,tireWash],['unload-ladder',8.1,unloadLadder],['inflate-tire',7.5,inflateTire],['door-bell',7.8,doorBell],
  ['bulletin-swap',8.3,bulletin],['radio-cradle',7.4,radioCradle],['sliding-bike-rack',7.3,slidingRack],
  ['hill-cover',8,hillCover],['basket-bump',7.5,basketBump],['paint-stencil',7.8,paintStencil],
  ['rising-bollard',8.3,risingBollard],['frosted-booth',8,frostedGlass,'dusk'],['lunchbox',7.6,lunchbox],
  ['lanyard-swing',7.4,lanyard],['vending-cup',7.8,vendingCup],['gravel-dust',8.2,gravelDust],['washbasin',7.7,washbasin],
].map(([id,duration,draw,condition])=>({id,duration,draw,condition}));
