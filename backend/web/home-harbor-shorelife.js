import { mix, oval, person, phase, polygon, stroke } from './home-harbor-yard-art.js';
import { bird, curve, feather, ripple, windowed } from './home-harbor-scene-art.js';

const glint = '198,214,196';
const edge = '#879386';
const leaf = '#a29269';
const featherColor='#c1c3ae';
function drop(ctx,x,y,p,size=.68,opacity=.7) {
  feather(ctx,x,y,size,size*1.36,'184,210,201',opacity*(.62+.38*(1-p)));
}
function birdOnFoot(ctx,x,y,angle,face=1,size=1) {
  ctx.save();ctx.translate(x,y);ctx.scale(face*size,size);
  oval(ctx,0,.43,2.12,.66,'#3f5b574a');
  stroke(ctx,[[-.7,0],[-.6,-1.35]],'#a69677',.51);
  stroke(ctx,[[.56,0],[.37,-1.32]],'#a69677',.5);
  oval(ctx,0,-2.1,1.93,1.04,featherColor,-.12);
  curve(ctx,[.15,-2.1],[1.75,-4.28+2.8*angle],[2.15,-3.07+2.51*angle],'#c8cbb7',1.06);
  oval(ctx,2.16,-3.05+2.51*angle,.68,.55,'#d1ccac');
  stroke(ctx,[[2.55,-2.99+2.52*angle],[3.4,-2.79+2.73*angle]],'#a69371',.5);
  ctx.restore();
}

function leafDrain(ctx,p) {
  const x=83,y=850, clear=phase(p,.45,.64), reduce=phase(p,.54,.95);
  const wet=ctx.createRadialGradient(x,y,1,x,y,14);
  wet.addColorStop(0,'#5b767959');wet.addColorStop(.7,'#8299916d');wet.addColorStop(1,'#6b827200');
  oval(ctx,x+4*reduce,y,13-8.5*reduce,4.3-2.5*reduce,wet,-.18);
  for(let i=0;i<5;i++)stroke(ctx,[[x+4+i*.7,y-1.1],[x+4+i*.7,y+.5]],'#606e65',.49);
  const turn=phase(p,.17,.57)*Math.PI, px=x+4.8-4.2*Math.cos(turn)+4.6*clear,py=y-1.4*Math.sin(turn)+1.15*clear;
  if(clear<.99) oval(ctx,px,py,1.36,.66,leaf,turn);
  ripple(ctx,x+3,y,(p*2)%1,9,.69*(1-reduce));
}

function pierSunlight(ctx,p) {
  const t=phase(p,.10,.88), x=91+44*t, spread=11+11*t, alpha=windowed(p,.08,.91,.18);
  // The roof cut-out keeps the same strip off the recessed entrance.
  ctx.save();
  ctx.beginPath();ctx.moveTo(72,456);ctx.lineTo(137,446);ctx.lineTo(140,457);
  ctx.lineTo(125,457);ctx.lineTo(125,467);ctx.lineTo(138,465);
  ctx.lineTo(144,492);ctx.lineTo(103,505);ctx.lineTo(82,481);ctx.closePath();ctx.clip();
  const beam=ctx.createLinearGradient(x-spread,465,x+spread,489);
  beam.addColorStop(0,'#ecd2a200');beam.addColorStop(.53,'rgba(240,215,166,'+(.43*alpha)+')');
  beam.addColorStop(1,'#f1d9aa00');
  polygon(ctx,[[x-spread,456],[x+4,448],[x+spread,504],[x-5,509]],beam);
  ctx.restore();
}

function hail(ctx,p) {
  for(let i=0;i<24;i++){
    const q=(p*4+i*.223)%1,sx=68+(i*49%40),sy=840+(i*33%38);
    const wet=i%5===0, hung=q<.46?Math.max(0,17-39*q):wet?0:7*Math.abs(Math.sin((q-.46)*15))*(1-q);
    const light=windowed(q,.06,.92,.2)*(wet?.55:.93);
    feather(ctx,sx+(q-.4)*3,sy-hung,.94,.81,'205,220,206',light);
  }
}

function windSheet(ctx,p,env) {
  const x=74,y=780,push=windowed(p,.13,.9,.25), bow=push*(1.55+1.06*Math.sin(env.time*6.2));
  const points=Array.from({length:15},(_,i)=>{
    const q=i/14;
    return [x-8+16*q,y+Math.sin(Math.PI*q)*bow];
  });
  polygon(ctx,[...points,...points.map(([u,v])=>[u,v-5.2]).reverse()],'#86978e');
  stroke(ctx,points.map(([a,b])=>[a,b-4.96]),'#b4bdb0',.72);
  for(const d of [-7.8,7.8]) oval(ctx,x+d,y-3.3,.66,.76,'#6c7f75');
}

function seaLion(ctx,p) {
  const x=153+15*phase(p,.31,.87),y=892, up=windowed(p,.13,.89,.27), tilt=phase(p,.43,.67);
  ctx.save();ctx.beginPath();ctx.rect(x-12,y-9,24,10);ctx.clip();
  oval(ctx,x,y-.7-3.3*up,5.4,2.5,'#596f6d',-.16);
  oval(ctx,x+2.13+1.1*tilt,y-.3-5.5*up,2.2,2.2,'#6f8274',.16);
  oval(ctx,x+3.8+1.1*tilt,y-.24-5.3*up,1.2,.7,'#7d8d7c');
  ctx.restore();
  ripple(ctx,x,y+2,(p*2.5)%1,13,.58*up);
}

function nestingSwallow(ctx,p,env) {
  const u=phase(p,.05,.54), out=phase(p,.60,.96), x=109-23*u-33*out, y=679-19*u-11*out;
  curve(ctx,[83,661],[86,659],[91,660],'#8e826d',1.35);
  const wing=Math.sin(env.time*16)* (1-windowed(p,.42,.67,.13));
  bird(ctx,x,y,.74,wing,-1);
  if(p<.55) stroke(ctx,[[x-2,y+.34],[x-5.8,y+1.7]],'#b2a17f',.58);
}

function sparrowSeeds(ctx,p,env) {
  for(let i=0;i<12;i++)oval(ctx,72+(i*7%17),902+(i*3%7),.48,.31,'#baa27d');
  for(let i=0;i<2;i++) {
    const t=(p+i*.45)%1, x=73+11*t+i*2.7, y=903+i*2.1+Math.sin(t*9);
    const peck=(.5+.5*Math.cos(env.time*7+i*2))*windowed(t,.19,.86,.22);
    birdOnFoot(ctx,x,y,peck,i?1:-1,.88);
  }
}

function windHover(ctx,p,env) {
  const pause=windowed(p,.12,.77,.26), x=203+97*p-45*pause, y=327-15*p+.91*Math.sin(env.time*2);
  feather(ctx,x,y+6,6,1.4,'33,57,64',.28*pause);
  bird(ctx,x,y,1.28,.83*pause+(1-pause)*Math.sin(env.time*12),1);
}

function buoyBird(ctx,p,env) {
  const x=193,y=693, land=phase(p,.14,.46), balance=phase(p,.45,.80);
  const angle=(land-balance)*Math.sin(env.time*5)*.54+(land-balance)*.29;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  oval(ctx,0,0,4.8,2.45,'#a6906d');
  oval(ctx,0,-.59,3.5,1.28,'#bfab84');
  stroke(ctx,[[0,-.75],[0,-4.25]],'#788e87',.96);
  ctx.restore();
  birdOnFoot(ctx,x-10*(1-land),y-10*(1-land)-3.6,-.38+.29*balance,1,.94);
  ripple(ctx,x,y+1,(p*2.3)%1,12,.63*land);
}

function mergingDrops(ctx,p) {
  const x=96,y=706, merge=phase(p,.15,.62), drain=phase(p,.56,.94), together=phase(p,.52,.70);
  polygon(ctx,[[x-5,y-10],[x+5,y-11],[x+5,y+4],[x-5,y+4]],'#5d787755');
  curve(ctx,[x-1,y-8],[x+.28,y-4.6],[x-.1,y+1+3*drain],'#91aea376',.68);
  drop(ctx,x-.29,y-7+7.9*merge,p,.95*(1-together)+.12,.77*(1-together));
  drop(ctx,x+.14,y+3.1*drain,p,1.07+.64*together,.89);
}

function saltLine(ctx,p) {
  const x=116,y=935, dry=phase(p,.26,.85);
  curve(ctx,[x-7,y+7],[x+1,y],[x+4,y-11],'rgba(74,95,86,'+(.54*(1-dry))+')',2.8);
  for(let i=0;i<15;i++) {
    const t=i/14, fade=phase(dry,t*.58,t*.58+.38);
    oval(ctx,x-7+11*t+.81*Math.sin(i*5),y+6-17*t,.73,.48,'rgba(220,215,178,'+(.83*fade)+')',-.15);
  }
}

function coldBreath(ctx,p,env) {
  const x=75,y=831, stand=phase(p,.06,.37), t=windowed(p,.31,.85,.21);
  person(ctx,x-10+10*stand,y,{size:1.27,walk:(1-stand)*Math.sin(env.time*9),coat:'#929580'});
  for(let i=0;i<7;i++) {
    const q=(p*4+i*.145)%1;
    feather(ctx,x+2+q*(7+8*env.wind),y-6.7-q*2.1,1.1+q*3.9,.85+q*1.13,glint,.66*t*(1-q));
  }
}

function wetReflectors(ctx,p) {
  const x=116,y=851, a=phase(p,.07,.95);
  for(let i=0;i<10;i++) {
    const q=i/9, gain=Math.max(0,1-Math.abs(a-q)*5);
    const px=x-8*q,py=y+44*q;
    stroke(ctx,[[px-1.75,py+.24],[px,py-.4]],'#879f8c',.82);
    feather(ctx,px-.55,py,1.85,.8,'231,222,174',gain*.95);
  }
}

function octopus(ctx,p) {
  const x=151,y=938, reach=windowed(p,.16,.91,.27);
  feather(ctx,x-4,y-3,9,3.35,'47,60,59',.53);
  const points=Array.from({length:17},(_,i)=>{
    const u=i/16;
    return [x+u*19*reach,y+4*u+2.8*Math.sin(u*7-p*8)*u*reach];
  });
  for(let i=1;i<points.length;i++) {
    const [a,b]=points[i],t=i/points.length;
    stroke(ctx,[points[i-1],[a,b]],'#8c806d',2.5*(1-t)+.45);
    if(i%2===0) oval(ctx,a,b+.53,.54,.34,'#b7ab8b');
  }
  ripple(ctx,x+12*reach,y+4,p,14,.5);
}

function fishHandoff(ctx,p,env) {
  const a=phase(p,.10,.48), leave=phase(p,.54,.92), x=174-16*a+29*leave, y=568-10*(1-a)-11*leave;
  birdOnFoot(ctx,154,y+3-.5*leave,-.33-.15*a,1,1.15);
  bird(ctx,x,y,1.08,Math.sin(env.time*13)*(1-windowed(p,.37,.64,.13)),p<.52?-1:1);
  const fx=p<.51?x-2.1:157,fy=p<.51?y+1:y+.82+11*leave;
  oval(ctx,fx,fy,1.73,.52,'#899f98',-.37);
}

function gullShell(ctx,p,env) {
  const fly=phase(p,.10,.42), land=phase(p,.58,.91), fall=phase(p,.30,.57), x=232-45*fly-14*land,y=548-17*fly+28*land;
  bird(ctx,x,y,1.15,Math.sin(env.time*13)*(1-land*.84),-1);
  const sx=p<.30?x-2:190-15*fall,sy=p<.30?y+1:535+26*fall-2.8*Math.sin(land*Math.PI);
  oval(ctx,sx,sy,1.16,.78,'#c4b597',-.38);
  if(p>.52) feather(ctx,sx+1,sy+.66,1.8,.48,'58,77,68',.54);
}

function leashedDog(ctx,p,env) {
  const x=62,y=911,u=phase(p,.06,.91), sniff=windowed(p,.29,.74,.15), dx=x+11+29*u-7.5*sniff,dy=y-6*u+1.9;
  const human=[x+28*u,y-6*u];
  person(ctx,...human,{size:1.12,walk:Math.sin(env.time*8)*(1-sniff*.72),arm:.38,coat:'#8e9181'});
  oval(ctx,dx,dy+.16,3.4,.69,'#48575586');
  oval(ctx,dx,dy-1.6,2.53,1.03,'#a18d70');
  oval(ctx,dx+2.64,dy-2.05+1.25*sniff,1.09,.71,'#ac9d7b');
  curve(ctx,[dx-2.2,dy-1.62],[dx-3.4,dy-3], [dx-4,dy-2.8+Math.sin(p*23)*.5],'#9b8567',.57);
  for(let i=0;i<3;i++) stroke(ctx,[[dx-1.4+i*1.35,dy-1.65],[dx-1.7+i*1.3+Math.sin(p*35+i)*.42,dy-.1]],'#806e57',.46);
  curve(ctx,[human[0]+1.4,human[1]-4],[mix(human[0],dx,.63),dy-2.4],[dx+1.7,dy-1.97],'#aaa58d',.53);
}

function meltingRail(ctx,p) {
  const x=124,y=809, melt=phase(p,.13,.86);
  stroke(ctx,[[x-8,y+2],[x+4,y-15]],edge,.95);
  for(let i=0;i<15;i++) {
    const f=i/14,left=1-phase(melt,f*.79,f*.79+.21);
    if(left>.01) stroke(ctx,[[x-8+12*f,y+1.5-17*f],[x-7.4+12*f,y+.7-17*f]],'rgba(217,226,210,'+left*.91+')',.67);
    if(left<.4) drop(ctx,x-8+12*f,y+2-17*f+2*((p*5+i*.47)%1),p,.46,.49);
  }
}

function wetPilings(ctx,p) {
  const x=146,y=781, wet=phase(p,.1,.89);
  for(let i=0;i<4;i++) {
    const a=x-3*i,b=y+12*i, depth=2+wet*7+Math.sin(p*19+i)*.55;
    stroke(ctx,[[a,b],[a-1.25,b-11]],'#8f8c73',2.18);
    stroke(ctx,[[a,b],[a-.22-wet*.8,b-depth]],'#586e64',2.15);
    for(let mark=1;mark<4;mark++) stroke(ctx,[[a+.4,b-mark*2.1],[a+.2,b-mark*2.1-1.2]],'#b5a88a76',.44);
    ripple(ctx,a,b,(p*2+i*.11)%1,7,.47);
  }
}

function shallowRay(ctx,p,env) {
  const x=167+119*p,y=759+15*p, fade=windowed(p,.09,.95,.21);
  const flap=Math.sin(env.time*4.4);
  ctx.save();ctx.globalAlpha*=fade*.70;
  const points=[[x+6,y-1],[x,y-3.3],[x-5,y-7-2.1*flap],[x-6,y-2],[x-6,y+3],[x-3,y+6+2*flap],[x+1,y+2.4]];
  polygon(ctx,points,'#34555d');curve(ctx,[x-6,y],[x-12,y+1+flap],[x-16,y+2.5-flap],'#395e64',.71);
  ctx.restore();
}

export const shorelifeScenes = [
  ['leaf-drain',8.2,leafDrain,'afterRain'], ['pier-sunlight',8.2,pierSunlight,'daylight'],
  ['hail-skips',7.3,hail,'rain'], ['wind-sheet',7.6,windSheet], ['sea-lion',8.1,seaLion], ['nesting-swallow',8.3,nestingSwallow],
  ['sparrow-seeds',8,sparrowSeeds], ['wind-hover',7.9,windHover], ['buoy-bird',8.1,buoyBird],
  ['merging-drops',7.6,mergingDrops,'rain'], ['salt-line',8.5,saltLine,'afterRain'], ['cold-breath',7.5,coldBreath],
  ['wet-reflectors',7.8,wetReflectors,'afterRain'], ['octopus-arm',8.2,octopus], ['fish-handoff',8.4,fishHandoff],
  ['gull-shell',8.5,gullShell], ['leashed-dog',8.1,leashedDog], ['melting-rail',7.9,meltingRail,'daylight'],
  ['wet-pilings',8,wetPilings], ['shallow-ray',8.1,shallowRay],
].map(([id,duration,draw,condition])=>({id,duration,draw,condition}));
