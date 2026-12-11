import { box, ground, mix, oval, pallet, person, phase, polygon, stroke, vehicle } from './home-harbor-yard-art.js';
import { curve, feather, gait, heading, ripple, windowed } from './home-harbor-scene-art.js';

const timber=['#a58f72','#7b6956','#c1ae96'];
const iron=['#84918a','#576865','#acb2a4'];
const rust=['#a7795e','#7b6254','#b78d70'];
const rubber=['#657776','#465c59','#89968b'];
const action=(id,duration,draw,options={})=>({id,duration,draw,...options});
const stride=(ctx,x,y,env,options={})=>{
  const {moving=false,...pose}=options;
  person(ctx,x,y,{size:.98,walk:gait(env.time,moving),...pose});
};
const crate=(ctx,pr,a=0,b=0,h=0)=>box(ctx,pr,a-2.6,a+2.6,3.9,h,h+2.48,timber,b);
const onset=(p)=>phase(p,.04,.96);

function extendSpreader(ctx,p){
  const x=246,y=353, open=phase(p,.11,.55),lift=phase(p,.72,.97);
  const pr=ground(x,y-8*lift,-.09),d=3.5+7*open;
  box(ctx,pr,-9.6,9.6,4.7,.02,3.45,rust);
  const bar=[pr(-d,-2.21,7.1),pr(d,-2.21,7.1),pr(d,2.25,7.1),pr(-d,2.25,7.1)];
  stroke(ctx,[...bar,bar[0]],'#979d89',1.05);
  for(const [i,at] of bar.entries()){
    oval(ctx,...at,.77,.57,'#b0a17f');
    if(i%2)stroke(ctx,[[238+12*i,318],at],'#6d827c',.56);
  }
}

function dockBumper(ctx,p,env){
  const x=82,y=839,slow=phase(p,.08,.61), tick=Math.max(0,p-.6);
  const flex=Math.sin(tick*43)*Math.exp(-tick*15);
  const end=[x-11,y-9], yaw=heading(11,9);
  const pr=vehicle(ctx,x+15-15*slow-.35*flex,y+13-13*slow+.44*flex,yaw,'truck',{scale:1.25});
  stroke(ctx,[[end[0]-7,end[1]+2],[end[0]+8,end[1]-1.4]],'#9da495',1.47);
  oval(ctx,end[0]+4,end[1]+.95,2.37-.72*Math.sin(Math.PI*slow*.6),1.18,'#556966',-.17);
  feather(ctx,...pr(-5,2.3,1.5),1.40,.73,'198,145,108',.42*slow);
}

function pryLid(ctx,p,env){
  const x=74,y=876,pr=ground(x,y,-.21,1.1),raise=phase(p,.17,.52), turn=phase(p,.52,.91);
  box(ctx,pr,-4.55,4.56,5.1,.03,3.75,timber);
  polygon(ctx,[pr(-4.36,-2.45,3.78),pr(4.42,-2.45,3.78),pr(4.42,2.44,3.78),pr(-4.36,2.44,3.78)],'#65726a');
  const cover=ground(x+6.4*turn,y-1.8*turn,-.21+.43*turn);
  polygon(ctx,[cover(-4.45,-2.65,3.81+3.03*raise),cover(4.6,-2.65,3.8+1.81*raise),
    cover(4.6,2.65,3.82+raise),cover(-4.45,2.65,3.85+2.41*raise)],'#b8a589');
  stride(ctx,x-6.2+2.65*turn,y+1.1,env,{arm:.59+.39*raise,face:1});
}

function cableRamp(ctx,p,env){
  const x=75,y=805, cover=phase(p,.10,.45), pass=phase(p,.62,.97);
  curve(ctx,[x-8,y+7.6],[x-.31,y+1],[x+8.22,y-6.4],'#7b8071',.76);
  polygon(ctx,[[x-7,y+4],[x+3,y-6],[x+3+4.8*cover,y-4.72],[x-7+4.8*cover,y+5.5]],'#797f70');
  stroke(ctx,[[x-6.73,y+3.65],[x+3.1,y-6.10]],'#ada787',.79);
  const cx=x-9+19.8*pass,cy=y-6.6+7.13*pass,pr=ground(cx,cy,.38);
  crate(ctx,pr,0,0,.71);
  for(const d of [-2.45,2.25])oval(ctx,...pr(d,2.13,.35+pass*.31),.72,.55,'#596d63');
  stride(ctx,x-8+17.2*pass,y+.65+5.3*pass,env,{moving:pass>0&&pass<1,arm:.61});
}

function tieLabel(ctx,p,env){
  const x=61,y=864,pr=ground(x,y,-.15), move=phase(p,.60,.98),fit=phase(p,.13,.62);
  const unit=ground(x+9*move,y-3*move,-.15);
  box(ctx,unit,-5.6,5.45,5.8,0,5.1,timber);
  const point=unit(3.65,2.91,4.44), wag=.40*Math.sin(env.time*6.1)*move;
  curve(ctx,[point[0]-.3,point[1]-.02],[point[0]+.7,point[1]+1.52], [point[0]+1.7*fit,point[1]+1.56+wag],'#a39774',.52);
  const tag=[point[0]+1.7*fit,point[1]+1.56+wag];
  polygon(ctx,[tag,[tag[0]+1.84,tag[1]+.19],[tag[0]+1.61,tag[1]+1.47],[tag[0]-.22,tag[1]+1.25]],'#cdbf98');
  stride(ctx,...pr(-6.23+9*move,3.53),env,{face:1,arm:.68,moving:move>0&&move<1});
}

function sortTotes(ctx,p,env){
  const x=83,y=793;
  for(let n=0;n<6;n++){
    const start=.07+n*.12,travel=phase(p,start,start+.23),side=n%2?1:-1;
    const place=ground(x+side*11*travel,y+side*2*travel,.15*side);
    crate(ctx,place,1.7*Math.cos(n*2),0, (2-n%3)*1.55*(1-travel)+.7*travel);
  }
  for(const side of [-1,1])stride(ctx,x+side*(8.7-2.1*Math.sin(p*34+side)),y+3.8,env,{face:-side,arm:.62,moving:true});
}

function levelDock(ctx,p,env){
  const x=62,y=830,approach=phase(p,.03,.43), bridge=phase(p,.47,.92);
  const yaw=heading(-5,-14);
  vehicle(ctx,x+7*(1-approach),y+17*(1-approach),yaw,'truck',{scale:1.31});
  const top=y-12,tip=top+7+4.3*bridge;
  polygon(ctx,[[x-6,top],[x+6.3,top-.67],[x+7.8,tip-1.37],[x-5.1,tip]],'#87978c');
  stroke(ctx,[[x-5.1,tip],[x+7.8,tip-1.37]],'#b8ba9f',1.0);
  for(let i=0;i<5;i++)stroke(ctx,[[x-4.4+i*2.4,top+.07],[x-4.18+i*2.4,tip-.50]],'#a3ab98',.41);
  stride(ctx,x-7.1,top+6.2,env,{arm:.51,face:1});
}

function fillSightglass(ctx,p,env){
  const x=87,y=854, rise=phase(p,.19,.84);
  const pr=ground(x,y,-.18,1.19);
  box(ctx,pr,-5.7,5.7,5.2,.03,5.8,iron);
  curve(ctx,[x-10,y+2],[x-4,y+.18],[x+.53,y-4.18],'#758a80',1.01);
  polygon(ctx,[[x+3.2,y-4.84],[x+4.61,y-4.88],[x+4.60,y+.43],[x+3.2,y+.51]],'#819a8e');
  stroke(ctx,[[x+3.87,y+.22],[x+3.86,y+.22-4.58*rise]],'#bac8a3',1.08);
  stride(ctx,x-7.73,y+3.54,env,{arm:.64,face:1});
}

function unpaperBox(ctx,p,env){
  const x=61,y=888,remove=phase(p,.13,.85),pr=ground(x,y,-.11,1.20);
  box(ctx,pr,-5.2,5.2,5.65,0,4.38,timber);
  if(remove<.999){
    const edge=mix(x-6.4,x+6.4,remove);
    polygon(ctx,[[edge,y-3.53],[x+7.28,y-4.20],[x+7.5,y+.27],[edge,y+1.20]],'#a5ad9a');
    curve(ctx,[edge,y-3.50],[edge+1.66,y-2.39],[edge,y+1.07],'#c6c8b0',.77);
  }
  stride(ctx,x-5.9+12.9*remove,y+2.85,env,{arm:.64,moving:remove>0&&remove<1});
}

function spreadSling(ctx,p,env){
  const x=222,y=352, unfold=phase(p,.10,.66), raise=phase(p,.75,.99);
  const pr=ground(x,y-6.6*raise,-.11), wide=2.0+5.6*unfold;
  const a=pr(-wide,-2.4,2.03),b=pr(wide,2.5,2.12);
  curve(ctx,[x,y-15.81-6.4*raise],[x-2.5,y-9-4.2*raise],a,'#9ea08c',.72);
  curve(ctx,[x,y-15.81-6.4*raise],[x+1.9,y-8-5.1*raise],b,'#a6ad98',.72);
  for(let i=0;i<6;i++){
    const f=i/5,u=mix(a[0],b[0],f),v=mix(a[1],b[1],f);
    curve(ctx,[u-.38,v],[u+1.,v+2.55*unfold],[u+1.64,v+1.5],'#a4a88d',.58);
  }
  if(unfold>.72)oval(ctx,x,y-2.2-6.6*raise,4.3,1.74,'#8e9181',-.11);
  stride(ctx,x-8.1,y+1.78,env,{arm:.66,moving:false});
}

function hillGap(ctx,p,env){
  const x=47+54*phase(p,.055,.98),y=425-113*phase(p,.055,.98);
  const truckX=48+32*phase(p,.11,.96),truckY=443-96*phase(p,.11,.96);
  vehicle(ctx,x,y,heading(53,-113),'van',{scale:.88});
  vehicle(ctx,truckX,truckY,heading(31,-96),'truck',{scale:1.04});
  feather(ctx,truckX,truckY+.01,4.5,1.2,'54,68,65',.27);
}

function flagSingleLane(ctx,p,env){
  const north=phase(p,.04,.46), south=phase(p,.52,.98);
  vehicle(ctx,64+16*north,837-29*north,heading(16,-29),'van',{scale:1.04});
  vehicle(ctx,89-16*south,801+27*south,heading(-16,27),'truck',{scale:1.09});
  const signal=phase(p,.39,.59),x=82,y=822.5;
  stride(ctx,x,y,env,{arm:.68,face:signal<.5?1:-1});
  const end=[x+3.30-6.7*signal,y-6.1-.65*Math.sin(signal*Math.PI)];
  stroke(ctx,[[x+1.2-2.4*signal,y-3.65],end],'#b7a88d',.74);
  feather(ctx,...end,2.55,1.43,'203,151,87',.59);
}

function coolTailpipe(ctx,p,env){
  const go=phase(p,.48,.98),x=62+17.3*go,y=890-25.9*go;
  const pr=vehicle(ctx,x,y,heading(17,-26),'truck',{scale:1.20});
  const [a,b]=pr(-6.2,-2.1,.55);
  for(let i=0;i<10;i++){
    const t=(env.time*.61+i*.13)%1;
    feather(ctx,a-t*(5+i*.36),b-t*2.2,2.18+t*3.03,.88+t*1.39,'179,194,187',.39*(1-t)*(1-go));
  }
}

function turnDetourSign(ctx,p,env){
  const x=84,y=810, turn=phase(p,.08,.49), pass=phase(p,.50,.98);
  const width=3.6+2.1*Math.abs(Math.cos(turn*Math.PI)),a=x+width,b=y-4.2;
  stride(ctx,x-3.7,y+2,env,{arm:.71,face:1});
  stroke(ctx,[[x,y],[x,y-6.4]],'#a2a693',.82);
  polygon(ctx,[[x-width,b-1],[a,b-1.57],[a,b+1],[x-width,b+1.68]],'#b59f77');
  const side=turn>.51?1:-1;
  stroke(ctx,[[x-2*side,b],[x+2*side,b-.27],[x+.95*side,b-.91],[x+2*side,b-.27],[x+.98*side,b+.53]],'#5b6b62',.53);
  if(pass>0)vehicle(ctx,x-23*pass,y+9-9*pass,heading(-23,-9),'van',{scale:.93});
}

function curbCart(ctx,p,env){
  const x=69+22*phase(p,.08,.94),y=870-18*phase(p,.08,.94),tip=windowed(p,.40,.77,.14),yaw=heading(22,-18);
  const pr=ground(x,y,yaw);
  stroke(ctx,[pr(-3.01,0,3.9),pr(-3.08,0,.57),pr(3.24,0,.57)],'#6e857e',.94);
  crate(ctx,pr,0,0,.62+.5*tip);
  for(const side of [-1,1])oval(ctx,...pr(side*2.2,1.36,.40+side*.19*tip),.72,.70,'#546d65',-.17);
  stride(ctx,x-3.93,y+4.14,env,{arm:.73+.24*tip,face:1,moving:true});
}

function pourTea(ctx,p,env){
  const x=59,y=815, tilt=phase(p,.13,.51)-phase(p,.68,.94);
  stride(ctx,x-3.5,y+1.60,env,{arm:.47+.31*tilt,face:1});
  stride(ctx,x+5.8,y+.94,env,{arm:.60,face:-1,coat:'#8c9a89'});
  const bx=x+.55,by=y-3.46;
  ctx.save();ctx.translate(bx,by);ctx.rotate(.91*tilt-.31);
  stroke(ctx,[[0,-2.29],[0,.28]],'#a4a897',1.21);ctx.restore();
  oval(ctx,x+2.79,y-3.23,.76,.62,'#c0b598');
  stroke(ctx,[[bx+.63,by-.75],[x+2.79,y-3.45]],`rgba(166,133,92,${.73*tilt})`,.38);
}

function operateCardDoor(ctx,p,env){
  const x=61,y=725,scan=phase(p,.14,.42),open=phase(p,.43,.78),inward=phase(p,.74,.98);
  polygon(ctx,[[x-3,y-8.1],[x+5.25,y-8.67],[x+5.8,y+.70],[x-3,y+1.08]],'#556b69');
  polygon(ctx,[[x-2.88,y-8.1],[x+5.07-7.8*open,y-8.65+2.7*open],[x+5.7-7.0*open,y+.77],
    [x-2.58,y+1.0]],'#89958a');
  feather(ctx,x-4.06,y-4.89,1.95,1.37,'176,211,155',.68*scan);
  ctx.save();ctx.globalAlpha*=1-inward;
  stride(ctx,x-7.2+9.38*inward,y+2.89-3.0*inward,env,{arm:.34+.65*scan,moving:inward>0&&inward<1});ctx.restore();
}

function linkRollCages(ctx,p,env){
  const first=phase(p,.11,.45), tow=phase(p,.51,.97),x=65+17*tow,y=866-9*tow;
  for(const [side,d] of [[-1,11-8.2*first],[1,0]]){
    const pr=ground(x+side*d,y+.4*side,-.21);
    const ends=[pr(-2.55,-2.21,.71),pr(2.5,-2.21,.71),pr(2.5,2.2,.71),pr(-2.55,2.2,.71)];
    polygon(ctx,ends,'#8f9a8c');
    for(const a of [-2.41,2.4])for(const b of [-2,2])stroke(ctx,[pr(a,b,.72),pr(a,b,4.8)],'#899b90',.62);
    stroke(ctx,[pr(-2.42,2,4.8),pr(2.44,2,4.8)],'#a5ada0',.70);
  }
  stride(ctx,x+5.53,y+2.44,env,{arm:.67,moving:tow>0&&tow<1});
}

function visitorPhoto(ctx,p,env){
  const walk=phase(p,.05,.30)+phase(p,.70,.98), raise=windowed(p,.24,.72,.13);
  const x=112+5.23*walk,y=763-7.3*walk;
  stride(ctx,x,y,env,{face:1,arm:.13+.76*raise,moving:walk>0&&walk<1.0||walk>1.01&&walk<2});
  stroke(ctx,[[x+2.04,y-4.48-.44*raise],[x+3.08,y-4.67-.44*raise]],'#607671',.87);
}

function moveChair(ctx,p,env){
  const pick=phase(p,.11,.48), drop=phase(p,.58,.92);
  const x=66-8.4*drop,y=811+3.36*drop, z=2.8*pick*(1-drop);
  for(const side of [-1,1])stroke(ctx,[[x+side*1.99,y-z],[x+side*1.94,y-z-2.75]],'#8f9d8c',.74);
  stroke(ctx,[[x-2.21,y-2.51-z],[x+2.18,y-2.54-z],[x+2.1,y-5.48-z]],'#a6a793',.95);
  stride(ctx,x+3.41,y+1.41,env,{face:-1,arm:.57+.24*pick,moving:drop>0&&drop<1});
}

function clamshell(ctx,p){
  const x=252,y=353, close=phase(p,.17,.42),raise=phase(p,.43,.93),z=4+11*raise;
  const end=[x,y-z],spread=4.7-2.69*close;
  stroke(ctx,[[231,318],end],'#899588',.67);
  for(const side of [-1,1])curve(ctx,end,[x+4.8*side,y-z+4.2],[x+spread*side,y-z+5.7],'#a19780',1.42);
  for(let i=0;i<13;i++){
    const leave=phase(p,.39+i*.015,.55+i*.020);
    const fall=Math.max(0,p-.57-i*.02);
    const a=x+(i%6-2.65)*1.35*(1-.71*leave);
    const b=y-(i%3)*.82-11*raise*leave+13*(i%4===0?fall*fall:0);
    stroke(ctx,[[a,b],[a+.9,b-.37]],'#7f8b82',.74);
  }
}

function cornerLever(ctx,p,env){
  const x=99,y=798,pr=ground(x,y,-.21),move=phase(p,.12,.72);
  box(ctx,pr,-5.9,5.9,6.3,1.26,7.17,rust);
  const a=x-3.3+7.6*phase(p,.70,.99),b=y+4;
  stride(ctx,a-3,b,env,{face:1,arm:.63,moving:p>.71});
  const at=[a+.65,b-1.8];
  stroke(ctx,[[at[0],at[1]],[at[0]+1.7*Math.cos(move*2.13),at[1]+1.53*Math.sin(move*2.13)]],'#adad93',.91);
}

function measuringTape(ctx,p,env){
  const x=57,y=865,extend=phase(p,.11,.42), retract=phase(p,.65,.95), right=x+13+13*extend;
  const left=x+18.5*retract, level=y-3.49+.36*Math.sin(p*74)*retract*(1-retract);
  const pr=ground(x+13,y-.96,-.13);
  box(ctx,pr,-12.3,12.3,3.55,.03,1.87,timber);
  stride(ctx,left-2,y+.97,env,{arm:.75,face:1,moving:retract>0&&retract<1});
  stride(ctx,right+1.6,y-1.84,env,{arm:.71,face:-1,moving:extend>0&&extend<1});
  curve(ctx,[left+.31,level],[(right+left)*.50,level+.6],[right-.92,level-.48],'#c7b17a',.75);
}

function pushStalledCart(ctx,p,env){
  const t=phase(p,.03,.36)*.51+phase(p,.49,.97)*.49,x=72+21*t,y=892-19.3*t;
  vehicle(ctx,x,y,heading(21,-19.3),'tractor',{scale:1.06});
  stride(ctx,x-6.2,y+5.5,env,{arm:.89,moving:true});
  stride(ctx,x-8.4,y+2.7,env,{size:.94,arm:.83,moving:true,coat:'#8c9b8b'});
  stride(ctx,x+6,y-1.85,env,{size:.87,arm:.50,face:-1,moving:true});
}

function sealQuayJoint(ctx,p,env){
  const x=114,y=846, t=onset(p);
  stroke(ctx,[[x,y],[x-6,y+28]],'#737d71',.72);
  stroke(ctx,[[x,y],[x-6*t,y+28*t]],'#515f5d',.86);
  stride(ctx,x-3.09-6*t,y+28*t+1.63,env,{face:1,arm:-.52,size:.77,moving:t>0&&t<1});
  stroke(ctx,[[x-1.9-6*t,y+28*t-1.4],[x-6*t,y+28*t]],'#a6a792',.92);
}

function scissorLift(ctx,p,env){
  const x=67,y=718,up=phase(p,.12,.89),z=5.3+12.2*up,pr=ground(x,y,-.19,1.01);
  box(ctx,pr,-4,4,4,0,1.85,iron);
  for(let i=0;i<3;i++){
    const h0=1.75+i*z/3,h1=1.75+(i+1)*z/3;
    for(const side of [-1,1])stroke(ctx,[pr(side*2.60,1.25,h0),pr(-side*2.60,1.27,h1)],'#929f91',1);
  }
  box(ctx,pr,-3.6,3.78,3.9,1.75+z,2.23+z,iron);
  const at=pr(.22,.53,2.3+z);
  stride(ctx,...at,env,{size:.79,arm:.74,face:1});
  stroke(ctx,[pr(-3.6,2,2.2+z),pr(-3.6,2,5.03+z),pr(3.7,2,5.03+z),pr(3.7,2,2.21+z)],'#aeb8a7',.71);
}

function malletPallet(ctx,p,env){
  const x=81,y=813,fit=phase(p,.19,.71),pr=ground(x,y,-.21);
  pallet(ctx,pr,0,0,false);
  box(ctx,pr,-4.4+2.0*fit,4.1,1.12,.55,.83,timber,2.03);
  stride(ctx,x-5.3,y+2.17,env,{arm:.53+.25*Math.sin(fit*28)});
  const head=[x-2.20+fit*.96,y-1.5+1.12*Math.sin(fit*28)];
  stroke(ctx,[[x-3.15,y-1.78],head],'#9b8063',.61);
  stroke(ctx,[[head[0]-.57,head[1]+.31],[head[0]+.68,head[1]-.19]],'#626f64',1.16);
}

function chargeHose(ctx,p,env){
  const x=77,y=865,flow=phase(p,.10,.78);
  const points=[];
  for(let i=0;i<=26;i++){
    const u=i/26,shape=.45+1.1*phase(flow,u-.13,u+.07);
    points.push([x-10+24*u,y+2.7*Math.sin(u*2.5*Math.PI)*shape-4*u]);
  }
  stroke(ctx,points,'#708776',1.03+.76*flow);
  for(let i=0;i<8;i++){
    const t=(env.time*1.21+i*.15)%1;
    feather(ctx,x+13.8+7.25*t,y-4.6+t*3.6,1.09,.69,'172,207,204',.55*t*(1-t)*phase(flow,.86,.99));
  }
  stride(ctx,x-10.8,y+2.73,env,{arm:.43+.34*flow});
}

function wallInspection(ctx,p,env){
  const x=58,y=811,t=phase(p,.11,.88),lampX=x+20*t;
  ctx.save();
  ctx.beginPath();ctx.moveTo(x-2,y-11);ctx.lineTo(x+23,y-13);ctx.lineTo(x+24,y-1);ctx.lineTo(x,y+1.4);ctx.closePath();ctx.clip();
  feather(ctx,lampX+2,y-5.65,6.4,3.05,'215,197,146',.74);
  for(let i=0;i<5;i++){
    const a=x+2+4.65*i,blend=1-phase(Math.abs(a-lampX),2,8);
    feather(ctx,a,y-4.64-i*.19,.65,.83,'61,87,83',.64*blend);
  }
  ctx.restore();
  stride(ctx,lampX-5.2,y+3.07,env,{arm:.82,face:1,moving:t>0&&t<1});
}

function sandPile(ctx,p,env){
  const x=253,y=356, dump=phase(p,.20,.74),slide=phase(p,.50,.95);
  const pr=vehicle(ctx,x-9,y+1,.12,'tractor',{scale:1.14});
  stroke(ctx,[pr(3.6,2.15,3.55),[x-3.7,y-10],[x+4,y-6.44]],'#9f9273',1.28);
  polygon(ctx,[[x+.36,y-6.3],[x+6.5,y-5.72],[x+5.57-dump*1.81,y-3.65],[x+.3,y-3.36]],'#807e67');
  const height=3.13*dump, width=4.07+7.3*slide;
  polygon(ctx,[[x+5-width,y+.57],[x+4.5,y-height-1.26],[x+6.29+width*.64,y+.76]],'#b3a181');
  for(let i=0;i<9;i++){
    const t=(env.time*1.13+i*.15)%1;
    feather(ctx,x+3+i*.35,y-4.3+t*5,1.32,.63,'202,185,146',.53*dump*(1-slide)*(1-t));
  }
}





function vanWindow(ctx,p,env){
  const x=65,y=845,yaw=heading(4,-19),close=phase(p,.12,.83);
  const pr=vehicle(ctx,x,y,yaw,'van',{scale:1.26});
  const a=pr(2.35,2.55,3.12);
  oval(ctx,a[0],a[1],1.04,.81,'#a6967d',-.25);
  polygon(ctx,[pr(1.2,2.57,2.53),pr(4.7,2.57,2.53),pr(4.53,2.57,2.53+1.18*close),pr(1.2,2.57,2.53+1.54*close)],
    '#7e9794b8');
  feather(ctx,a[0]+.4,a[1]+.36-.59*close,2.9,1.2,'176,194,177',.42*close*(.5+env.rain));
}

function reverseLight(ctx,p,env){
  const speed=phase(p,.09,.77),x=75-11*speed,y=888-24*speed;
  const pr=vehicle(ctx,x,y,heading(11,24),'truck',{scale:1.20});
  const pulse=windowed(p,.09,.86,.11);
  for(const side of [-1,1]){
    const [u,v]=pr(-6.4,side*2.11,1.2);
    feather(ctx,u-2,v-4.4,3.4,7.3,'216,222,179',.54*pulse);
    oval(ctx,u,v,.60,.42,`rgba(224,220,189,${.68*pulse})`);
  }
}

function parkMoped(ctx,p,env){
  const arrive=phase(p,.04,.55), rest=phase(p,.61,.97);
  const x=66+16.3*arrive,y=801-7.23*arrive;
  const pr=ground(x,y,heading(16,-7),1.15);
  for(const d of [-2.54,2.54])oval(ctx,...pr(d,0,.73),.87,.98,'#596c63',-.37);
  stroke(ctx,[pr(-2.31,0,1),pr(-1.67,0,2.23),pr(1.8,0,2.21),pr(2.71,0,.91)],'#8d9986',1.2);
  stroke(ctx,[pr(2,0,2.2),pr(2.64,0,3.10),pr(2.60,.9,3.11)],'#a1ab98',.7);
  stroke(ctx,[pr(-.42,0,1.04),pr(-.57,1.36*rest,.16)],'#6d8478',.66);
  stride(ctx,x-2.9*rest,y+1.34*rest,env,{size:.92,arm:.61,moving:rest>0&&rest<1});
}

function junctionLights(ctx,p,env){
  const pass=phase(p,.36,.96),green=phase(p,.29,.35),x=102,y=302;
  stroke(ctx,[[x,y],[x,y-7.1]],'#85978c',.74);
  oval(ctx,x,y-7.1,1.44,2.15,'#627669');
  feather(ctx,x,y-7.99+1.73*green,2.21,1.74,green>.5?'155,216,153':'216,127,97',.82);
  const advance=phase(p,.03,.22)+3.05*pass;
  vehicle(ctx,x-5.6+4.6*advance,y+18.9-6.8*advance,heading(4.6,-6.8),'van',{scale:.80});
}


function cardTurnstile(ctx,p,env){
  const x=76,y=742,turn=phase(p,.29,.81), go=phase(p,.44,.95);
  stroke(ctx,[[x,y+2],[x,y-2.44]],'#7d9083',1.33);
  for(let i=0;i<3;i++){
    const a=Math.PI*turn*.71+i*Math.PI*2/3;
    stroke(ctx,[[x,y-2.33],[x+5.1*Math.cos(a),y-2.33+2.03*Math.sin(a)]],'#b0b5a1',.70);
  }
  stride(ctx,x-6.43+13.11*go,y+1.95,env,{arm:.41+.34*Math.sin(turn*Math.PI),moving:go>0&&go<1});
}

function wheelBottle(ctx,p,env){
  const x=82,y=803,roll=phase(p,.08,.58),bend=phase(p,.60,.88);
  const bx=x-11.8+13*roll,by=y+2.12-3.35*bend;
  ctx.save();ctx.translate(bx,by);ctx.rotate(roll*8.6);
  oval(ctx,0,0,1.56,.75,'#aab9ac');
  stroke(ctx,[[1.17,0],[1.98,-.04]],'#729589',.55);ctx.restore();
  stride(ctx,x-1.3,y+1.9,env,{arm:-.60*bend,size:1.03-.15*bend,face:-1});
}



function leftYield(ctx,p){
  const a=phase(p,.04,.30), b=phase(p,.63,.96), crossing=phase(p,.14,.59);
  const x=51+12*a+18*b,y=408-11*a-16*b;
  vehicle(ctx,x,y,heading(14,-12),'van',{scale:.88});
  vehicle(ctx,71-23*crossing,379+32*crossing,heading(-23,32),'truck',{scale:.89});
}

function guardBlind(ctx,p){
  const x=55,y=782, rise=phase(p,.08,.87);
  polygon(ctx,[[x-1,y-7.1],[x+8.9,y-7.64],[x+9,y-.96],[x-.96,y-.4]],'#657d77');
  const bottom=y-.55-6.63*rise;
  polygon(ctx,[[x-.93,y-7.03],[x+8.8,y-7.55],[x+8.8,bottom-.45],[x-.91,bottom]],'#aeb2a1');
  for(let i=0;i<5*(1-rise);i++)
    stroke(ctx,[[x-.89,y-6.60+i*1.39],[x+8.73,y-7.1+i*1.39]],'#c0c2b1',.49);
  feather(ctx,x+3.6,y+.76,5.3,2.04,'220,201,156',.45*rise);
}

function benchBag(ctx,p,env){
  const x=69,y=814,bag=phase(p,.12,.52), sit=phase(p,.52,.94);
  const pr=ground(x,y,-.20);
  box(ctx,pr,-4.18,4.18,2.65,1.22,1.79,timber);
  for(const side of [-1,1])stroke(ctx,[pr(side*3.1,0,0),pr(side*3.11,0,1.4)],'#74867a',.77);
  const bx=x-4.20+6.98*bag,by=y-2.06+1.18*bag;
  oval(ctx,bx,by,1.57,1.19,'#8b9b8e',-.16);
  const flip=.60*Math.sin(sit*17)*Math.exp(-sit*3.9);
  curve(ctx,[bx-.62,by-.24],[bx+.89,by-1.56+flip],[bx+1.45,by+.40],'#b2b19d',.63);
  stride(ctx,x-5.45+4.39*sit,y+.96,env,{arm:.67-.55*sit,size:.99-.17*sit});
}

function walkingGlove(ctx,p,env){
  const go=onset(p), glove=phase(p,.22,.83),x=79+14*go,y=819-13*go;
  stride(ctx,x,y,env,{arm:.63+.19*Math.sin(glove*Math.PI),moving:go>0&&go<1});
  const a=[x+1.69,y-4.38-.37*glove];
  oval(ctx,...a,.71,.54,'#a59d83',.12);
  stroke(ctx,[[a[0]-.48,a[1]+.48],[a[0]+.69,a[1]+.56-.58*glove]],'#898876',.53);
}

export const quayOperations=[
  action('extend-spreader',13,extendSpreader),action('dock-bumper',12,dockBumper),
  action('pry-lid',12,pryLid),action('cable-ramp',11,cableRamp),
  action('tie-label',11,tieLabel),action('sort-totes',13,sortTotes),
  action('level-dock',12,levelDock),action('fill-sightglass',13,fillSightglass),
  action('unpaper-box',12,unpaperBox),action('spread-sling',14,spreadSling),
  action('left-yield',13,leftYield),action('van-window',12,vanWindow,{condition:'rain'}),
  action('reverse-light',12,reverseLight,{condition:'dusk'}),action('park-moped',11,parkMoped),
  action('junction-lights',13,junctionLights),action('guard-blind',11,guardBlind,{condition:'dusk'}),
  action('bench-bag',11,benchBag),action('card-turnstile',11,cardTurnstile),
  action('wheel-bottle',11,wheelBottle),action('walking-glove',12,walkingGlove),
  action('clamshell',13,clamshell),action('corner-lever',11,cornerLever),
  action('measuring-tape',12,measuringTape),action('push-stalled-cart',13,pushStalledCart),
  action('seal-quay-joint',12,sealQuayJoint),action('scissor-lift',14,scissorLift),
  action('mallet-pallet',11,malletPallet),action('charge-hose',12,chargeHose),
  action('wall-inspection',13,wallInspection,{condition:'dusk'}),action('sand-pile',13,sandPile),
  action('hill-gap',13,hillGap),action('flag-single-lane',13,flagSingleLane),
  action('cool-tailpipe',11,coolTailpipe),action('turn-detour-sign',12,turnDetourSign),
  action('curb-cart',11,curbCart),action('pour-tea',11,pourTea),
  action('operate-card-door',11,operateCardDoor),action('link-roll-cages',12,linkRollCages),
  action('visitor-photo',11,visitorPhoto),action('move-chair',11,moveChair),
];
