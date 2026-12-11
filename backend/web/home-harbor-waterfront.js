import { ground, mix, oval, person, phase, polygon, skiff, stroke } from './home-harbor-yard-art.js';
import { clamp, curve, feather, hull, ripple, wake, windowed } from './home-harbor-scene-art.js';

const endOfWater = (env, margin = 26) => Math.min(785, (env.visibleRight ?? 815) - margin);
const action = (id, duration, draw, options = {}) => ({id,duration,draw,...options});
const waterLine = (ctx,x,y,env,length=32) => wake(ctx,x,y,1,0,length,env.time,.48);
const sailor = (ctx,x,y,arm=.54,face=1) => person(ctx,x,y,{size:.72,arm,face,coat:'#a19881'});

function pilotMatch(ctx,p,env){
  const stop=endOfWater(env,55),x=mix(366,stop,p), y=554+10*p;
  const catchup=phase(p,.10,.63);
  hull(ctx,x,y,1,2.25,'ferry');
  const smallX=x-65+61*catchup, smallY=y+23-8*catchup;
  hull(ctx,smallX,smallY,1,1.20,'work',.019*Math.sin(env.time*2.3));
  waterLine(ctx,x-23,y,env,57);
  waterLine(ctx,smallX-10,smallY,env,26+10*catchup);
}

function turnWorkboat(ctx,p,env){
  const turn=phase(p,.13,.88),angle=Math.PI*turn,x=376+8*Math.sin(angle),y=392+11*turn;
  ctx.save();ctx.translate(x,y);ctx.scale(.34+.66*Math.abs(Math.cos(angle)),1);
  hull(ctx,0,0,turn>.5?-1:1,1.71,'work',-.11*Math.sin(angle));
  ctx.restore();
  for(let i=0;i<4;i++){
    const age=(env.time*.51+i*.19)%1;
    ripple(ctx,x+7-15*turn,y+2,age,13+i*5,.48);
  }
  feather(ctx,x+9*Math.cos(angle),y+2,8.2,2.1,'172,209,208',.38*Math.sin(angle));
}

function supplyHandoff(ctx,p){
  const x=361,y=552, bridge=phase(p,.26,.68);
  hull(ctx,x-8,y,1,1.81,'work');
  hull(ctx,x+9,y+15,-1,1.40,'work');
  sailor(ctx,x+2,y-2,.70-.39*bridge);
  sailor(ctx,x+8,y+11,.58+.26*bridge,-1);
  const bx=x+3.7+3.6*bridge,by=y-5.2+13*bridge;
  polygon(ctx,[[bx-1.62,by-.9],[bx+1.8,by-1],[bx+1.5,by+1.2],[bx-1.4,by+1.38]],'#ae9170');
  curve(ctx,[bx-.77,by-1.14],[bx+.16,by-2.78],[bx+.94,by-1.10],'#aeaa95',.62);
}

function berthRoller(ctx,p,env){
  const x=139,y=904,contact=phase(p,.12,.61), release=phase(p,.76,.96);
  const boatX=x+24-13*contact+9*release,boatY=y-14+11*contact;
  hull(ctx,boatX,boatY,1,1.42,'work',.07*contact);
  oval(ctx,x,y-5.02,4.15,9.23,'#536766',.10);
  oval(ctx,x,y-7.60,3.66,6.55,'#75918c',.10);
  for(let i=0;i<5;i++){
    const shift=(i/5+contact*.68-release*.12)%1,edge=Math.sin(shift*Math.PI);
    curve(ctx,[x-3.63+7.2*shift,y-13],[x-3.65+7.2*shift,y-6],[x-3.18+7*shift,y+2],
      `rgba(159,179,161,${.61*edge})`,.64);
  }
  ripple(ctx,x+3.65,y,env.time%.94,8,.52*contact);
}

function tandemKayak(ctx,p,env){
  const x=249+171*p,y=662+43*p;
  skiff(ctx,x,y,.36,2.35);
  for(let row=0;row<2;row++){
    const cadence=(p*7.8-row*.28+1)%1, a=x-5.1+row*9.2,b=y-.59+row*1.54;
    const z=7.6*Math.cos(cadence*Math.PI*2), q=3.95*Math.sin(cadence*Math.PI*2);
    sailor(ctx,a,b,.48+.18*Math.sin(cadence*Math.PI*2));
    stroke(ctx,[[a-z*.55,b-q*.56-2],[a+z*.55,b+q*.56-.70]],'#afa588',.83);
    oval(ctx,a+z*.55,b+q*.56-.7,1.42,.72,'#a5ad9b',cadence*.8);
    ripple(ctx,a+z*.55,b+q*.56,clamp((cadence-.54)*2.51),7,.62);
  }
  waterLine(ctx,x-12,y,env,28);
}

function lowStern(ctx,p,env){
  const x=mix(423,endOfWater(env,38),p),y=674-14*p;
  const front=phase(p,.33,.75), uplift=.98*Math.sin(front*Math.PI);
  hull(ctx,x,y-2.8*uplift,1,1.88,'work',-.12*uplift);
  wake(ctx,x-18,y,1,-.1,40,env.time,.55);
  ctx.save();
  ctx.translate(x-15,y+2-5.8*uplift);
  ctx.scale(1,.20);
  const fill=ctx.createRadialGradient(-9,0,1,-6,0,38);
  fill.addColorStop(0,`rgba(100,153,161,${uplift*.75})`);
  fill.addColorStop(.53,`rgba(104,153,154,${uplift*.66})`);
  fill.addColorStop(1,'rgba(106,157,155,0)');
  ctx.fillStyle=fill;ctx.fillRect(-46,-38,82,76);
  ctx.restore();
}

function swapTowEye(ctx,p,env){
  const x=388+129*phase(p,.55,.99),y=420+25*phase(p,.56,.99),move=phase(p,.16,.62),slack=Math.sin(move*Math.PI);
  hull(ctx,x,y,1,1.67,'work',-.08*move);
  const hitch=[x-19,y+1],barge=[x-47-10*move,y+11];
  curve(ctx,[hitch[0],hitch[1]+4.8*move],[x-33,y+6.9+10*slack],barge,'#aa9e7f',.88);
  polygon(ctx,[[barge[0]-28,barge[1]-4],[barge[0],barge[1]-.56],[barge[0]-1.7,barge[1]+4.65],[barge[0]-27,barge[1]+1.45]],'#83918a');
  sailor(ctx,x-11,y-3.67,.87*slack+.37,-1);
  waterLine(ctx,x-13,y,env,21+17*p);
}

function meshShade(ctx,p){
  const x=150+8.8*phase(p,.10,.91),y=657, basketY=y-4.2-3.7*Math.sin(p*Math.PI);
  sailor(ctx,x-4.1,y+2.63,.70);
  polygon(ctx,[[x-1.9,basketY],[x+3.42,basketY-.75],[x+3.2,basketY+2],[x-1.45,basketY+2.67]],'#8f9c83');
  for(let i=0;i<4;i++){
    stroke(ctx,[[x-1.25+i*1.31,basketY-.31],[x-1.19+i*1.28,basketY+2.22]],'#c0bca4',.45);
    feather(ctx,x+.5+i*1.53,y+1.88,.62,.44,'202,209,174',.59);
  }
}

function siltTrail(ctx,p,env){
  const x=190+115*p,y=819-14*p;
  skiff(ctx,x,y,-.20,2.0);
  for(let i=0;i<13;i++){
    const t=(p*2.65+i*.09)%1, drift=6+t*42, power=.44*Math.sin(t*Math.PI)*(1-t);
    feather(ctx,x-drift,y+3+i%3*.55,5+t*13,1.8+t*4.5,'155,151,116',power);
  }
  wake(ctx,x-12,y,1,-.2,20,env.time,.36);
}

function ringRecall(ctx,p,env){
  const x=144+24*(1-phase(p,.30,.89)), y=778+5*Math.sin(p*Math.PI);
  const twist=p*8.6;
  sailor(ctx,127,774,.72);
  curve(ctx,[130,770],[134,780+3*Math.sin(p*Math.PI)],[x,y],'#aa9b79',.69);
  ctx.beginPath();ctx.ellipse(x,y,3.1,1.45,.16,0,Math.PI*2);
  ctx.strokeStyle='#af8268';ctx.lineWidth=1.22;ctx.stroke();
  for(let i=0;i<4;i++) {
    const a=i*Math.PI*.5+twist;
    oval(ctx,x+2.65*Math.cos(a),y+1.2*Math.sin(a),.58,.66,'#d6c5a4');
  }
  ripple(ctx,x,y,(env.time*.64)%1,8,.5);
}

function harborAlternates(ctx,p,env){
  const leave=phase(p,.02,.78), enter=phase(p,.55,.98);
  const outboundX=299+195*leave, inboundX=398-88*enter;
  const yOut=404-16*leave,yIn=432-13*enter;
  hull(ctx,outboundX,yOut,1,1.67,'work');
  hull(ctx,inboundX,yIn,-1,1.56,'ferry');
  wake(ctx,outboundX-14,yOut,1,-.08,47,env.time,.58);
  wake(ctx,inboundX+15,yIn,-1,.15,27,env.time,.58*enter);
}

function divergentBoats(ctx,p,env){
  const x=mix(419,endOfWater(env,30),p), diverge=phase(p,.30,.97);
  for(const side of [-1,1]){
    const a=x-13*side,b=491+side*(7+diverge*27);
    hull(ctx,a,b,1,side===1?1.41:1.58,side===1?'work':'ferry',.16*side*diverge);
    wake(ctx,a-13,b,1,diverge*.36*side,43,env.time,.59);
  }
}

function glassGallery(ctx,p){
  const x=166.5,y=482.9,slide=phase(p,.07,.80),stop=x+14*slide;
  polygon(ctx,[[x,y],[x+17.1,y-.8],[x+16.8,y+5.66],[x,y+6.07]],'#647b7c');
  ctx.save();
  ctx.beginPath();ctx.rect(x-1,y-1,18.2,8);ctx.clip();
  polygon(ctx,[[stop,y+.4],[stop+11,y-.45],[stop+11,y+5.28],[stop,y+5.8]],'#9eada3');
  for(let i=0;i<5;i++)stroke(ctx,[[stop+1+2.4*i,y+.25],[stop+.61+2.4*i,y+5.26]],'#b5beb0',.38);
  feather(ctx,stop+4.2,y+2.47,5.28,.98,'211,224,199',.55);
  ctx.restore();
  sailor(ctx,x+8-1.3*slide,y+6.25,.64,-1);
}

function hatchPlatform(ctx,p){
  const x=149.2,y=634.1,lift=phase(p,.12,.61),take=phase(p,.66,.96);
  polygon(ctx,[[x-6,y],[x+5,y-1],[x+6,y+3],[x-5,y+4]],'#576964');
  const deck=ground(x-2.7*take,y-4.2*lift,-.24);
  polygon(ctx,[deck(-5,-2.6),deck(5,-2.6),deck(5,2.6),deck(-5,2.6)],'#8c9588');
  polygon(ctx,[deck(-3,-2,2.1),deck(3,-2,2.1),deck(3,2,2.1),deck(-3,2,2.1)],'#b49b7c');
  stroke(ctx,[deck(-3,1.9,2.1),deck(3,1.9,2.1),deck(3,1.9,0)],'#a09779',.73);
  sailor(ctx,x-5-3.7*take,y+5.5,.55,1);
}

function washSide(ctx,p,env){
  const x=177,y=502, sweep=phase(p,.03,.91),at=x-16+27*sweep;
  sailor(ctx,151,505,.73);
  curve(ctx,[153,500],[at-5.2,496.9],[at,498.2],'rgba(174,206,205,.65)',.97);
  for(let i=0;i<9;i++){
    const q=(env.time*.85+i*.14)%1;
    feather(ctx,at+i*.79-2.1+q*.73,498.2+15*q,1.80,1.0,'193,218,211',.56*(1-q));
  }
  ripple(ctx,at,516,(env.time*.81)%1,8,.5);
}

function rigOars(ctx,p){
  const x=269,y=648;skiff(ctx,x,y,.41,1.99);
  for(const side of [-1,1]) {
    const put=phase(p,side===1?.52:.15,side===1?.92:.48);
    const a=x+side*(5.5-1.3*put), b=y-6.9+side*1.5+4.7*put;
    stroke(ctx,[[a-5,b-3*(1-put)],[a+4.8,b+3.65+side]],'#a79a7f',.91);
    oval(ctx,a+4.62,b+3.6+side,1.53,.67,'#bdb299',.58);
  }
  sailor(ctx,x-2,y-2,.54+.26*Math.sin(p*Math.PI*2));
}

function foamInShade(ctx,p,env){
  const x=mix(432,endOfWater(env,43),p), y=741-25*p;
  hull(ctx,x,y,1,1.77,'work');
  feather(ctx,x-1,y+4,17.5,3.35,'36,72,83',.46);
  for(let i=0;i<14;i++){
    const q=(p*1.95+i*.081)%1;
    feather(ctx,x+13-61*q,y+4+3.69*Math.sin(i*2.6)+8*q,1.28+3*q,.77,
      '180,207,201',(.21+.32*q)*(1-q)*(.53+.35*Math.sin(i*7+p*9)**2));
  }
}

function latchBox(ctx,p){
  const x=153,y=659, down=phase(p,.08,.49),lock=phase(p,.51,.89);
  polygon(ctx,[[x-4,y-2],[x+5,y-2.74],[x+5,y+1.6],[x-4,y+2.4]],'#929681');
  polygon(ctx,[[x-4,y-2],[x+5,y-2.74],[x+4.65,y-3.44-4.5*(1-down)],[x-3.8,y-2.56-4.76*(1-down)]],'#b7b9a2');
  const turn=lock*1.72+.3*Math.sin(lock*53)*(1-lock);
  stroke(ctx,[[x+2,y-.5],[x+2+.83*Math.cos(turn),y-.5-1.11*Math.sin(turn)]],'#d0c39d',.84);
  sailor(ctx,x-5.4,y+4,.64);
}

function iceCrate(ctx,p,env){
  const x=148,y=637,turn=phase(p,.16,.53);
  sailor(ctx,x-5.42,y+5.08,.49+.37*turn,1);
  const bin=ground(x-2,y-3+.65*Math.sin(turn*2),turn*.41);
  polygon(ctx,[bin(-3,-2,2),bin(3,-2,2),bin(3,2,1.4),bin(-3,2,1.4)],'#9c9f8f');
  for(let i=0;i<12;i++){
    const t=(p-.26-i*.018)*3.2;
    if(t<=0||t>=1)continue;
    oval(ctx,x+1.2+i*.47+4.6*t,y-3.9+3.7*t, .51,.38,'#c9d7d0',t*3.2);
  }
  feather(ctx,x+5.7,y+.68,4.2,1.2,'219,225,213',.38*turn);
}

function gearInChock(ctx,p){
  const x=160.5,y=648.8,go=phase(p,.06,.70),lock=phase(p,.74,.87);
  const bx=x-13+17*go, by=y-.06-1.15*go;
  const pr=ground(bx,by,-.2);
  polygon(ctx,[pr(-3,-2,2.2),pr(3,-2,2.2),pr(3,2,2.2),pr(-3,2,2.2)],'#9ba99e');
  stroke(ctx,[pr(-3,2,2.2),pr(3,2,2.2),pr(3,2,.8)],'#687f75',.69);
  for(const side of [-1,1])oval(ctx,...pr(side*2.27,2,.47),.62,.56,'#556b64');
  stroke(ctx,[[x+6.75,y-1.1],[x+7.45,y-.93-.65*lock]],'#b2a579',.86);
  sailor(ctx,bx-4.35,by+1.18,.67,1);
}

export const waterfrontScenes=[
  action('pilot-match',15,pilotMatch),action('workboat-turn',12,turnWorkboat),
  action('supply-handoff',11,supplyHandoff),action('berth-roller',11,berthRoller),
  action('tandem-kayak',14,tandemKayak),action('low-stern',13,lowStern),
  action('swap-tow-eye',13,swapTowEye),action('mesh-shade',11,meshShade),
  action('silt-trail',14,siltTrail),action('ring-recall',11,ringRecall),
  action('harbor-alternates',16,harborAlternates),action('divergent-boats',15,divergentBoats),
  action('glass-gallery',10,glassGallery),action('hatch-platform',12,hatchPlatform),
  action('wash-side',11,washSide),action('rig-oars',11,rigOars),
  action('foam-in-shade',14,foamInShade),action('latch-box',10,latchBox),
  action('ice-crate',11,iceCrate),action('gear-in-chock',11,gearInChock),
];
