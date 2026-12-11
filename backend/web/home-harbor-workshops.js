import { box, ground, mix, oval, pallet, person, phase, polygon, skiff, stroke, vehicle } from './home-harbor-yard-art.js';
import { curve, feather, windowed } from './home-harbor-scene-art.js';

const steel = ['#71807b','#525f5e','#a0a49a'];
const wood = ['#9a8166','#6d6153','#bba78b'];
const crate = ['#897865','#65594c','#ad9474'];
const paper = '#baab8f';
const stand = (ctx,x,y,width=10) => {
  const pr=ground(x,y,-.23);
  for(const dx of [-width*.4,width*.4]) {
    box(ctx,pr,dx-.48,dx+.48,3.5,0,3.4,steel);
  }
  box(ctx,pr,-width/2,width/2,5,3.4,4,wood);
  return pr;
};
const worker = (ctx,x,y,arm=.3,extra={}) => person(ctx,x,y,{size:1.04,arm,...extra});

function telescopicBoom(ctx,p) {
  const x=248,y=354, first=phase(p,.12,.51), second=phase(p,.45,.82), pr=vehicle(ctx,x,y,-.2,'truck',{scale:1.42});
  const base=pr(-1,0,4.5), end=[x+14,y-14], mid=[end[0]+11*first,end[1]-6*first];
  const tip=[mid[0]+9*second,mid[1]-5.2*second];
  stroke(ctx,[base,end],'#7f8c82',2.5);
  stroke(ctx,[end,mid],'#acaa92',1.8);
  stroke(ctx,[mid,tip],'#a2a693',1.15);
  curve(ctx,tip,[tip[0]+.7*Math.sin(p*28),tip[1]+4],[tip[0]+.6*Math.sin(p*28),tip[1]+8],'#8f968a',.61);
  oval(ctx,tip[0]+.6*Math.sin(p*28),tip[1]+8.5,1.1,.84,'#b48f6d');
}

function railCrane(ctx,p) {
  const x=228,y=356, slide=phase(p,.13,.85), bx=x+31*slide, swing=Math.sin(p*21)*windowed(p,.13,.91,.22)*2.95;
  for(const y0 of [y-1.7,y+.9]) stroke(ctx,[[x-7,y0],[x+42,y0-2.1]],'#818d87',.63);
  const pr=ground(bx,y-1.7*slide,-.08);
  box(ctx,pr,-5,5,4,.12,2.35,steel);
  const base=pr(0,0,2.35), arm=pr(11,0,26), load=[arm[0]-swing,arm[1]+12];
  stroke(ctx,[base,pr(-1,0,14),arm],'#718581',2.1);
  stroke(ctx,[pr(2,0,3),pr(1,0,15),arm],'#a4aaa0',.83);
  stroke(ctx,[arm,load],'#b0ab99',.58);
  box(ctx,ground(...load),-2.3,2.1,1.9,.3,1.55,crate);
}

function vacuumGlass(ctx,p) {
  const x=99,y=792, pr=stand(ctx,x,y), seat=phase(p,.12,.39), lift=phase(p,.34,.82), tilt=lift*2.9;
  const a=pr(-6,-2,4+7*lift),b=pr(6,-2,4+5*lift),c=[b[0]+1,b[1]+4-tilt],d=[a[0]+1,a[1]+4+tilt];
  const sky=ctx.createLinearGradient(a[0],a[1],c[0],c[1]);
  sky.addColorStop(0,'#9bb6b7');sky.addColorStop(.28+.36*lift,'#d4d9c5');sky.addColorStop(1,'#819d9e');
  polygon(ctx,[a,b,c,d],sky);
  const y0=a[1]-9+seat*5;
  stroke(ctx,[[x,y0-7],[x,y0],[x-5,y0],[x+5,y0]],'#7f8c84',.8);
  for(let i=0;i<4;i++) {
    const u=(i+1)/5, px=mix(a[0],b[0],u), py=mix(a[1],b[1],u)+1.7;
    const grip=phase(p,.12+i*.044,.26+i*.044);
    stroke(ctx,[[px,y0],[px,py-(1-grip)*3]],'#6f7e7a',.59);
    oval(ctx,px,py-(1-grip)*3,1.03,.74,'#5c7674');
  }
  worker(ctx,x-8,y+4,.9,{face:1});
}

function foldingTote(ctx,p) {
  const x=63,y=883, pr=ground(x,y,-.25,1.25), a=phase(p,.14,.59), b=phase(p,.43,.86);
  box(ctx,pr,-4.5,4.5,6,.1,.54,steel);
  for(const side of [-1,1]) {
    const y0=side*3, ya=y0-side*2.55*a;
    polygon(ctx,[pr(-4.4,y0,.54),pr(4.4,y0,.54),pr(4.4,ya,3.4-2.72*a),pr(-4.4,ya,3.4-2.72*a)],side>0?'#718286':'#a3aca3');
  }
  polygon(ctx,[pr(-4.4,-3,.6),pr(-4.4,3,.6),pr(-4.3+3.7*b,3,3.62-2.89*b),pr(-4.3+3.7*b,-3,3.62-2.89*b)],'#9fa99f');
  worker(ctx,x+8,y+3,.73-.5*a,{face:-1});
}

function palletJunction(ctx,p) {
  const x=82,y=829, pr=ground(x,y,-.23), switchAngle=phase(p,.36,.63)*.85;
  for(const s of [-1,1]) {
    stroke(ctx,[pr(-14,s*1.8,.25),pr(12,s*1.8,.25)],'#8b958c',.82);
    stroke(ctx,[pr(0,s*1.8,.25),pr(10,s*1.8+8,.25)],'#899088',.73);
    stroke(ctx,[pr(0,s*1.7,.38),pr(6,s*1.7+5.9*switchAngle,.38)],'#b9b7a3',.9);
  }
  const first=phase(p,.02,.55), second=phase(p,.42,.96);
  for(const [u,fork] of [[first,false],[second,true]]) {
    const div=fork?phase(u,.5,1):0;
    const [sx,sy]=pr(-13+24*u,8*div,0);
    pallet(ctx,ground(sx,sy,-.23+div*.51,.9),0,.35,true);
  }
}

function crateStencil(ctx,p) {
  const x=76,y=843, pr=ground(x,y,-.16,1.2), press=windowed(p,.25,.74,.13), done=phase(p,.52,.75);
  box(ctx,pr,-4.2,4.2,5.5,0,4,wood);
  const face=pr(0,2.8,2.35);
  if(done>0) for(let i=0;i<3;i++) stroke(ctx,[[face[0]-2+i*1.6,face[1]-.55],[face[0]-1.3+i*1.6,face[1]-1.3]],'rgba(57,64,60,'+(.9*done)+')',.5);
  const bx=mix(x+7,face[0],press), by=mix(y+2,face[1],press);
  polygon(ctx,[[bx-2,by-.8],[bx+2,by-1],[bx+2,by+1],[bx-2,by+1.15]],'#747d70');
  worker(ctx,x+7,y+4,.46+.43*press,{face:-1});
}

function compaction(ctx,p) {
  const x=49,y=872, pass=p<.52?phase(p,.07,.52):1-phase(p,.57,.94);
  const second=phase(p,.49,.63), pos=x+23*pass, lower=y-2*pass+2.3*second;
  const worked=phase(p,.07,.52);
  polygon(ctx,[[x-3,y-1.5],[x+26,y-5],[x+26,y+5],[x-3,y+7]],'#8c8980');
  polygon(ctx,[[x,y-.7],[x+23*worked,y-.7-2*worked],[x+23*worked,y+3.25-2*worked],[x,y+3.25]],'#737c76');
  if(second>.1) polygon(ctx,[[pos,lower+.8],[x+23,y+1.4],[x+23,y+4.35],[pos,lower+2.8]],'#7b8178');
  const yaw=p<.56?-.09:Math.PI-.09;
  const pr=vehicle(ctx,pos,lower,yaw,'tractor',{scale:.93});
  box(ctx,pr,2,5.75,5,.47,2.7,steel);
  oval(ctx,...pr(5.6,2.5,1.36),1.31,1.18,'#a0a497');
}

function rotatingCradle(ctx,p) {
  const x=58,y=855, pr=ground(x,y,-.18), yaw=-.44+1.9*phase(p,.15,.85);
  box(ctx,pr,-8,8,7,.1,1,steel);
  oval(ctx,x,y-1,6.5,2.8,'#757e77',-.17);
  for(const offset of [-3.6,3.6]) {
    const [sx,sy]=ground(x,y,yaw)(offset,0);
    box(ctx,ground(sx,sy,yaw),-.85,.85,4.9,.6,2.2,wood);
  }
  skiff(ctx,x,y-2,yaw,1.39);
  worker(ctx,x+10,y+3,.58,{face:-1});
}

function sweepPlate(ctx,p) {
  const x=59,y=885, angle=phase(p,.18,.78)*1.48, pr=vehicle(ctx,x,y,-.24,'sweeper',{scale:1.3,brush:-.35});
  const plate=side=>pr(7.2+3.8*Math.cos(angle),side,.38+3.8*Math.sin(angle));
  polygon(ctx,[pr(7.2,-3,.38),pr(7.2,3,.38),plate(3),plate(-3)],'#828e82');
  stroke(ctx,[plate(-3),plate(3)],'#9da99b',.93);
  const [a,b]=plate(2.6), t=(p*7)%1;
  if(p>.47) feather(ctx,a,b+8*t*t,.81,.64,'174,199,186',.73*(1-t));
}

function loadedSling(ctx,p) {
  const x=244,y=354, sag=phase(p,.32,.73), settle=phase(p,.49,.86);
  const shape=[[-10,-3],[-6,-1.9+2.8*sag],[0,-1.3+5.2*sag],[6,-1.9+2.8*sag],[10,-3]];
  for(const side of [-1,1]) curve(ctx,[x,y-19],[x+side*5,y-10+2.4*(1-settle)],
    [x+side*10,y-3],'#9c9b82',.65+.26*settle);
  for(let i=0;i<4;i++) stroke(ctx,shape.map(([a,b])=>[x+a,y+b+i*.83]),'#9d9676',.52);
  for(const [a,b] of shape) stroke(ctx,[[x+a,y+b],[x+a+.6,y+b+2.4]],'#a39c7e',.41);
  const pr=ground(x,y+2.15*sag,-.15);
  if(p>.24) box(ctx,pr,-8.2,8.7,2.9,3.12,4.65,wood);
}

function rollingSheet(ctx,p) {
  const x=79,y=852, bend=phase(p,.19,.89);
  stand(ctx,x,y,14);
  for(const row of [-1,1]) oval(ctx,x+row*1.77,y-4.6,1.22,1.22,'#7c8c87');
  const end=[x+8-2*bend,y-4.1-6.9*bend];
  polygon(ctx,[[x-9+3*bend,y-3.15],[x-7+3*bend,y-5.4],[x+1,y-6.1],end,[end[0]+1.05,end[1]+2.4],[x+1,y-3.9]],'#969f96');
  curve(ctx,[x-8+3*bend,y-4.5],[x+4,y-4.95],end,'#b7bdb0',.88);
  worker(ctx,x-10,y+4,.75,{face:1});
}

function sawOffcut(ctx,p) {
  const x=75,y=827, pr=stand(ctx,x,y,14), cut=phase(p,.12,.55), fall=phase(p,.53,.69), clip=(1-fall)*cut;
  box(ctx,pr,-6.5,3,2.35,4,5.1,wood);
  box(ctx,ground(x+5.1,y+4.75*fall,-.26+fall*.51),-2,2,2.3,4-3.63*fall,5.1-3.63*fall,wood);
  const shake=Math.sin(p*79)*.32*clip, a=[x+.5+2.5*cut,y-6+shake];
  stroke(ctx,[[a[0]-3,a[1]-3],[a[0]+.75,a[1]],[a[0]+2.5,a[1]+1.05]],'#c1c6b3',.91);
  storeDust(ctx,x+3,y-4,p,.68*windowed(p,.15,.61,.18));
  worker(ctx,x+1,y+2.8,.5+.19*Math.sin(p*26),{face:1});
}

function storeDust(ctx,x,y,p,opacity) {
  for(let i=0;i<7;i++) {
    const t=(p*5+i*.181)%1;
    feather(ctx,x+(i%4-1.4)*2.2*t,y+4*t,.68,.53,'181,158,111',opacity*(1-t));
  }
}

function benchBrake(ctx,p) {
  const x=57+13*phase(p,.07,.48), y=878, t=phase(p,.38,.55), wobble=t*Math.sin(p*61)*windowed(p,.39,.74,.12);
  const pr=stand(ctx,x,y,12);
  for(const u of [-4,4]) oval(ctx,...pr(u,1.6,.15),1.06,.76,'#5b6764');
  stroke(ctx,[[x+4,y-.5],[x+5.7,y-1.55+1.35*t]],'#ac8c6c',.85);
  stroke(ctx,[[x-3,y-4.5],[x+1+wobble,y-4.7+wobble*.8]],'#afb5aa',.8);
  oval(ctx,x+2+wobble,y-4.5,.8,.46,'#838d82');
  worker(ctx,x+8,y+3.2,.33,{face:-1,walk:(1-t)*Math.sin(p*45)});
}

function netWash(ctx,p) {
  const x=76,y=859, send=phase(p,.12,.85);
  stand(ctx,x,y);
  oval(ctx,x,y-4.4,3.3,1.55,'#8d9c95',-.15);
  for(let i=0;i<10;i++) {
    const u=(send+i/10)%1, px=x-9+19*u, lo=u<.5?Math.sin(u*37)*1.5:0;
    stroke(ctx,[[px,y-5.3+lo],[px+.71,y-3.05+lo]],'#abb39c',.49);
  }
  for(let i=0;i<3;i++) curve(ctx,[x-9,y-4+i*.62],[x-5,y-6+i*.81],[x+10,y-4.7+i*.64],'#959e86',.43);
  for(let i=0;i<6;i++) {
    const t=(p*5+i*.201)%1;
    feather(ctx,x+2+i*1.28,y-3+6*t,.66,.56,'172,203,193',.64*(1-t)*send);
  }
}

function packingPaper(ctx,p) {
  const x=83,y=775, pr=stand(ctx,x,y,10), pull=phase(p,.13,.65), tear=phase(p,.63,.77);
  box(ctx,pr,-4,1.1,3.9,4.1,7.6,steel);
  const end=x+1+12*pull-4.5*tear;
  const points=Array.from({length:16},(_,i)=>{
    const u=i/15;
    return [mix(x+.7,end,u),y-5.9+Math.sin(u*19-p*11)*.67+u*u*1.35];
  });
  stroke(ctx,points,paper,1.83);
  stroke(ctx,points.map(([a,b])=>[a,b+.62]),'#9e9073',.48);
  if(tear>0) curve(ctx,[end+1.3*tear,y-4.5],[end+4,y-4.9],[end+5.6,y-3.45],paper,1.75);
  worker(ctx,x+12,y+2,.6-.19*tear,{face:-1});
}

function cardboardStack(ctx,p) {
  const x=82,y=917, pr=ground(x,y,-.24);
  for(let i=0;i<4;i++)box(ctx,pr,-7.5,-.75,4.8,.25+i*.37,.52+i*.37,crate);
  const fold=phase(p,.13,.73), slide=phase(p,.69,.93), dx=4.2-9.7*slide;
  box(ctx,pr,dx-3.2,dx+3.2,4.5,.13,.4,crate);
  polygon(ctx,[pr(dx-3.1,-2.25,.4),pr(dx+3.1,-2.25,.4),pr(dx+3.1,-2.25+3.9*fold,3-2.57*fold),
    pr(dx-3.1,-2.25+3.9*fold,3-2.57*fold)],'#baa183');
  polygon(ctx,[pr(dx-3.13,2.25,.44),pr(dx+3.13,2.25,.44),pr(dx+3.13,2.25-3.5*fold,2.7-2.25*fold),
    pr(dx-3.13,2.25-3.5*fold,2.7-2.25*fold)],'#aa8d6e');
  worker(ctx,x+5-4*slide,y+3,.77-.37*fold,{face:-1});
}

function paintMix(ctx,p) {
  const x=60,y=860, mixLevel=phase(p,.15,.85);
  stand(ctx,x,y);
  oval(ctx,x,y-3.9,4.15,2.35,'#718582',-.14);
  oval(ctx,x,y-6.5,4.22,1.9,'#9ea491',-.14);
  for(let i=0;i<2;i++) {
    const a=p*18+Math.PI*i, shade=i?'170,131,104':'217,189,147';
    curve(ctx,[x+3.4*Math.cos(a),y-6.5+1.1*Math.sin(a)],[x-1,y-8],[x+2*Math.sin(a+1),y-6.9],
      'rgba('+shade+','+(1-.86*mixLevel)+')',.93);
  }
  stroke(ctx,[[x+2,y-8],[x+Math.cos(p*18)*1.55,y-6.4]],'#a09a7f',.66);
  worker(ctx,x+5.7,y+2.1,.62,{face:-1});
}

function beltTest(ctx,p) {
  const x=63,y=897, pr=stand(ctx,x,y,13), spinning=windowed(p,.19,.86,.21);
  box(ctx,pr,-6.4,6.4,3.85,4,5.56,steel);
  const wheelY=y-6+spinning*Math.sin(p*61)*.32;
  for(const offset of [-4,4]) {
    oval(ctx,x+offset,wheelY,2.25,2.17,'#7e8981');
    for(let i=0;i<3;i++) {
      const a=p*24*spinning+i*2.095;
      stroke(ctx,[[x+offset,wheelY],[x+offset+1.85*Math.cos(a),wheelY+1.78*Math.sin(a)]],'#b2b4a4',.48);
    }
  }
  curve(ctx,[x-4,wheelY-2.1],[x,wheelY-2.1+.3*Math.sin(p*55)*spinning],[x+4,wheelY-2.1],'#4e6765',.77);
  stroke(ctx,[[x-4,wheelY+2],[x+4,wheelY+2]],'#596d69',.74);
}

function crushCan(ctx,p) {
  const x=61,y=889, down=windowed(p,.14,.93,.40), flat=phase(p,.39,.61);
  stand(ctx,x,y);
  const top=y-11+6.8*down, height=3.4-2.73*flat;
  stroke(ctx,[[x-4,y-4],[x-4,y-12],[x+4,y-12],[x+4,y-4]],'#78867e',1.28);
  stroke(ctx,[[x,y-12],[x,top]],'#a7aca0',1.15);
  stroke(ctx,[[x-3,top],[x+3,top]],'#a5ac9c',1.1);
  polygon(ctx,[[x-1.5,y-4],[x-1.2-.8*flat,y-4-height],[x+1.2,y-4-height],[x+1.8+.44*flat,y-4]],'#ad9c80');
  oval(ctx,x-.12,y-4-height,1.38,.45,'#c1b99e');
}

function hullTemplate(ctx,p) {
  const x=74,y=849, contact=phase(p,.18,.77), tip=x-9+18*contact;
  const pr=ground(x,y,-.12,1.3);
  box(ctx,pr,-6,6,4,.19,1,steel);
  skiff(ctx,x,y-2.4,-.23,1.67);
  const points=Array.from({length:15},(_,i)=>{
    const u=i/14,a=x-10+21*u;
    return [a,y-3.25-3.6*Math.sin(Math.PI*u)-2.6*(1-Math.exp(-((a-tip)**2)/12))*Math.sin(Math.PI*u)];
  });
  stroke(ctx,points,'#c9b78d',.82);
  worker(ctx,tip+2,y+4,.92,{face:-1});
}

export const workshopScenes = [
  ['telescopic-boom',7.5,telescopicBoom], ['rail-crane',8.4,railCrane], ['vacuum-glass',8.2,vacuumGlass],
  ['folding-tote',7.8,foldingTote], ['pallet-junction',8.6,palletJunction], ['crate-stencil',7.1,crateStencil],
  ['compaction-roller',8.6,compaction], ['rotating-cradle',8.5,rotatingCradle], ['sweep-plate',7.4,sweepPlate], ['loaded-sling',7.9,loadedSling],
  ['rolling-sheet',7.8,rollingSheet], ['saw-offcut',7.3,sawOffcut], ['bench-brake',7.7,benchBrake],
  ['net-wash',8,netWash], ['packing-paper',7.6,packingPaper], ['cardboard-stack',8.2,cardboardStack],
  ['paint-mix',7.3,paintMix], ['belt-test',7.7,beltTest], ['crush-can',7.2,crushCan], ['hull-template',7.8,hullTemplate],
].map(([id,duration,draw])=>({id,duration,draw}));
