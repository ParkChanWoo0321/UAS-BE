import { box, ground, mix, oval, pallet, person, phase, polygon, stroke, trailer, vehicle } from './home-harbor-yard-art.js';
import { clamp, curve, feather, gait, heading, ripple, windowed } from './home-harbor-scene-art.js';

const iron=['#7a827c','#575f5b','#a6a89a'];
const timber=['#a28a6d','#796953','#beb096'];
const rubber=['#626f70','#485858','#7d8980'];
const paint=['#a2715b','#7b6152','#b99070'];
const turn=(dx,dy)=>heading(dx,dy);
const pass=(p,a=.06,b=.94)=>phase(p,a,b);

function worker(ctx,x,y,env,options={}) {
  const {moving=false, ...pose}=options;
  person(ctx,x,y,{size:.97,walk:gait(env.time,moving),...pose});
}

function crate(ctx,pr,x,z=0) {
  box(ctx,pr,x-2.1,x+2.1,3.35,z,z+2.2,timber);
  stroke(ctx,[pr(x-1.3,1.63,z+1.55),pr(x-.39,1.63,z+1.55)],'#766854',.52);
}

function liftBoat(ctx,p,env) {
  const rise=phase(p,.12,.81),x=149,y=851-16*rise;
  // Both posts are on the paved quay. The arm projects past the seawall.
  stroke(ctx,[[108.5,847.2],[108.5,819],[124.5,818.6],[160,825]],'#84918a',1.73);
  stroke(ctx,[[121.4,846],[124.5,818.6],[139,821.8],[120.9,834]],'#9ba49a',1.04);
  stroke(ctx,[[108.5,819],[109.7,830],[133.4,822.1]],'#788a84',.69);
  for(const side of [-1,1])curve(ctx,[146+side*8.2,824],[x+side*9,y+4.2],[x+side*13,y-3],'#a8a287',.83);
  polygon(ctx,[[x-16,y-2],[x+12,y-4],[x+16,y-1],[x+9,y+3],[x-14,y+2]],'#abb5a6');
  polygon(ctx,[[x-5,y-3],[x-3,y-8],[x+4,y-7],[x+7,y-3]],'#cecbbc');
  for(let i=0;i<7;i++){
    const t=(env.time*.91+i*.162)%1;
    feather(ctx,x-12+i*3.6,y+2+11*t,1.1,.74,'181,207,200',.54*rise*(1-t));
  }
}

function grainChute(ctx,p,env) {
  const x=248,y=354,flow=windowed(p,.27,.82,.09), level=phase(p,.29,.72);
  const pr=vehicle(ctx,x,y,-.10,'truck',{scale:1.38});
  stroke(ctx,[[239,333],[239.5,338],[242,346]],'#999988',3.4);
  stroke(ctx,[[239.5,332.8],[240.1,337.9],[242.6,345.6]],'#bcb399',1.25);
  box(ctx,pr,-6.1,.25,4.6,2.2,2.25+level*2.2,timber);
  for(let i=0;i<15;i++){
    const t=(env.time*1.85+i*.142)%1;
    feather(ctx,242.1+Math.sin(i*23)*1.35,345.9+t*(6-2*level),.67,.68,'208,176,115',flow*.62);
  }
  feather(ctx,242.9+2.5*level,350.0,7,1.9,'175,151,112',flow*.43);
}

function stretchWrap(ctx,p,env) {
  const x=72,y=883, t=phase(p,.13,.86), yaw=t*Math.PI*3.3;
  oval(ctx,x,y,7.1,3,'#676c61',-.12);
  pallet(ctx,ground(x,y,yaw,1.38),0,.62);
  const pr=ground(x,y,yaw,1.38), high=.84+2.67*t;
  for(let i=0;i<7;i++) {
    const z=.84+i*Math.max(.16,high-.84)/7;
    stroke(ctx,[pr(-2.34,-1.82,z),pr(-2.34,1.87,z),pr(2.34,1.87,z)],'rgba(204,209,190,.27)',.66);
  }
  curve(ctx,pr(-1.8,1.85,high),[x+7,y-1.9-high],[x+9,y-2-high],'#c9cdb9',.57);
  worker(ctx,x+10,y+1.45,env,{face:-1,arm:.67});
}

function weldingGlow(ctx,p,env) {
  const x=64,y=809, beat=windowed(p,.22,.77,.16)*(.82+.17*Math.sin(p*58));
  worker(ctx,x+1.1,y+2.27,env,{size:.76,face:-1,arm:-.46,hat:'#646d67'});
  stroke(ctx,[[x-5,y],[x+5,y-1.04]],'#858e84',.62);
  feather(ctx,x-1,y-1.05,5.7,2.8,'245,213,162',.68*beat);
  for(let i=0;i<7;i++){
    const t=(env.time*1.4+i*.148)%1;
    feather(ctx,x-1+((i%4)-1.7)*2.3*t,y-1.15-2.4*Math.sin(t*Math.PI)+t*2.3,
      .79,.55,'236,187,128',.71*beat*(1-t));
  }
}

function stackTotes(ctx,p,env) {
  const x=97,y=794,pr=ground(x,y,-.21);
  const loop=p*3.85, lift=phase(loop%1,.11,.42), onto=phase(loop%1,.48,.85), count=Math.floor(loop);
  for(let i=0;i<=count;i++)crate(ctx,pr,0,i*1.82);
  if(count<3){
    const cargo=ground(x+7.2*(1-onto),y+1.7*(1-onto),-.22);
    crate(ctx,cargo,0,mix(3.2+lift*3.75,(count+1)*1.82,onto));
  }
  worker(ctx,x+8.4-3.1*onto,y+3.26,env,{face:-1,arm:.45+.41*lift});
}

function widenForks(ctx,p,env) {
  const spread=phase(p,.16,.58), advance=phase(p,.65,.96),x=71+13*advance,y=859-10*advance;
  const pr=vehicle(ctx,x,y,turn(13,-10),'tractor',{scale:1.08});
  const width=.83+1.46*spread;
  stroke(ctx,[pr(3.1,-2.8,3.1),pr(3.1,2.8,3.1)],'#8c8270',1.75);
  for(const s of [-1,1])stroke(ctx,[pr(3.45,s*width,3.5),pr(3.45,s*width,.58),pr(9.6,s*width,.58)],'#79827a',.88);
  box(ctx,ground(91,843,turn(13,-10)),-4.4,4.4,7.15,.19,.79,timber);
  worker(ctx,x-2.3,y+4.1,env,{size:.77,face:1,arm:.53,moving:advance>0&&advance<1});
}

function outriggers(ctx,p,env) {
  const x=249,y=355, pr=vehicle(ctx,x,y,-.10,'truck',{scale:1.35});
  const reach=phase(p,.10,.42), down=phase(p,.45,.86);
  for(const side of [-1,1]) {
    const out=side*(2.2+4.4*reach);
    stroke(ctx,[pr(-4.58,1.55*side,1.95),pr(-4.58,out,1.95)],'#8f9b91',1.26);
    stroke(ctx,[pr(-4.58,out,1.95),pr(-4.58,out,1.95-1.87*down)],'#7c8984',1.11);
    const [a,b]=pr(-4.58,out,1.95-1.87*down);
    oval(ctx,a,b,1.34,.57,'#62716a',-.18);
  }
  box(ctx,pr,-5.9,-2.2,4.7,2.2,4.15,iron);
  worker(ctx,x-7.4,y+6.4,env,{size:.83,arm:.75,face:1});
}

function stripCurtain(ctx,p,env) {
  const x=34,y=772,progress=pass(p), pr=vehicle(ctx,x+15*progress,y+12*progress,turn(15,12),'van',{scale:1.07});
  const truck=pr(0,0,1.2);
  polygon(ctx,[[x-8,y-11],[x+10,y-12],[x+10,y+.5],[x-8,y+2]],'rgba(46,65,68,.38)');
  for(let i=0;i<9;i++) {
    const u=x-7.9+i*2.02, displacement=2.8*windowed(progress,.17+i*.019,.79+i*.012,.19);
    stroke(ctx,[[u,y-11-i*.14],[u+displacement*.36,y-4],[u+displacement,y+1.45-i*.13]],
      i%3?'rgba(172,197,185,.64)':'rgba(192,205,190,.70)',.9);
  }
  feather(ctx,truck[0]+3.2,truck[1],3.55,1.45,'148,165,157',.32);
}

function toolDrawer(ctx,p,env) {
  const x=84,y=778,pr=ground(x,y,-.23), open=phase(p,.16,.43)-phase(p,.66,.91);
  box(ctx,pr,-4.15,4.15,3.81,0,4.6,paint);
  box(ctx,pr,-3.8,3.8,2.16,2.37,2.81,iron,1.1+3.1*open);
  stroke(ctx,[pr(-2,2.5+3.1*open,2.61),pr(2,2.5+3.1*open,2.61)],'#b8b4a1',.7);
  const at=pr(2.5,3.6+open,0);
  worker(ctx,...at,env,{face:-1,arm:.27+.56*open});
}

function liftGrate(ctx,p,env) {
  const x=84,y=852, angle=phase(p,.22,.79)*1.56;
  const right=x+7.3*Math.cos(angle),top=y-4*Math.sin(angle);
  polygon(ctx,[[x-1.3,y-1],[x+7.6,y-2.3],[x+8.08,y+.7],[x,y+2.2]],'#505a56');
  polygon(ctx,[[x,y-1],[right,top-1.4],[right+.9,top+.33],[x+.53,y+1]],'#79837a');
  for(let i=1;i<6;i++){
    const f=i/6,a=mix(x,right,f),b=mix(y,top,f);
    stroke(ctx,[[a,b-1],[a+.44,b+.45]],'#4f605c',.49);
  }
  worker(ctx,x-3.7,y+1.2,env,{arm:.49+angle*.24,face:1});
  stroke(ctx,[[x-1.8,y-3],[right-1.2,top-.29]],'#969587',.58);
}

function courtesyWet(ctx,p,env) {
  const crossing=phase(p,.19,.53), braking=windowed(p,.13,.70,.17);
  const travel=p-.19*braking, x=23+53*travel,y=448-77*travel;
  const pr=vehicle(ctx,x,y,turn(53,-77),'van',{scale:.91});
  worker(ctx,63+8*crossing,413-9*crossing,env,{size:.72,moving:crossing>0&&crossing<1});
  const [a,b]=pr(3.13,2.45);
  for(let i=0;i<7;i++) {
    const q=(p*7+i*.142)%1;
    feather(ctx,a+.57*i,b+q*1.9,1.15,.52,'155,192,200',.38*braking*(1-q));
  }
}

function foldMirror(ctx,p,env) {
  const x=61,y=901, yaw=turn(3,-13), pr=vehicle(ctx,x,y,yaw,'van',{scale:1.36});
  const close=phase(p,.43,.87), walk=phase(p,.12,.67);
  worker(ctx,x-1.9+7.4*walk,y+2.45+2.7*walk,env,{size:1.04,moving:walk>0&&walk<1});
  const base=pr(3.8,2.45,3.28), end=pr(3.8-.95*close,2.45+1.39*(1-close),3.15);
  stroke(ctx,[base,end],'#4b6263',.81);
  oval(ctx,...end,.66,.40,'#9caba1',-.19+close);
}

function threePointTurn(ctx,p) {
  const steps=[
    {t:0,x:67,y:850,a:-.27},{t:.30,x:91,y:842,a:-.65},
    {t:.34,x:91,y:842,a:-.65},{t:.61,x:79,y:858,a:-2.77},
    {t:.66,x:79,y:858,a:-2.77},{t:1,x:52,y:854,a:-3.09},
  ];
  const i=Math.min(steps.findIndex(s=>s.t>=p),steps.length-1);
  const a=steps[Math.max(0,i-1)],b=steps[i];
  const f=a.t===b.t?0:phase(p,a.t,b.t);
  vehicle(ctx,mix(a.x,b.x,f),mix(a.y,b.y,f),mix(a.a,b.a,f),'van',{scale:1.22});
}

function waterTruck(ctx,p,env) {
  const x=53+23*p,y=895-65*p, yaw=turn(23,-65);
  const pr=vehicle(ctx,x,y,yaw,'truck',{scale:1.19});
  const a=pr(-5.6,0,2.96);
  oval(ctx,...a,4.6,2.15,'#a2aaa3',-.21);
  const tail=[x-24*p,y+65*p];
  curve(ctx,[x,y+1.8],[(x+tail[0])*.5,(y+tail[1])*.5],[tail[0],tail[1]],'rgba(70,103,103,.23)',6.1);
  for(let i=0;i<12;i++){
    const q=(env.time*1.18+i*.148)%1;
    feather(ctx,x-2.4-q*3.55+i*.29,y+4.2+q*4.9,1.43,.73,'171,194,185',.39*(1-q));
  }
}

function shakeMat(ctx,p,env) {
  const x=63,y=816,lift=phase(p,.13,.36)-phase(p,.66,.88);
  polygon(ctx,[[x-5,y-1.02],[x+4.9,y-1.91],[x+6.8,y+1.84],[x-3.82,y+3]],'#9b947e');
  const wave=.95*lift*Math.sin(p*72);
  polygon(ctx,[[x-5,y-1.04-lift*4.4],[x+4.9,y-2-lift*4.4],[x+6.8,y+1.84-lift*4.6+wave],
    [x-3.82,y+3-lift*4.6-wave]],'#6d7c75');
  worker(ctx,x-4.45,y+2.7,env,{face:1,arm:.27+.62*lift});
  feather(ctx,x+3,y+.9,4.2,1.25,'188,175,143',.41*windowed(p,.35,.56));
}

function foldDrawing(ctx,p,env) {
  const x=81,y=800, fold=phase(p,.31,.78), gust=.76*Math.sin(env.time*3.1)*env.wind*(1-fold);
  worker(ctx,x-3.6,y+2.7,env,{arm:.60,face:1});
  worker(ctx,x+5.4,y+2.15,env,{arm:.65,face:-1,coat:'#939785'});
  polygon(ctx,[[x-3,y-2.71],[x+4.8-3.9*fold,y-3+gust],[x+5.5-4.2*fold,y-.7+gust],[x-2.1,y-.32]],'#c2c1aa');
  stroke(ctx,[[x-1.1,y-2.9],[x-.59,y-.52]],'#9ba490',.49);
}

function radioStepAside(ctx,p,env) {
  const reach=phase(p,.12,.39)-phase(p,.70,.91), step=phase(p,.50,.87);
  const x=91-6.6*step,y=748+3.15*step;
  worker(ctx,x,y,env,{face:1,arm:.31+reach*.82,moving:step>0&&step<1});
  const tool=[x+1.33+reach*.97,y-3.29-reach*2.25];
  stroke(ctx,[[tool[0],tool[1]+.4],[tool[0],tool[1]-1.16]],'#546962',.77);
}

function foldUmbrella(ctx,p,env) {
  const x=55,y=728,fold=phase(p,.49,.94), shake=windowed(p,.12,.60)*Math.sin(p*53);
  worker(ctx,x,y,env,{face:1,arm:.67-fold*.3});
  const a=[x+3.4,y-6.65+fold*3.75],reach=4.3*(1-fold)+.42;
  stroke(ctx,[[x+1.63,y-3.3],a],'#8b9390',.52);
  polygon(ctx,[[a[0]-reach,a[1]+1.03+shake],[a[0]-.09,a[1]-1.1],[a[0]+reach,a[1]+.80-shake],[a[0],a[1]+.30]],
    '#89968d');
  for(let i=0;i<6;i++){
    const t=(env.time*1.4+i*.19)%1;
    feather(ctx,a[0]+i*.63-1.6,a[1]+2.25+8.9*t,.72,.70,'180,206,198',.54*(1-fold)*(1-t));
  }
}

function driverBelt(ctx,p) {
  const x=71+16*phase(p,.73,.98),y=868-16*phase(p,.73,.98),yaw=turn(16,-16);
  const pr=vehicle(ctx,x,y,yaw,'truck',{scale:1.42});
  const buckle=phase(p,.23,.67), head=pr(2.75,2.34,3.45);
  oval(ctx,head[0]-1.21*buckle,head[1],.86,.89,'#b0a592',-.19);
  stroke(ctx,[pr(2.1,2.48,3.6),pr(2.5+1.28*buckle,2.45,3.12)],'#444e4d',.62);
}

function alleyCat(ctx,p,env) {
  const go=phase(p,.29,.93),x=75+15*go,y=677+4.3*go;
  ctx.save();ctx.translate(x,y);
  oval(ctx,0,.27,3.45,1.05,'#3f4d4e75');
  oval(ctx,.04,-1.05,2.59,.99,'#7f7869');
  oval(ctx,2.29,-1.67,.91,.83,'#998b74');
  polygon(ctx,[[1.68,-2.12],[1.83,-3.07],[2.38,-2.2],[2.88,-2.7],[2.93,-2.02]],'#867d6a');
  const s=gait(env.time,go>0&&go<1);
  stroke(ctx,[[-1.26,-.83],[-1.75-s*.64,.34]],'#7d7967',.68);
  stroke(ctx,[[1.20,-1],[1.35+s*.68,.31]],'#827e69',.69);
  curve(ctx,[-2.28,-1.11],[-4.4,-2.5+s*.32],[-4.8,-2.25],'#827d6f',.76);
  ctx.restore();
}

function turntable(ctx,p,env) {
  const x=83,y=835, angle=phase(p,.22,.66)*Math.PI*.5, roll=phase(p,.70,.96);
  const [dx,dy]=ground(x,y,-.17)(roll*11,0);
  oval(ctx,x,y,8.7,3.51,'#818b81',-.11);
  oval(ctx,x,y+.67,7.83,2.92,'#677770',-.11);
  const pr=ground(dx,dy,-.17+angle);
  pallet(ctx,pr,0,.6);
  const mark=ground(x,y,-.17+angle);
  stroke(ctx,[mark(-7,0),mark(7,0)],'rgba(166,170,150,.60)',.54);
  worker(ctx,dx-6,dy+3.11,env,{arm:.57,face:1,moving:roll>0&&roll<1});
}

function jackWheel(ctx,p,env) {
  const x=65,y=899,pr=ground(x,y,turn(8,-17),1.15), rise=phase(p,.11,.73);
  box(ctx,pr,-6.55,6.4,5.0,1.14+rise*.77,2.82+rise*.68,iron);
  box(ctx,pr,1.1,5.7,4.65,2.75+rise*.7,4.57+rise*.7,iron);
  const [ax,ay]=pr(-4.05,2.4,1.05+1.05*rise);
  oval(ctx,ax,ay,1.19,1.37,'#535f59',-.42);
  oval(ctx,ax,ay,.57,.65,'#9b9e8e',-.42);
  const [bx,by]=pr(-2,2.45);
  polygon(ctx,[[bx-2.4,by],[bx+1.8,by],[bx+.16,by-1.5-1.1*rise]],'#a58764');
  const hand=[bx-3.8,by-2.68+.78*Math.sin(rise*44)];
  stroke(ctx,[[bx-.19,by-1.1],hand],'#837b68',.84);
  worker(ctx,hand[0]-2.1,by+1.65,env,{size:.80,arm:.40+.25*Math.sin(rise*44)});
}

function setSpreader(ctx,p) {
  const x=242,y=354, lower=phase(p,.10,.45), lift=phase(p,.60,.97);
  const shift=1.7*(1-lower)*Math.sin(p*12), height=11*(1-lower)+15*lift;
  const cargo=ground(x,y-12.5*lift,-.14);
  box(ctx,cargo,-7.5,7.25,6.4,.4,4.64,paint);
  const frame=ground(x+shift,y-height,-.14);
  stroke(ctx,[[x-8,331],frame(-5.6,-2.6,5.1)],'#6f827a',.56);
  stroke(ctx,[[x+12,328],frame(5.7,2.5,5.1)],'#6f827a',.56);
  const points=[frame(-7,-3,5.11),frame(6.9,-3,5.11),frame(6.9,2.9,5.11),frame(-7,2.9,5.11)];
  stroke(ctx,[...points,points[0]],'#b8aa81',1.12);
  if(lower>.86)for(const pin of points)oval(ctx,...pin,.72,.65,'#a47754');
}

function ladderPlacement(ctx,p,env) {
  const x=49,y=771, opening=phase(p,.12,.74);
  const root=[x,y],top=[x+5.2-4.1*opening,y-3.6-8.9*opening];
  for(const side of [-1,1]){
    const a=[root[0]+side*1.6,root[1]+side*.28], b=[top[0]+side*1.47,top[1]+side*.28];
    stroke(ctx,[a,b],'#9d9e8a',.72);
  }
  for(let n=1;n<6;n++){
    const f=n/6,a=mix(x,top[0],f),b=mix(y,top[1],f);
    stroke(ctx,[[a-1.4,b-.25],[a+1.4,b+.25]],'#abb0a0',.55);
  }
  stroke(ctx,[top,[x+6.7*opening, y+.72]],'#8e988e',.65);
  worker(ctx,x-4,y+1.64,env,{arm:.50+.31*opening});
  worker(ctx,x+7.3,y+.65,env,{face:-1,arm:.58,size:.90});
}

function cornerProtectors(ctx,p,env) {
  const x=96,y=808,pr=ground(x,y,-.19,1.2);
  box(ctx,pr,-5.8,5.8,6,.2,4.8,timber);
  const ends=[[-5.55,-2.91],[5.57,-2.93],[5.58,2.91],[-5.54,2.92]];
  for(let i=0;i<ends.length;i++){
    const [a,b]=ends[i], fit=phase(p,.08+i*.19,.24+i*.19);
    if(fit<=0)continue;
    const z=4.9+1.4*(1-fit);
    stroke(ctx,[pr(a-Math.sign(a)*1.1,b,z),pr(a,b,z),pr(a,b-Math.sign(b)*1.1,z)],'#d1bc8e',1.20);
    stroke(ctx,[pr(a,b,z),pr(a,b,z-.95)],'#b59c6c',.71);
  }
  const move=phase(p,.24,.64);
  worker(ctx,x+6.4-10.2*move,y+4.35,env,{face:move>.5?1:-1,arm:.62,moving:move>0&&move<1});
}

function magnetSweep(ctx,p,env) {
  const x=72,y=857,move=phase(p,.08,.90),front=x+23*move;
  worker(ctx,front-4.5,y,env,{moving:move>0&&move<1,arm:.72,face:1});
  stroke(ctx,[[front-3,y-3.65],[front+1.61,y-.59]],'#969784',.64);
  stroke(ctx,[[front-1.0,y-.34],[front+4.05,y-.58]],'#6f827d',1.35);
  for(let i=0;i<8;i++){
    const a=x+4+2.85*i,b=y+.53+.78*Math.sin(i*17);
    const catchup=phase(front,a-2.15,a+2.78);
    if(catchup>.999)continue;
    const u=mix(a,front+1,catchup),v=b-.91*Math.sin(catchup*Math.PI);
    stroke(ctx,[[u,v],[u+.61,v-.35]],'#a4aa9b',.53);
  }
}

function hangingClearance(ctx,p,env) {
  const x=43,y=779, drive=phase(p,.04,.92), yaw=turn(3,13);
  vehicle(ctx,x-2+4.3*drive,y-10+28*drive,yaw,'van',{scale:1.47});
  const ring=Math.max(0,p-.48);
  const swing=Math.sin(ring*45)*Math.exp(-ring*8)*4.43;
  for(const side of [-1,1]){
    const a=x+side*7.0;
    stroke(ctx,[[a,y-13.62],[a+.38*swing,y-8.2+swing*.16]],'#818d83',.66);
  }
  stroke(ctx,[[x-7+.38*swing,y-8.3+swing*.16],[x+7+.38*swing,y-8.37+swing*.16]],'#a88669',1.11);
  for(let i=-5;i<6;i+=3)stroke(ctx,[[x+i+.38*swing,y-8.29+swing*.16],[x+i+1.31+.38*swing,y-8.23+swing*.16]],'#c8b791',.87);
}

function hangApron(ctx,p,env) {
  const x=68,y=722, hang=phase(p,.10,.57), leave=phase(p,.66,.96);
  const root=[x-4+hang*4,y-3-2.8*hang], wind=.85*Math.sin(env.time*3.42)*hang;
  stroke(ctx,[[x-5.3,y-5.73],[x+7.37,y-5.98]],'#b5b7a3',.71);
  polygon(ctx,[[root[0]-2.8,root[1]],[root[0]+2.65,root[1]],[root[0]+2.46+wind,root[1]+5.4],
    [root[0]-2.64+wind,root[1]+5.48]],'#8f9a86');
  worker(ctx,x-6-7*leave,y+1.03,env,{face:leave>0?-1:1,arm:.74*(1-leave),moving:leave>0&&leave<1});
  for(let i=0;i<3;i++){
    const t=(env.time*.83+i*.30)%1;
    feather(ctx,root[0]-1.6+i*1.35,root[1]+5.7+t*3.25,.73,.61,'181,202,187',.6*hang*(1-t));
  }
}

function trailerStand(ctx,p,env) {
  const x=72,y=864,yaw=turn(10,-21),pr=trailer(ctx,x,y,yaw,1.17),down=phase(p,.14,.73);
  for(const side of [-1,1]){
    const at=pr(5.7,2.1*side,2.65),foot=pr(5.7,2.1*side,2.39-2.25*down);
    stroke(ctx,[at,foot],'#879186',1.15);oval(ctx,...foot,1.06,.53,'#a09e89');
  }
  const pose=pr(4.87,4.72);
  worker(ctx,...pose,env,{face:-1,arm:.25+.41*Math.sin(down*63)});
}

function casterTurn(ctx,p,env) {
  const y=803,x=75+14*phase(p,.25,.93), settle=phase(p,.12,.41), pr=ground(x,y,-.16);
  box(ctx,pr,-3.65,3.65,4.38,.9,1.31,iron);crate(ctx,pr,.56,1.33);
  for(const d of [-2.5,2.63])for(const side of [-1,1]){
    const [a,b]=pr(d,2.31*side,.32);
    const ang=(1-settle)*(Math.PI*.48+(d>0?.7:0));
    oval(ctx,a,b,.72,.44,'#526969',ang);
  }
  worker(ctx,x-5,y+2.05,env,{face:1,arm:.61,moving:p>.27&&p<.93});
}

function wetTracks(ctx,p,env) {
  const end=phase(p,.10,.93),x=50+21*end,y=879-50*end,yaw=turn(21,-50);
  vehicle(ctx,x,y,yaw,'van',{scale:1.05});
  for(const side of [-1,1])for(let i=0;i<20;i++){
    const u=end-i*.023;
    if(u<0)continue;
    const a=50+21*u+side*2.6,b=879-50*u+.8*side;
    stroke(ctx,[[a,b],[a+.44,b-1.05]],`rgba(73,99,100,${.48*(1-i/20)})`,.93);
  }
  ripple(ctx,53,871,(p*2.4)%1,5,.39);
}

function guardPass(ctx,p,env) {
  const drive=phase(p,.03,.28)+phase(p,.65,.97), x=62+13*drive,y=756-12*drive;
  const pr=vehicle(ctx,x,y,turn(13,-12),'van',{scale:.98});
  const arm=phase(p,.28,.45)-phase(p,.56,.72);
  const window=[74,738.4]; polygon(ctx,[[71.4,734.1],[76.3,733.8],[76.3,739.4],[71.6,739.7]],'#607976');
  const a=pr(3,2.5,3.2);
  const reach=[mix(a[0],window[0],arm),mix(a[1],window[1],arm)];
  stroke(ctx,[a,reach],'#ad9f8a',.76);
  if(arm>.08)polygon(ctx,[[reach[0]-.76,reach[1]-.45],[reach[0]+1.08,reach[1]-.36],[reach[0]+.81,reach[1]+.58]],'#d5cdb0');
}

function handHelmet(ctx,p,env) {
  const x=94,y=783, take=phase(p,.27,.64),leave=phase(p,.68,.98);
  worker(ctx,x-2.62,y+1.18,env,{size:1.03,face:1,arm:.65*(1-leave)});
  worker(ctx,x+4.1+8.4*leave,y-4.2*leave,env,{face:leave>0?1:-1,arm:.71*(1-leave),
    moving:leave>0&&leave<1,hat:take>.93?'#bda785':'#848f81'});
  if(take<.95)oval(ctx,x-1+5.1*take,y-3.17-2.2*take,.97,.69,'#cab38d',-.10);
}

function dustSleeves(ctx,p,env) {
  const x=68,y=826, shake=windowed(p,.21,.67), leave=phase(p,.72,.94);
  worker(ctx,x-10.2*leave,y-7.5*leave,env,{size:1.12,face:-1,
    arm:.45*Math.sin(p*71)*shake,moving:leave>0&&leave<1});
  for(let i=0;i<8;i++){
    const t=(p-.22-i*.039)*3;
    if(t<=0||t>=1)continue;
    feather(ctx,x-2.8-i*.35-t*3.6,y-4.3+t*3.8,1.42,.83,'195,178,137',.55*shake*(1-t));
  }
}

function pedalBin(ctx,p,env) {
  const x=67,y=817, lid=phase(p,.21,.47)-phase(p,.61,.85);
  box(ctx,ground(x,y,-.13),-1.95,1.96,3.2,0,3.83,rubber);
  const end=[x-2.38-lid*.5,y-3.55-3.25*lid];
  stroke(ctx,[[x+1.69,y-3.89],end],'#a1a698',1.12);
  stroke(ctx,[[x-1.5,y+.12],[x-2.53,y+.50]],'#89948a',.55);
  worker(ctx,x-3.65,y+1.83,env,{face:1,arm:.43+.41*lid,walk:.23*lid});
  if(p>.28&&p<.49)oval(ctx,x-1.6,y-4.23+(p-.28)*5.5,.62,.67,'#b1a487');
}

function cartRollback(ctx,p,env) {
  const travel=phase(p,.06,.46)-.14*windowed(p,.34,.63,.11)+.64*phase(p,.58,.98);
  const x=56+10*travel,y=896-16*travel,pr=ground(x,y,turn(10,-16),.99);
  crate(ctx,pr,0,.8);
  stroke(ctx,[pr(-2.95,0,2.92),pr(-2.95,0,.30),pr(2.34,0,.3)],'#82908a',.79);
  for(const d of [-1.8,1.78])oval(ctx,...pr(d,1.25,.33),.66,.72,'#5f746e',-.37);
  worker(ctx,x-4.25,y+2.5,env,{face:1,arm:.77,moving:p<.4||p>.56});
}

function swingDoorPedestrian(ctx,p,env) {
  const x=73,y=875,pr=vehicle(ctx,x,y,turn(10,-13),'van',{scale:1.14});
  const open=phase(p,.14,.39)-phase(p,.72,.94);
  const hinged=pr(2.85,2.5,3.82), edge=pr(1.3+open,2.5+2.55*open,3.64);
  if(open>.004)polygon(ctx,[hinged,edge,[edge[0],edge[1]+3.1],[hinged[0],hinged[1]+3.1]],'#a6a99a');
  const go=phase(p,.09,.93),clear=Math.sin(go*Math.PI)*open;
  worker(ctx,x+6.6-13.2*go,y+7.6+3.8*clear,env,{face:-1,moving:go>0&&go<1});
}

function leapPuddle(ctx,p,env) {
  const x=62,y=859,t=phase(p,.12,.89),jump=windowed(t,.31,.73,.19);
  oval(ctx,x,y,5.6,1.76,'rgba(68,100,106,.37)',-.16);
  feather(ctx,x+.83,y-.26,4.1,.82,'164,182,171',.38);
  worker(ctx,x-12+25*t,y+3-3.75*t-4.6*jump,env,{face:1,arm:.51+jump*.32,moving:jump<.1});
}

function passPedestrians(ctx,p,env) {
  const t=pass(p), step=windowed(t,.31,.69,.15);
  worker(ctx,114+7.5*t+1.41*step,721+18.9*t,env,{face:1,moving:t>0&&t<1,arm:.05+step*.13});
  worker(ctx,123-8.9*t-1.66*step,744-17.8*t,env,{face:-1,moving:t>0&&t<1,size:1.04,coat:'#929781'});
}

function parkAndStraighten(ctx,p) {
  const approach=phase(p,.02,.56), pullIn=phase(p,.48,.82), straighten=phase(p,.77,.93);
  const x=59+8*approach+3.05*pullIn,y=922-29*approach-4.3*pullIn;
  const yaw=turn(8,-29)+.39*pullIn-.33*straighten;
  const pr=vehicle(ctx,x,y,yaw,'van',{scale:1.18});
  const [a,b]=pr(4.2,2.45,.61),angle=mix(.82,.16,straighten);
  oval(ctx,a,b,.85,1.22,'#505957',angle);
  oval(ctx,a,b,.31,.52,'#94988d',angle);
}

const scene=(id,duration,draw,extra={})=>({id,duration,draw,...extra});
export const workdayEpisodes = [
  scene('lift-boat',15,liftBoat),scene('grain-chute',14,grainChute),
  scene('stretch-wrap',12,stretchWrap),scene('welding-glow',11,weldingGlow,{condition:'dusk'}),
  scene('stack-totes',12,stackTotes),scene('widen-forks',12,widenForks),
  scene('outriggers',12,outriggers),scene('strip-curtain',13,stripCurtain),
  scene('tool-drawer',10,toolDrawer),scene('lift-grate',12,liftGrate),
  scene('wet-tracks',12,wetTracks,{condition:'afterRain'}),
  scene('guard-pass',12,guardPass),scene('hand-helmet',10,handHelmet),scene('dust-sleeves',9,dustSleeves),
  scene('pedal-bin',10,pedalBin),scene('cart-rollback',11,cartRollback),scene('door-pedestrian',12,swingDoorPedestrian),
  scene('leap-puddle',10,leapPuddle,{condition:'afterRain'}),scene('pass-pedestrians',11,passPedestrians),
  scene('turntable',13,turntable),scene('jack-wheel',11,jackWheel),scene('set-spreader',13,setSpreader),
  scene('ladder-placement',11,ladderPlacement),scene('corner-protectors',12,cornerProtectors),
  scene('magnet-sweep',10,magnetSweep),scene('hanging-clearance',13,hangingClearance),
  scene('hang-apron',11,hangApron),scene('trailer-stand',11,trailerStand),scene('caster-turn',11,casterTurn),
  scene('courtesy-wet',11,courtesyWet,{condition:'afterRain'}),scene('fold-mirror',11,foldMirror),
  scene('three-point-turn',14,threePointTurn),scene('water-truck',13,waterTruck),
  scene('shake-mat',10,shakeMat),scene('fold-drawing',10,foldDrawing),
  scene('radio-step-aside',11,radioStepAside),scene('fold-umbrella',10,foldUmbrella,{condition:'afterRain'}),
  scene('driver-belt',12,driverBelt),scene('park-straighten',12,parkAndStraighten),
  scene('alley-cat',11,alleyCat),
];
