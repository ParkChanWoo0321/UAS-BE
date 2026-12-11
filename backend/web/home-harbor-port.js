import { box, ground, mix, oval, pallet, person, phase, polygon, stroke, vehicle } from './home-harbor-yard-art.js';
import { clamp, curve, feather, gait, heading, rampFabric, windowed } from './home-harbor-scene-art.js';

const metal = ['#747b75','#505c59','#a1a494'];
const wood = ['#9b8567','#706452','#b8a88a'];

function cabBoarding(ctx,p,env) {
  const door=phase(p,.23,.38)-phase(p,.61,.76), board=phase(p,.42,.60);
  const approach=phase(p,.06,.23), leave=phase(p,.77,.99);
  const x=58+26*leave,y=872-38*leave,yaw=heading(14,-20),pr=vehicle(ctx,x,y,yaw,'truck',{scale:1.14});
  const foot=pr(3.2,3.15-1.1*board,2.65*board);
  ctx.save();ctx.globalAlpha*=1-board;
  person(ctx,mix(x-8,foot[0],approach),mix(y+4,foot[1],approach),
    {size:1.04,arm:.61,face:1,walk:gait(env.time,approach>0&&approach<1)});
  ctx.restore();
  if(door>.005) {
    const a=pr(4.02,2.45,1.72), b=pr(4.02,2.45,4.15);
    const open=pr(2.08+1.38*door,2.45+2.65*door,3.94);
    polygon(ctx,[a,b,open,[open[0]-.24,open[1]+2.29]],'#a3a598');
    stroke(ctx,[[b[0],b[1]+.72],[open[0]-.16,open[1]+.75]],'#667d7d',.77);
    stroke(ctx,[pr(2.2,2.65,.89),pr(4.1,2.65,.89)],'#929489',.74);
  }
}

function signalHoist(ctx,p,env) {
  const x=238,y=353,up=phase(p,.13,.77);
  const level=y-5-up*15-.39*Math.sin(up*32), tie=phase(p,.77,.88);
  const away=phase(p,.87,.99);
  stroke(ctx,[[x,y],[x+.2,330.4]],'#a4a79a',1.11);
  curve(ctx,[x+.55,331.3],[x+2.2-tie,344.3],[x-1.15-tie,351.3],'#b0af9e',.56);
  const gust=Math.sin(env.time*3.4)*(.7+.46*env.wind);
  polygon(ctx,[[x+.6,level],[x+4,level+.28+gust*.43],[x+7.9,level-1.17+gust],
    [x+7.4,level+1.45+gust*.9],[x+4.1,level+2.65+gust*.43],[x+.54,level+2.35]],'#a3715e');
  stroke(ctx,[[x+.8,level+.85],[x+4.1,level+1.19+gust*.43],[x+7.55,level-.15+gust]],'#cec19f',.62);
  person(ctx,x-2-10*away,y+.2+2*away,{size:.87,face:away>0?-1:1,arm:.4+.44*(1-tie)*Math.sin(up*54),
    walk:gait(env.time,away>0&&away<1)});
}

function handLamp(ctx,p,env) {
  const t=phase(p,.04,.94), x=85+31*t,y=803+24*t;
  const hidden=windowed(t,.29,.60,.08), sx=x+1.6,sy=y-2.2;
  ctx.save();
  ctx.beginPath();ctx.moveTo(72,802);ctx.lineTo(115,807);ctx.lineTo(118,836);ctx.lineTo(77,847);ctx.closePath();ctx.clip();
  feather(ctx,sx+4.2,sy+6.3,10,3.9,'235,204,140',.40);
  feather(ctx,sx+3.0,sy+4.9,4.4,1.8,'223,192,134',.44);
  ctx.restore();
  ctx.save();ctx.globalAlpha*=1-hidden;
  person(ctx,x,y,{size:1.05,arm:.46,face:1,walk:gait(env.time,true),coat:'#949082'});
  feather(ctx,sx,sy,2.25,1.35,'240,215,162',.72);ctx.restore();
}

function foldingCanopy(ctx,p,env) {
  const x=41,y=806, folded=phase(p,.14,.70), spread=1-folded;
  const sway=.42*Math.sin(env.time*3.3)*env.wind;
  stroke(ctx,[[x,y-8],[x+19,y-10]],'#84887c',.8);
  for(const i of [0,18]) stroke(ctx,[[x+i+6*spread,y+i*-.083+2.1*spread],[x+i,y-9-i*.10]],'#77796d',.73);
  polygon(ctx,[[x,y-8],[x+19,y-10],[x+19+6*spread,y-9+5.5*spread+sway],
    [x+6*spread,y-7+5.5*spread+sway]],'#adaa90');
  rampFabric(ctx,[x+6*spread,y-6+5.7*spread],[x+19+6*spread,y-7.6+5.4*spread],.89*spread,'#99957d',env.time*2);
  person(ctx,x+15+4*spread,y+4,{size:.98,arm:.71,face:-1});
}

function weighbridge(ctx,p,env) {
  const x=84,y=852,yaw=heading(8,-35),plate=ground(x,y,yaw,1.12);
  const enter=phase(p,.06,.32), leave=phase(p,.65,.97);
  box(ctx,plate,-15,14,7.3,0,.35,metal);
  for(const edge of [-1,1]) stroke(ctx,[plate(-15,edge*3.6,.42),plate(14,edge*3.6,.42)],'#ada58e',.61);
  const [a,b]=plate(2,5.2);
  stroke(ctx,[[a,b],[a,b-4.4]],'#787d72',.79);
  const settled=phase(p,.47,.59);
  feather(ctx,a,b-4.1,1.65,1.42,settled>.5?'173,207,148':'226,151,87',.68);
  oval(ctx,a,b-4.03,.63,.61,settled>.5?'#a5bd94':'#b2886f');
  const [vx,vy]=plate(-26+26*enter+24*leave,0);
  vehicle(ctx,vx,vy,yaw,'truck',{scale:1.10,compression:.07*Math.sin(env.time*7)*windowed(enter,.1,.95)});
}

function mirrorTraffic(env) {
  for (const vehicle of env.photoElement.querySelectorAll('.patrol-city-car .patrol-quay-vehicle')) {
    const point = env.point(vehicle);
    if (point.y > 268 && point.y < 315 && point.x > 99 && point.x < 124) return point;
  }
}

function blindMirror(ctx,p,env) {
  const a=[120,279], x=a[0],y=a[1]-8.3;
  stroke(ctx,[a,[x,y]],'#888e81',.72);
  oval(ctx,x,y,3.25,2.43,'#6f7b74',-.15);
  const car=mirrorTraffic(env);
  ctx.save();
  ctx.beginPath();ctx.ellipse(x,y,2.81,2.02,-.15,0,Math.PI*2);ctx.clip();
  const glass=ctx.createLinearGradient(x-2,y-2,x+2,y+2);
  glass.addColorStop(0,'#afb8aa');glass.addColorStop(.52,'#6d837c');glass.addColorStop(1,'#687771');
  ctx.fillStyle=glass;ctx.fillRect(x-3.5,y-3,7,6);
  if (car) {
    const cx=x-2.45+5.1*(car.y-268)/47, cy=y+.68-.28*(car.x-105)/16;
    polygon(ctx,[[cx-1.4,cy+.58],[cx-1.02,cy-.64],[cx+.69,cy-.8],[cx+1.2,cy+.14],[cx+.85,cy+.80]],'#d1cdb5');
    stroke(ctx,[[cx-.66,cy-.22],[cx+.45,cy-.38]],'#647a7b',.45);
  }
  ctx.restore();
}

function lightMast(ctx,p,env) {
  const x=91,y=787, lift=phase(p,.13,.61), power=phase(p,.61,.72), second=phase(p,.70,.84);
  const pr=ground(x,y,-.18,.94);
  box(ctx,pr,-3.5,3.5,3.9,0,2.65,metal);
  const top=6+18*lift;
  stroke(ctx,[pr(1.1,0,2.5),pr(1.1,0,top)],'#989c8b',.93);
  stroke(ctx,[pr(-1.5,0,top),pr(3.6,0,top)],'#929889',.8);
  for(const [u,on] of [[-1.35,power],[3.4,second]]) {
    const [a,b]=pr(u,0,top-.3);
    oval(ctx,a,b,1.09,.69,'#68736b');
    feather(ctx,a,b,3.2,2.5,'237,213,151',.82*on);
    feather(ctx,a+2,y+8+u*.76,13,5.65,'225,205,154',.33*on*(.42+env.dusk));
  }
}

function windblownCap(ctx,p,env) {
  const x=68,y=908;
  const lost=phase(p,.12,.48), fetch=phase(p,.33,.73), pick=phase(p,.72,.86), move=phase(p,.88,1);
  const manX=x+10.7*fetch+4.2*move,manY=y-14.2*fetch+3.3*move;
  const capX=x+1+11.8*lost,capY=y-6.8-8.8*lost-(2.3*Math.sin(Math.PI*lost)-3.8*lost);
  person(ctx,manX,manY,{size:1.08-.2*windowed(p,.72,.91,.05),face:1,
    walk:gait(env.time,fetch>0&&fetch<1),arm:-.51*windowed(p,.68,.87,.08),
    hat:lost===0||pick===1?'#b5a37f':'#837a6d'});
  if(lost>0&&pick<1) {
    ctx.save();ctx.translate(mix(capX,manX+1.55,pick),mix(capY,manY-5.37,pick));
    ctx.rotate(.41+5.2*lost);oval(ctx,0,0,1.39,.65,'#b0a580');
    oval(ctx,.85,.21,1.02,.34,'#8f8e76');ctx.restore();
  }
}

function forkliftBlue(ctx,p,env) {
  const travel=phase(p,.02,.96), turn=phase(p,.28,.60);
  const x=97+6*travel-18*turn,y=747+23*travel-5*turn;
  const yaw=heading(6-24*turn,18);
  const pose=ground(x,y,yaw,1.02), spot=pose(10.5,0);
  ctx.save();
  ctx.beginPath();ctx.moveTo(75,757);ctx.lineTo(100,742);ctx.lineTo(107,769);
  ctx.lineTo(88,786);ctx.lineTo(75,774);ctx.closePath();ctx.clip();
  feather(ctx,...spot,3.55,1.9,'94,150,201',.66-.33*env.rain);
  feather(ctx,...spot,1.2,.9,'145,191,222',.46);
  ctx.restore();
  if(travel>.27) vehicle(ctx,x,y,yaw,'forklift',{scale:1.02,cargo:false});
}

function netMending(ctx,p,env) {
  const spread=phase(p,.03,.42), shake=windowed(p,.38,.74), set=phase(p,.78,.99);
  const x=119,y=621, wide=7.9*spread;
  const bow=2.9+1.8*set+Math.sin(p*73)*shake;
  for(let i=0;i<7;i++) {
    const t=i/6;
    curve(ctx,[x-wide*(1-t),y-2.05],[x+wide*(2*t-1),y+bow],[x+wide*t,y-1.6],
      `rgba(123,133,105,${.43+.1*Math.sin(i*8)})`,.56);
  }
  for(const side of [-1,1]) person(ctx,x+side*(2+wide*.87),y+1.35,
    {size:.87,face:-side,arm:.47-.26*set,walk:gait(env.time,spread>0&&spread<1)});
}

function railingPaint(ctx,p,env) {
  const x=111,y=709,h=24, travel=phase(p,.11,.88), end=x-6*travel;
  stroke(ctx,[[x,y-3],[x-6,y+h-3]],'#657976',.82);
  stroke(ctx,[[x,y-3],[end,y-3+travel*h]],'#b6bcac',.98);
  for(const i of [0,.36,.73,1]) stroke(ctx,[[x-6*i,y+h*i],[x-6*i,y+h*i-4.3]],'#7d8b83',.65);
  const wx=end-2.55,wy=y+travel*h+1.0;
  person(ctx,wx,wy,{size:.91,arm:.68,face:1,walk:gait(env.time,travel>0&&travel<1)});
  stroke(ctx,[[wx+1.27,wy-3.3],[end,wy-4.65]],'#a7a38b',.59);
  oval(ctx,end,wy-4.56,.76,.42,'#bdc1ab');
}

function shorePower(ctx,p,env) {
  const x=124,y=647, t=phase(p,.08,.70), connected=phase(p,.65,.79);
  const plug=[x+4+17*t,y-4.5+3.15*t];
  box(ctx,ground(x-5,y+.9,-.18),-1.65,1.65,2.7,0,4.4,metal);
  curve(ctx,[x-4,y-1],[x+2+4.4*t,y+5.1-t*1.8],plug,'#45585d',1.22);
  curve(ctx,[x-4,y-1.34],[x+2+4.4*t,y+4.75-t*1.8],plug,'#9da39a',.35);
  oval(ctx,...plug,1.09,.66,'#78908a');
  person(ctx,x-1+t*6.2,y+1.1-t,{size:.91,arm:.63,face:1,walk:gait(env.time,t>0&&t<1)});
  feather(ctx,x+22,y-2.1,2.9,1.5,'177,219,155',.81*connected);
}

function wheelChock(ctx,p,env) {
  const stop=phase(p,.04,.26), depart=phase(p,.80,.97), x=62+9*stop+9*depart,y=923-12*stop-15*depart;
  const yaw=heading(9,-13), pr=vehicle(ctx,x,y,yaw,'truck',{scale:1.15});
  const chock=phase(p,.27,.49)-phase(p,.67,.79);const at=pr(-4.45,2.52);
  const a=at[0]-3+2.7*chock,b=at[1]+1-.55*chock;
  if (p>.25 && p<.80) polygon(ctx,[[a-1,b+.4],[a+1.24,b+.5],[a+.5,b-1.25]],'#b29760');
  person(ctx,at[0]-3.5,at[1]+2.2,{size:1.0-.21*windowed(p,.34,.79),face:1,arm:-.41+.32*chock,
    walk:gait(env.time,p<.20||p>.83)});
}

function cargoLift(ctx,p,env) {
  const x=168,y=427, bottom=453, travel=phase(p,.07,.62), unpack=phase(p,.68,.98);
  const level=mix(y,bottom,travel);
  for(const a of [x-2.1,x+12.4]) stroke(ctx,[[a,y-3],[a,bottom+.7]],'#91998e',1.1);
  const pr=ground(x+5.5,level,-.12);
  box(ctx,pr,-6.7,6.7,5.4,0,.76,metal);
  pallet(ctx,pr,1-6.9*unpack,.78);
  stroke(ctx,[[x-1.2,level-.38],[x-1.2,level-5.26],[x+12.1,level-6.17],[x+12.1,level-1.53]],'#9da492',.68);
  person(ctx,x+2-8*unpack,bottom+1.55,{size:.84,face:-1,arm:.4,walk:gait(env.time,unpack>0&&unpack<1)});
}

function ratchetStrap(ctx,p,env) {
  const x=88,y=877, pr=vehicle(ctx,x,y,heading(6,-18),'truck',{scale:1.17});
  const tight=phase(p,.13,.74);
  box(ctx,pr,-5.7,-.4,4.75,2.19,5.57,wood);
  const a=pr(-3.72,-2.52,2.3),b=pr(-3.72,-2.47,5.72), c=pr(-3.72,2.59,5.77), d=pr(-3.72,2.68,2.41);
  stroke(ctx,[a,b,c],'#b29e75',.92);
  curve(ctx,c,[c[0]+5*(1-tight),c[1]+3.4],d,'#c2a36e',.94);
  person(ctx,d[0]+2.4,d[1]+3.25,{size:.96,arm:.32+.45*Math.sin(tight*38)*(1-tight),face:-1,walk:gait(env.time,false)});
}

function safetyCones(ctx,p,env) {
  const distance=phase(p,.06,.46)-phase(p,.68,.96);
  const x=96-14*distance,y=784+36*distance;
  person(ctx,x,y,{size:1.02,face:p>.68?1:-1,arm:.55,walk:gait(env.time,distance>0&&distance<1)});
  for(let i=0;i<4;i++) {
    const f=[.13,.21,.29,.40][i];
    if(p<f||p>.98-i*.069) continue;
    const t=i/3, cx=94-11.5*t,cy=787+30*t;
    polygon(ctx,[[cx-1.2,cy+.12],[cx+1.27,cy-.04],[cx+.3,cy-2.18]],'#b7815c');
    stroke(ctx,[[cx-.43,cy-.67],[cx+.55,cy-.71]],'#d7c4a5',.58);
  }
}

function rollingDrum(ctx,p,env) {
  const roll=phase(p,.09,.64), upright=phase(p,.62,.86), x=66+15*roll,y=812-12*roll;
  person(ctx,x-3.1,y+1.2,{size:.99,arm:.62,walk:gait(env.time,roll>0&&roll<1)});
  ctx.save();ctx.translate(x,y);ctx.rotate(.21-upright*1.73);
  polygon(ctx,[[-2.4,-1.8],[2.4,-1.7],[2.3,1.6],[-2.4,1.81]],'#7c8172');
  oval(ctx,2.4,0,1.15,1.73,'#9b9a81',.11);
  oval(ctx,2.6,.07,.49,.83,'#717c71');
  for(let i=0;i<2;i++) {
    const ridge=Math.sin(roll*28+i*3.14)*1.15;
    stroke(ctx,[[-2.2,ridge],[2.2,ridge-.09]],'#a2a28e',.40);
  }
  ctx.restore();
}

function hangingScale(ctx,p,env) {
  const lift=phase(p,.06,.44), damp=phase(p,.49,.91), x=222,y=352;
  const lever=Math.sin(p*28)*2.6*lift*(1-damp);
  const pr=ground(x+lever,y-.7,-.08);
  stroke(ctx,[[x-9,y+7],[x-9,y-15],[x+4,y-15]],'#78827a',.87);
  stroke(ctx,[[x+3,y-15],[x+2,y-12],[x+lever,y-12+7*(1-lift)]],'#9c9e83',.74);
  oval(ctx,x+2,y-12.9,1.34,1.53,'#c1b799');
  const load=.80+4.7*lift;
  for(const [a,b] of [[-3.7,-2],[3.7,2]]) stroke(ctx,[[x+lever,y-12+7*(1-lift)],pr(a,b,load)],'#7a8275',.52);
  pallet(ctx,pr,0,load);
  person(ctx,x+7,y-3.2,{size:.87,arm:.67,face:-1,walk:gait(env.time,false)});
}

function creeperMechanic(ctx,p,env) {
  const x=77,y=814,yaw=heading(8,-17), inOut=phase(p,.08,.32)-phase(p,.65,.92);
  const pr=ground(x,y,yaw,1.09); const [a,b]=pr(-2,7.4-6.6*inOut);
  oval(ctx,a,b+.31,3.7,1,'#4e5652a3');
  stroke(ctx,[[a-4,b+1.4],[a+3.4,b-2]],'#8c8b77',1.65);
  stroke(ctx,[[a-3,b+.81],[a-.4,b+.45],[a+2.23,b-1.39]],'#686f67',1.27);
  oval(ctx,a+2.81,b-1.69,.79,.70,'#ae9680');
  feather(ctx,a+2.8,b-2.3,3.35,1.64,'224,207,153',.54+.11*Math.sin(env.time*4.7));
  vehicle(ctx,x,y,yaw,'truck',{scale:1.09});
}

function accessChain(ctx,p,env) {
  const a=[113.6,812.5],b=[111.4,829.9], sway=1.75*Math.sin(p*36)*(1-p)*env.wind;
  for(const [x,y] of [a,b]) {
    stroke(ctx,[[x,y+4.4],[x,y]],'#787d72',1.12);
    oval(ctx,x,y,.81,.61,'#b2ae99');
  }
  const links=[];
  for(let i=0;i<=12;i++) {
    const t=i/12, slack=Math.sin(t*Math.PI);
    links.push([mix(a[0],b[0],t)+slack*(.50+sway),mix(a[1],b[1],t)+slack*2.5]);
  }
  stroke(ctx,links,'#666f65',.86);
  for(let i=1;i<links.length;i+=2) oval(ctx,...links[i],.49,.43,'#aaab97');
}

const scene = (id,duration,draw,options={}) => ({id,duration,draw,...options});
export const portScenes = [
  scene('cab-boarding',12,cabBoarding),
  scene('weighbridge',16,weighbridge),
  scene('signal-hoist',14,signalHoist),
  scene('wheel-chock',13,wheelChock),
  scene('shore-power',14,shorePower),
  scene('rolling-drum',11,rollingDrum),
  scene('folding-canopy',13,foldingCanopy),
  scene('cargo-lift',15,cargoLift),
  scene('ratchet-strap',13,ratchetStrap),
  scene('windblown-cap',13,windblownCap),
  scene('net-mending',12,netMending),
  scene('safety-cones',16,safetyCones),
  scene('railing-paint',14,railingPaint),
  scene('hanging-scale',13,hangingScale),
  scene('creeper-mechanic',13,creeperMechanic),
  scene('hand-lamp',13,handLamp,{condition:'dusk'}),
  scene('light-mast',15,lightMast,{condition:'dusk'}),
];
export const portDetails = [
  scene('forklift-blue',12,forkliftBlue,{condition:'dusk'}),
  scene('blind-mirror',12,blindMirror,{ready:env=>Boolean(mirrorTraffic(env))}),
  scene('access-chain',10,accessChain),
];
