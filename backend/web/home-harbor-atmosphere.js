import { mix, oval, person, phase, polygon, stroke } from './home-harbor-yard-art.js';
import { bird, clamp, curve, feather, hull, ripple, wake, windowed } from './home-harbor-scene-art.js';

const action=(id,duration,draw,options={})=>({id,duration,draw,...options});
const tideRight=(env,margin=55)=>Math.min(772,(env.visibleRight??815)-margin);

function runoffRibbon(ctx,p,env){
  const travel=phase(p,.02,.95), x=141+39*travel,y=759+14*travel;
  for(let i=0;i<25;i++){
    const t=i/25,u=x+41*t,v=y-30*t+3.6*Math.sin(t*8+env.time*.86);
    feather(ctx,u,v,3.7+5.4*t,1.83+t*4,'162,157,114',.43*Math.sin(t*Math.PI)*(1-travel*.72));
  }
  ripple(ctx,143,762,(env.time*.45)%1,14,.44*(1-travel));
}

function cloudOverBoat(ctx,p,env){
  const {x,y}=env.boat;
  const band=mix(x+48,x-60,p);
  ctx.save();
  polygon(ctx,[[x-36,y-10],[x-26,y-24],[x+26,y-24],[x+43,y-11],[x+36,y+9],[x-29,y+9]],'transparent');
  ctx.clip();
  feather(ctx,band,y-6.92,34,24,'29,55,77',.53*Math.sin(Math.PI*p));
  ctx.restore();
}

function streetRain(ctx,p,env){
  const x=58,y=393,power=windowed(p,.06,.96);
  stroke(ctx,[[x,y+4],[x,y-12],[x+1.9,y-13.1]],'#8c9d91',.72);
  feather(ctx,x+2,y-12.2,4.2,3.69,'232,210,148',.65);
  for(let i=0;i<18;i++){
    const t=(env.time*1.12+i*.139)%1,a=x+1.9+(i%6-2.4)*1.63+1.35*t,b=y-11+14*t;
    const lit=.76*(1-t)*power*(.73+.22*env.rain);
    stroke(ctx,[[a,b],[a+.32,b+1.05]],`rgba(213,211,176,${lit})`,.54);
  }
}

function transomFog(ctx,p,env){
  const x=58,y=795,rise=phase(p,.10,.58),thin=phase(p,.62,.95);
  polygon(ctx,[[x-7,y-9.45],[x+6,y-10],[x+6.8,y+2.4],[x-6,y+3.17]],'#677c75');
  ctx.save();ctx.clip();
  const w=6.4+(rise*3.83);
  feather(ctx,x-.5+1.7*thin,y-7.3-1.6*rise,w,3.1,'198,208,192',.59*rise*(1-.90*thin));
  feather(ctx,x+4.12,y-8.20,w*.40,1.70,'206,211,193',.40*rise*(1-thin));
  ctx.restore();
  strideAt(ctx,x+8.7-3.47*rise,y+1.2,env,.68);
}

function strideAt(ctx,x,y,env,arm=.38) {
  person(ctx,x,y,{size:.86,coat:'#a39882',arm,face:1,walk:.72*Math.sin(env.time*7.5)});
}

function coastalFlurry(ctx,p,env){
  const drift=windowed(p,.03,.95,.28),pos=env.time*.39;
  for(let i=0;i<46;i++){
    const t=(pos+i*.112)%1,x=58+(i*73%284)+35*t,y=242+(i*93%94)+35*t;
    feather(ctx,x,y,.84+(i%3)*.23,.70,'204,217,214',.50*drift*Math.sin(Math.PI*t));
  }
}

function tidalPocket(ctx,p,env){
  const x=140,y=933,link=phase(p,.19,.55)-phase(p,.57,.93);
  feather(ctx,x-7,y-2.12,8.58,3.38,'89,132,140',.73);
  feather(ctx,x+8.8,y+.58,10.61,4.36,'104,151,156',.48);
  curve(ctx,[x+7,y+.45],[x-.37,y+1.32],[x-10.58,y-1.7],`rgba(146,184,184,${.64*link})`,.92+3.51*link);
  ripple(ctx,x-5.7,y-2.1,(env.time*.47)%1,6,.68*link);
}

function duckTrain(ctx,p,env){
  const progress=phase(p,0,.94);
  for(let i=0;i<5;i++){
    const t=clamp(progress-i*.071),x=233+75*t-4.8*i,y=802+14*t+11*Math.sin(t*Math.PI*.77)+i*.25;
    const size=i===0?1.34:.72+.05*(i%2);
    oval(ctx,x,y,2.75*size,1.2*size,i===0?'#77867a':'#a69a75',-.1);
    oval(ctx,x+2*size,y-.96*size,.89*size,.70*size,'#8b927f');
    ripple(ctx,x-2.1*size,y+.58,(env.time*.62+i*.131)%1,5*size,.53);
  }
}

function stillDragonfly(ctx,p,env){
  const t=phase(p,.08,.92),x=145+43*t,y=857+3.4*Math.sin(p*10);
  const flutter=Math.sin(env.time*26),hold=windowed(p,.13,.41);
  ctx.save();ctx.translate(x-t*17*hold,y);ctx.rotate(.12+.48*Math.sin(p*7.4));
  stroke(ctx,[[-2.8,-.25],[3.79,0]],'#7a8979',.71);
  for(const side of [-1,1])stroke(ctx,[[.34,0],[-2.86+flutter*.80,side*2.44],[.93,side*1.19]],'rgba(199,214,192,.76)',.60);
  ctx.restore();
}

function schoolScatters(ctx,p,env){
  const x=199,y=843,shade=phase(p,.08,.88),gap=windowed(p,.21,.85,.23);
  feather(ctx,x-24+51*shade,y-1.21,25,5.25,'43,77,93',.39);
  for(let i=0;i<25;i++){
    const a=(i*41%67)/67,b=(i*19%23)/23,side=i%2?1:-1;
    const u=x+58*a-24+gap*side*13.3*Math.sin(a*Math.PI);
    const v=y-3.38+b*13.1+1.43*Math.sin(env.time*2.85+i);
    stroke(ctx,[[u,v],[u+2.13+1.45*a,v-.63*Math.sin(i*6+p*4)]],
      `rgba(179,207,201,${.17+.30*Math.sin(env.time+i)**2})`,.54);
  }
}

function lampMoths(ctx,p,env){
  const x=87,y=749;feather(ctx,x,y-10.1,4.2,4.31,'220,203,150',.58);
  stroke(ctx,[[x,y],[x,y-9.53]],'#798e83',.82);
  for(let i=0;i<8;i++){
    const angle=env.time*(2.4+i*.27)+i*2.3,orbit=1.37+i*.62+1.11*Math.sin(p*8+i);
    feather(ctx,x+Math.cos(angle)*orbit,y-9.83+Math.sin(angle*1.31)*orbit*.71,.59,.54,'230,220,165',.63);
  }
}

function roofVane(ctx,p,env){
  const x=66,y=405,turn=phase(p,.10,.65), overshoot=.52*Math.sin(p*23)*Math.exp(-p*3.6);
  const theta=turn*2.77+overshoot*env.wind;
  stroke(ctx,[[x,y],[x,y-10.1]],'#83988a',1.04);
  stroke(ctx,[[x-5.7*Math.cos(theta),y-9.92-2.9*Math.sin(theta)],
    [x+5.7*Math.cos(theta),y-9.92+2.9*Math.sin(theta)]],'#a8af99',.89);
  polygon(ctx,[[x+4.7*Math.cos(theta),y-10+2.4*Math.sin(theta)],
    [x+1.6*Math.cos(theta),y-12.28+.9*Math.sin(theta)],[x+1.34*Math.cos(theta),y-8.1+.9*Math.sin(theta)]],'#aa866b');
}

function tinyRotorcraft(ctx,x,y,s,env,face){
  ctx.save();ctx.translate(x,y);ctx.scale(face*s,s);
  oval(ctx,.87,-.28,5.29,1.97,'#8b9f9b',-.11);
  oval(ctx,3.21,-1.06,2.07,1.18,'#647e83',-.10);
  stroke(ctx,[[-3.88,-.56],[-10.43,-2.11],[-11.35,-3.29]],'#819997',.84);
  stroke(ctx,[[-.16,-1.82],[-.17,-3.13]],'#838f86',.67);
  stroke(ctx,[[-7.3+Math.sin(env.time*47)*2.8,-3.31],[6.8-Math.sin(env.time*47)*2.8,-3.43]],'#a2b1ab70',.60);
  stroke(ctx,[[-4.29,2.45],[4.16,2.45]],'#7a9090',.64);
  ctx.restore();
}

function coastSurvey(ctx,p,env){
  const t=phase(p,.05,.96),x=mix(tideRight(env,42),255,t),y=318-41*t;
  tinyRotorcraft(ctx,x,y,.78+.29*t,env,-1);
  feather(ctx,x+.42,y+59,12.6,2.37,'52,81,93',.26*(1-t*.59));
}

function officeBlinds(ctx,p){
  const x=90,y=430;
  for(let i=0;i<5;i++){
    const rise=phase(p,.05+i*.108,.27+i*.111),a=x+3.62*i,b=y-i*.41;
    polygon(ctx,[[a,b],[a+2.85,b-.30],[a+2.84,b+2.79],[a,b+3.02]],'#657f7d');
    polygon(ctx,[[a,b],[a+2.85,b-.30],[a+2.84,b+2.79-2.69*rise],[a,b+3.02-2.8*rise]],'#a8b29d');
    feather(ctx,a+1.15,b+1.4,1.12,.87,'205,204,153',.50*rise);
  }
}

function railReflection(ctx,p,env){
  const x=132,y=727;
  for(let i=0;i<14;i++){
    const q=i/13,u=x+3.2*q+2.31*Math.sin(env.time*1.58+i*.71),v=y+64*q;
    const a=.43*Math.sin(Math.PI*q)*(.48+.52*Math.sin(env.time*2+i*.51)**2);
    stroke(ctx,[[u-1.3,v],[u+1.3+.71*Math.sin(p*14+i),v+2.7]],`rgba(159,187,170,${a})`,.82);
  }
}

function lighthouseSweep(ctx,p,env){
  const x=278,y=353,t=phase(p,.05,.97), endX=mix(354,tideRight(env,37),t),endY=361+110*t;
  const beam=ctx.createLinearGradient(x,y,endX,endY);
  beam.addColorStop(0,'rgba(218,219,176,.24)');
  beam.addColorStop(.60,'rgba(192,210,194,.16)');
  beam.addColorStop(1,'rgba(188,211,205,.02)');
  polygon(ctx,[[x,y-.38],[endX,endY-8.9],[endX,endY+9.1],[x,y+.46]],beam);
  feather(ctx,x,y,3.1,2.43,'231,220,155',.68);
}

function stepLandingLights(ctx,p,env){
  const x=79,y=750,up=phase(p,.06,.95);
  for(let i=0;i<4;i++){
    const a=x+3.5*i,b=y-5.8*i,glow=windowed(up,.065+i*.18,.40+i*.174,.12);
    stroke(ctx,[[a-3,b],[a+4,b-.64]],'#8b9b8b',.71);
    feather(ctx,a+1.77,b-1.32,4.2,2.31,'225,204,149',.67*glow);
  }
  strideAt(ctx,x-1.17+13.11*up,y+1.1-20.2*up,env,.35);
}

function dawnShift(ctx,p,env){
  const light=phase(p,.09,.87), x=Math.min(614,tideRight(env,95));
  feather(ctx,x,223,179,17.3,'209,182,147',.43*light);
  feather(ctx,x+18,274,167,29.6,'177,180,153',.27*light);
  for(const [a,b] of [[78,378],[54,430],[87,708],[103,763],[269,355]])
    feather(ctx,a,b,3.25,2.3,'221,192,126',.76*(1-light));
}

function passingSunshaft(ctx,p,env){
  const t=phase(p,.08,.93),x=mix(76,280,t),y=mix(345,499,t);
  ctx.save();ctx.globalCompositeOperation='screen';
  feather(ctx,x,y,34,14.2,'203,183,139',.44*(1-env.rain*.78));
  feather(ctx,x+9,y+21,58,9.6,'200,187,147',.27*(1-env.rain*.60));
  feather(ctx,x+34,y+34,52,10.5,'183,195,165',.18);
  ctx.restore();
}

function shipTakesRain(ctx,p,env){
  const start=tideRight(env,37),x=mix(start,477,p),y=442+9*p, wet=phase(p,.23,.91);
  ctx.save();ctx.globalAlpha*=.95-.28*wet;
  hull(ctx,x,y,-1,2.09,'ferry');
  ctx.restore();
  for(let i=0;i<18;i++){
    const f=(env.time*.81+i*.237)%1, u=x-22+(i*43%49)+3.8*f, v=y-26+31*f;
    const shade=.48*wet*(1-f)*phase(x+20-u,0,17+33*wet);
    stroke(ctx,[[u,v],[u+.61,v+1.52]],`rgba(177,202,196,${shade})`,.52);
  }
  wake(ctx,x+19,y,-1,.05,52,env.time,.51);
}

function gullsFaceWind(ctx,p,env){
  for(let i=0;i<5;i++){
    const x=242+7.1*i,y=361-.31*i,turn=phase(p,.10+i*.10,.39+i*.086);
    const w=.62-.33*Math.sin(turn*Math.PI);
    bird(ctx,x,y-1,w,.04+.12*Math.sin(env.time*7+i)*turn,turn>.53?-1:1);
    stroke(ctx,[[x-.34,y-1],[x-.43,y+1.02]],'rgba(170,153,123,.70)',.44);
  }
}

function cormorantDries(ctx,p,env){
  const x=189,y=457, open=phase(p,.12,.45)-.79*phase(p,.72,.96);
  oval(ctx,x,y+.3,3.2,1.11,'#5c736f');
  oval(ctx,x,y-1.53,1.87,1.10,'#566c67',-.23);
  curve(ctx,[x+1.43,y-1.68],[x+2.41,y-2.51],[x+2.51,y-4.3],'#637770',.67);
  for(const side of [-1,1]){
    const swell=.45*Math.sin(env.time*6+side)*open;
    polygon(ctx,[[x,y-1.42],[x+2.4*side,y-1.61-3.35*open],[x+side*(2.7+4.11*open),y-1.70-3.79*open+swell],
      [x+side*3.13,y-1.67+1.31*open],[x,y-.67]],'#526862');
  }
}

function dripFromLeaf(ctx,p,env){
  const x=75,y=700, mass=phase(p,.06,.49), release=phase(p,.49,.89);
  const tip=[x+8.2,y-8.08+1.45*mass-2.6*release];
  curve(ctx,[x-5.69,y-8.1],[x+2.5,y-11.9],tip,'#88956e',1.55);
  oval(ctx,tip[0]-.88,tip[1]-.65,2.61,.93,'#a7a77d',.29+release*.25);
  oval(ctx,tip[0]+.19,tip[1]+.51+7.3*release,.45+.41*mass,.85+.4*mass,
    `rgba(184,215,207,${.72*(1-release*.73)})`);
  ripple(ctx,tip[0],y+.43,(p-.65)*3.22,4.2,.57);
}

function catSips(ctx,p,env){
  const x=71,y=824,lower=phase(p,.13,.45)-phase(p,.76,.96);
  feather(ctx,x+6.91,y+.89,6,1.83,'84,122,125',.42);
  oval(ctx,x-.24,y-1.54,3.66,1.38,'#888572',-.18);
  oval(ctx,x+2.95+2.12*lower,y-2.12+2.39*lower,1.21,1.03,'#9b9178');
  curve(ctx,[x-3,y-.94],[x-4.82,y-4.48],[x-5.48,y-3.51],'#898772',.77);
  ripple(ctx,x+6.84,y+.72,(env.time*1.6)%1,4,.69*lower);
}

function duckTails(ctx,p,env){
  for(let i=0;i<2;i++){
    const t=windowed(p,.16+.18*i,.65+.21*i,.13),x=174+21*i+7*p,y=692-5.2*p+3.6*i;
    oval(ctx,x,y,3.49-1.15*t,1.51+t*.31,'#879486',-.06-.71*t);
    polygon(ctx,[[x-1,y-1],[x-4.6+1.5*t,y-2.0-1.2*t],[x-1.66,y-.52]],'#798777');
    if(t<.68)oval(ctx,x+2.8,y-1.5,.96,.78,'#8d9e83');
    ripple(ctx,x,y,(env.time*1.07+i*.34)%1,7,.65);
  }
}

function sparrowWash(ctx,p,env){
  const x=64,y=801, per=phase(p,.04,.24),scatter=windowed(p,.24,.71), takeoff=phase(p,.70,.99);
  feather(ctx,x-2,y+1.39,6.1,1.75,'92,132,132',.61);
  bird(ctx,x-7+7.11*per+15*takeoff,y-7.7+7.1*per-18*takeoff,.52,
    .61*scatter*Math.sin(p*85)+takeoff*.56*Math.sin(p*48));
  for(let i=0;i<14;i++) {
    const t=(env.time*.85+i*.15)%1;
    feather(ctx,x+6*(i%2?1:-1)*t,y-2.8*Math.sin(Math.PI*t)+.72*Math.sin(i),.62,.48,
      '198,221,209',.56*scatter*(1-t));
  }
}

function eaveBats(ctx,p,env){
  for(let i=0;i<3;i++){
    const t=clamp((p-.085*i)/.81),x=68+74*t+i*5,y=551-47*t+6.8*Math.sin(t*22+i);
    const flap=.77*Math.sin(env.time*11.1+i*1.79);
    curve(ctx,[x-3.6,y-2.2*flap],[x-1.85,y-1.69-3.73*flap],[x,y],'#586c72',.84);
    curve(ctx,[x+3.85,y-2.12*flap],[x+2.09,y-1.83-3.57*flap],[x,y],'#52686c',.80);
    oval(ctx,x,y,.55,.51,'#4f666a');
  }
}

function headlandHelicopter(ctx,p,env){
  const t=phase(p,.01,.99),x=109+119*t,y=273-40*t+1.6*Math.sin(p*9);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,1536,1024);ctx.rect(89,248,58,83);ctx.clip('evenodd');
  tinyRotorcraft(ctx,x,y,.64,env,1);
  ctx.restore();
}

function rooftopCart(ctx,p){
  const t=phase(p,.07,.92),x=62+78*t,y=412-6.7*t;
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,1536,1024);
  ctx.rect(77,398,15,29);ctx.rect(108,399,17,26);ctx.clip('evenodd');
  polygon(ctx,[[x-4.7,y],[x+4.2,y-.19],[x+3.73,y-2.21],[x-3.2,y-2.39]],'#a2ac9e');
  stroke(ctx,[[x-4.48,y-2.26],[x+3.82,y-2.53]],'#c3c4b0',.57);
  ctx.restore();
}

function irisResponse(ctx,p,env){
  const {x,y}=env.gimbal, glare=phase(p,.21,.52)-phase(p,.63,.93);
  ctx.save();ctx.translate(x,y+.51);
  ctx.beginPath();ctx.ellipse(0,0,2.22,1.99,.10,0,Math.PI*2);ctx.clip();
  const radius=1.55-.88*glare;
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.35*glare;
    const b=a+Math.PI/3;
    polygon(ctx,[[2.25*Math.cos(a),2.25*Math.sin(a)],[2.34*Math.cos(b),2.34*Math.sin(b)],
      [radius*Math.cos(b+.09),radius*Math.sin(b+.09)],[radius*Math.cos(a+.38),radius*Math.sin(a+.38)]],
      i%2?'#5e7880':'#425f69');
  }
  feather(ctx,-.44,-.62,.58,.51,'204,219,207',.55*(1-.36*glare));
  ctx.restore();
}

function horizonRunningLights(ctx,p,env){
  const end=tideRight(env,38);
  for(let i=0;i<3;i++){
    const x=mix(363+51*i,end-22*i,phase(p,.03,.98)),y=337+12*i+6.8*p;
    ctx.save();ctx.globalAlpha*=.46;hull(ctx,x,y,1,.73+i*.082,'work');ctx.restore();
    feather(ctx,x-3.33,y-4.32,2.49,1.53,i%2?'202,217,157':'230,191,139',.77);
    feather(ctx,x-2.6,y+1.53,1.69,.68,'208,203,159',.46*Math.sin(env.time*3+i)**2);
  }
}

function glassLift(ctx,p,env){
  const x=65,y=326,up=.43*phase(p,.05,.38)+.57*phase(p,.54,.98);
  const top=y-30;
  polygon(ctx,[[x-1.53,top],[x+2.49,top-1.12],[x+2.51,y+1.02],[x-1.62,y+1.60]],'#77918c93');
  for(let i=1;i<7;i++)stroke(ctx,[[x-1.48,y-i*4.4],[x+2.43,y-i*4.4-.63]],'#91a79897',.38);
  feather(ctx,x+.61,y-27.45*up,2.02,1.43,'214,197,151',.80);
}

function windowWalker(ctx,p){
  const x=84,y=447,travel=phase(p,.08,.93), shadow=x-2+21*travel;
  for(let i=0;i<5;i++){
    const a=x+4*i,b=y-.45*i,dim=1-phase(Math.abs(a-shadow),0,4.58);
    polygon(ctx,[[a,b],[a+3.05,b-.33],[a+3.05,b+2.47],[a,b+2.88]],i%2?'#aeac8f':'#a5ab8e');
    feather(ctx,a+1.43,b+1.05,1.04,1.29,'217,197,143',.59*(1-dim));
    oval(ctx,a+1.42,b+1.23,1.03*dim,1.16,`rgba(66,83,76,${dim*.54})`);
  }
}

export const atmosphereScenes=[
  action('runoff-ribbon',12,runoffRibbon,{condition:'afterRain'}),
  action('cloud-over-boat',13,cloudOverBoat),
  action('street-rain',12,streetRain,{condition:'rain'}),
  action('transom-fog',11,transomFog,{condition:'afterRain'}),
  action('coastal-flurry',13,coastalFlurry),action('tidal-pocket',13,tidalPocket),
  action('duck-train',14,duckTrain),action('still-dragonfly',11,stillDragonfly),
  action('school-scatters',12,schoolScatters),action('lamp-moths',12,lampMoths,{condition:'dusk'}),
  action('roof-vane',11,roofVane),action('coast-survey',14,coastSurvey),
  action('office-blinds',12,officeBlinds),action('rail-reflection',12,railReflection),
  action('lighthouse-sweep',13,lighthouseSweep,{condition:'dusk'}),
  action('step-landing-lights',11,stepLandingLights,{condition:'dusk'}),
  action('dawn-shift',14,dawnShift,{condition:'daylight'}),action('passing-sunshaft',13,passingSunshaft),
  action('ship-takes-rain',15,shipTakesRain,{condition:'rain'}),action('gulls-face-wind',10,gullsFaceWind),
  action('cormorant-dries',11,cormorantDries),action('drip-from-leaf',11,dripFromLeaf,{condition:'afterRain'}),
  action('cat-sips',10,catSips),action('duck-tails',11,duckTails),
  action('sparrow-wash',11,sparrowWash,{condition:'afterRain'}),action('eave-bats',12,eaveBats,{condition:'dusk'}),
  action('headland-helicopter',13,headlandHelicopter),action('rooftop-cart',11,rooftopCart),
  action('iris-response',8,irisResponse),action('horizon-running-lights',13,horizonRunningLights,{condition:'dusk'}),
  action('glass-lift',13,glassLift),action('window-walker',11,windowWalker,{condition:'dusk'}),
];
