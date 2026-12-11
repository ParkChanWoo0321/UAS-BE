import { ground, mix, oval, person, phase, polygon, skiff, stroke } from './home-harbor-yard-art.js';
import { bird, clamp, curve, feather, gait, heading, hull, rampFabric, ripple, wake, waterTexture, windowed } from './home-harbor-scene-art.js';

function hullRefraction(ctx, p, env) {
  const {x, y} = env.boat;
  for (let i = 0; i < 19; i++) {
    const k = i / 19, t = env.time * 1.7 + i * 1.12;
    const dx = Math.sin(t) * 3.8 + Math.sin(t * .27) * 2.2;
    const row = y + 13 + k * 25;
    const tone = i % 5 === 0 ? '177,132,83' : i % 3 ? '201,204,190' : '67,86,99';
    const width = (24 - 11 * k) * (.6 + .36 * Math.sin(i * 5.7) ** 2);
    const portion = width * (.18 + .31 * (Math.sin(t + .71) + 1));
    for (const side of [-1, 1]) feather(ctx, x + dx + side * (5 + k * 5.1), row + .5 * side,
      portion * .68, .53 + .43 * k, tone, .39 * (1 - k) * (.49 + .51 * Math.sin(t+.7) ** 2));
  }
}

function castingOff(ctx, p, env) {
  // This launch starts on the water alongside the long lower quay.
  const haul = phase(p, .08, .29), clear = phase(p, .31, .59), sail = phase(p, .54, .99);
  const x = 150 + 17 * clear + 86 * sail, y = 863 - 4 * clear - 27 * sail;
  const scale = 1.02 + .08 * sail;
  if (haul < 1) curve(ctx, [130,865], [138 + 6*haul,871 - haul*5],
    [mix(139,x-6,haul),y-2], '#b8a58b', .85);
  hull(ctx,x,y,1,scale,'work',.07 * (1-clear) - .055*sail);
  wake(ctx,x-10*scale,y,1,-.29,27+22*sail,env.time,.55*sail+.34*clear);
}

function bridgeWiper(ctx, p) {
  const left = 170.1, top = 480.7;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left,top+1.8);ctx.lineTo(left+20.8,top);ctx.lineTo(left+21,top+4);
  ctx.lineTo(left+.15,top+5.6);ctx.closePath();ctx.clip();
  const pass = phase(p,.12,.28)-phase(p,.28,.47)+phase(p,.55,.67)-phase(p,.69,.87);
  ctx.fillStyle = 'rgba(167,181,177,.25)';
  ctx.fillRect(left,top,21,6);
  for (const x of [left+4.8,left+11.4,left+17.5]) {
    const base = [x,top+4.8], angle = -.99 + 1.85*pass;
    const reach = 4.25;
    ctx.beginPath();ctx.moveTo(...base);ctx.arc(x,base[1],reach,-2.5,-Math.PI/2+angle);
    ctx.closePath();ctx.fillStyle='rgba(54,79,84,.38)';ctx.fill();
    const end = [x + Math.sin(angle)*reach,base[1]-Math.cos(angle)*reach];
    stroke(ctx,[base,end],'#333c3b',.52);
    stroke(ctx,[[end[0]-.3,end[1]-.45],[end[0]+.28,end[1]+.78]],'#717873',.56);
  }
  ctx.restore();
}

function startingExhaust(ctx,p,env) {
  const run = phase(p,.20,.98), x=Math.min(667,(env.visibleRight??710)-124)+83*run, y=277-12*run;
  hull(ctx,x,y,1,1.3,'work',-.02);
  wake(ctx,x-13,y,1,-.14,37,env.time,.62*run);
  for (let i=0;i<9;i++) {
    const t=(p-.09-i*.024)/.54;
    if(t<=0 || t>=1) continue;
    feather(ctx,x-2-i*.8+(2+19*env.wind)*t,y-11-16*t,2+8*t,1.7+3.8*t,
      '127,143,150',.26*Math.sin(t*Math.PI)*(1-t));
  }
}

function fishingFloat(ctx,p,env) {
  const {x,y}=env.coastal, pull=phase(p,.41,.86), snag=windowed(p,.14,.72);
  const tipX=x-39+3*pull, tipY=y-15+5*snag;
  const floatX=tipX-19+16*pull, floatY=y+9-2*pull + .57*Math.sin(env.time*3);
  curve(ctx,[x-17,y-5],[x-33,y-21+10*snag],[tipX,tipY],'#a9a18b',.76);
  curve(ctx,[tipX,tipY],[tipX-9,tipY+8],[floatX,floatY],'#bcc6bc91',.44);
  oval(ctx,floatX,floatY,1.23,.74,'#ae8468');
  oval(ctx,floatX,floatY-.42,.68,.48,'#ded0a9');
  ripple(ctx,floatX,floatY,(p*2.7)%1,6,.40);
}

function passingFerry(ctx,p,env) {
  const {x,y} = env.trawler;
  const ferryX=x+113-224*p, ferryY=y-6+1.4*Math.sin(p*8);
  wake(ctx,ferryX+22,ferryY,-1,0,56,env.time,.52);
  hull(ctx,ferryX,ferryY,-1,1.76,'ferry',.018*Math.sin(p*13));
}

function rowingSkiff(ctx,p,env) {
  const cadence=p*8.7, pulse=.017*Math.sin(cadence*Math.PI*2);
  const x=253+118*(p+pulse), y=559+37*p;
  const pr=ground(x,y,.43,1.25);
  skiff(ctx,x,y,.43,1.65);
  // Rowlocks stay fixed while the blades move through water and clear it on recovery.
  const strokePhase=cadence%1;
  for(const side of [-1,1]) {
    const a=pr(-2.2,side*1.7,1.65);
    const blade=pr(-5.5+11*phase(strokePhase,0,.61)-11*phase(strokePhase,.61,1),
      side*(6.0+Math.sin(strokePhase*Math.PI)*1.1), .55+1.5*phase(strokePhase,.59,.76));
    stroke(ctx,[a,blade],'#ab9b7c',.86);
    stroke(ctx,[blade,[blade[0]-.8,blade[1]+.82*side]],'#b9afa0',1.35);
    ripple(ctx,...blade,strokePhase,7,.52);
  }
  person(ctx,x-1,y-.4,{size:.63,face:-1,arm:.55*Math.sin(cadence*Math.PI*2)});
  wake(ctx,x-9,y,1,.3,19,env.time,.25);
}

function anchorSwing(ctx,p,env) {
  const bend=phase(p,.07,.94), a=-.58+1.23*bend;
  const x=367-36*Math.cos(a), y=384+18*Math.sin(a), anchor=[374,381];
  curve(ctx,anchor,[x+26,y+2],[x+12,y-1],'#b4b3a577',.61);
  hull(ctx,x,y,1,1.11+.18*Math.sin(bend*Math.PI),'work',-.12+.29*bend);
  ripple(ctx,...anchor,(p*.85+.10)%1,9,.34);
}

function inspectionCamera(ctx,p,env) {
  const strokeDepth=phase(p,.08,.43)-phase(p,.73,.97);
  const operator=[117,604], pivot=[130,596], x=142, surface=605;
  const y=592+28*strokeDepth;
  person(ctx,...operator,{size:1.05,arm:.77});
  stroke(ctx,[[119,599],pivot,[139,596]],'#6e7871',.88);
  curve(ctx,[139,596],[x+1,601],[x,Math.min(y,surface)],'#9e9781',.77);
  if(y<surface+2) {
    polygon(ctx,[[x-2,y-1.2],[x+1.7,y-1.5],[x+2,y+.85],[x-1.8,y+1.3]],'#aa9671');
    oval(ctx,x+.75,y+.12,.67,.45,'#536b69');
  }
  for(const t of [.25,.82]) ripple(ctx,x,surface,(p-t)*3.6,12,.61);
  feather(ctx,x+1.7,613,5,2,'171,192,151',.23*strokeDepth);
}

function deckAwning(ctx,p,env) {
  const spread=phase(p,.08,.73), y=492.6, x=169.5;
  stroke(ctx,[[x+3,y+4],[x+3,y-5],[x+22,y-6],[x+22,y+2.7]],'#9b9d8d',.71);
  polygon(ctx,[[x+2,y+3],[x+6,y+3.2],[x+7+16*spread,y+2.6],[x+4+16*spread,y+1.9]],'rgba(39,68,72,.23)');
  rampFabric(ctx,[x+2,y-2.35],[x+4+17.4*spread,y-3.4],.55*env.wind,'#a6a58d',env.time*1.72);
  person(ctx,x+4+17*spread,y+3.0,{size:.58,arm:.79,walk:gait(env.time,spread>0&&spread<1)});
}

function breakwaterSpray(ctx,p,env) {
  for(const impact of [.18,.55,.79]) {
    const t=(p-impact)*5;
    if(t<=0||t>=1) continue;
    for(let i=0;i<27;i++) {
      const seed=(13*i%29)/29;
      const x=268+17*seed+t*(3+(i%4)*2.6);
      const y=372-4.5*seed-((8+seed*13)*Math.sin(t*Math.PI)) + .8*Math.sin(i*2.7);
      feather(ctx,x,y,1.05+2.05*t,.42+.67*t,'203,219,210',(.45+.25*seed)*Math.sin(t*Math.PI)*(1-t));
    }
    ripple(ctx,282,374,t,18,.5);
    feather(ctx,263,363,14,2.3,'90,119,119',.34*t*(1-t));
    waterTexture(ctx,env.photo,284,374,6+14*t,1.6+2*t,.22*Math.sin(t*Math.PI));
  }
}

function sternGulls(ctx,p,env) {
  const {x,y}=env.coastal;
  for(let i=0;i<4;i++) {
    const t=clamp((p-i*.04)/.85), disperse=phase(t,.48,.94);
    const bx=x+43-31*Math.sin(t*3.6)+disperse*(25+15*i)+i*4.3;
    const by=y+7-13*Math.sin(t*3.05)-disperse*(5+i*7)-i*2.3;
    const wing=.15+.84*Math.sin(t*44+i*1.4);
    bird(ctx,bx,by,.48+i*.057,wing,t>.61?1:-1);
  }
}

function deckWash(ctx,p,env) {
  for(let pass=0;pass<3;pass++) {
    const t=clamp((p-pass*.27)/.43);
    if (t===0 || t===1) continue;
    const x=144.5+12*t, y=663.3-t*1.4;
    ctx.save();
    polygon(ctx,[[141,657.4],[159.8,655.9],[162.7,663],[145,667.3]],'rgba(0,0,0,0)');
    ctx.clip();
    feather(ctx,x+1,y+1.6,5.7,1.45,'194,208,197',.41*Math.sin(t*Math.PI));
    person(ctx,x,y,{size:.66,arm:-.48,face:1,walk:gait(env.time,true)});
    stroke(ctx,[[x+1,y-3],[x+3,y+.55],[x+5.3,y+.42]],'#a7a28b',.55);
    ctx.restore();
    const drop=windowed(t,.55,1);
    stroke(ctx,[[162,662],[162.8,663+3.3*t]],`rgba(193,215,208,${drop*.45})`,.78);
    ripple(ctx,163.5,668,(t-.51)*1.9,7,.43);
  }
}

function meetingBoats(ctx,p,env) {
  const avoid=phase(p,.16,.44)-phase(p,.59,.88);
  // The ships keep to their own side through the turn. They rejoin their
  // bearings only after their sterns have cleared one another.
  const distance=p-.065*(phase(p,.12,.47)-phase(p,.52,.93));
  const offshoreEnd = Math.min(753, (env.visibleRight ?? 820) - 24);
  const ships=[
    [mix(449,offshoreEnd-7,distance),599+19*avoid,1,1.38,'work'],
    [mix(offshoreEnd,472,distance),592-15*avoid,-1,1.53,'ferry'],
  ];
  for(const [x,y,direction,scale,kind] of ships) {
    hull(ctx,x,y,direction,scale,kind,.14*avoid);
    wake(ctx,x-direction*scale*10,y,direction,direction*.14,62,env.time,.58-.19*avoid);
  }
}

function loweringSail(ctx,p,env) {
  const settle=phase(p,0,.44), lower=phase(p,.29,.81);
  const x=328+83*settle,y=431-17*settle+.7*Math.sin(env.time*2);
  hull(ctx,x,y,1,1.45,'sail',-.05);
  const top=y-28+24*lower, bottom=y-5.1, l=1-lower;
  polygon(ctx,[[x+.7,top],[x-6-13*l+.8*Math.sin(env.time*2)*l,bottom],
    [x+1.4,bottom-.5]],'#dbd6be');
  curve(ctx,[x+.1,top],[x-5-4*l,(top+bottom)/2],[x-6-13*l,bottom],'#c3c4b0',.69);
  if(lower>.49) rampFabric(ctx,[x-10,bottom+.55],[x+2,bottom-.35],1.2*lower,'#b9b7a1',env.time);
  wake(ctx,x-12,y,1,-.18,32,env.time,.52*(1-settle));
}

function planingBoat(ctx,p,env) {
  const throttle=phase(p,.06,.37);
  const rise=throttle*(1-phase(p,.38,.77));
  const travel=.16*p+.84*p*p;
  const x=397+372*travel,y=751-61*travel;
  hull(ctx,x,y-3.4*rise,1,1.62,'fast',-.21*rise);
  wake(ctx,x-13,y,1,-.16,15+83*throttle,env.time,.6*throttle+.16);
  for(let i=0;i<6;i++) feather(ctx,x-12-i*1.8,y+Math.sin(i)*2.6,3.3,1.0,
    '194,215,209',.45*rise*(1-i/6));
}

function diverBubbles(ctx,p,env) {
  for(let launch=0;launch<4;launch++) {
    const base=.11+launch*.21;
    for(let i=0;i<5;i++) {
      const t=(p-base-i*.024)/.21;
      if(t<=0||t>=1)continue;
      const x=173+launch*4.5+i*.68+2.8*t, y=717+Math.sin(launch)*3.8+i*.55;
      feather(ctx,x,y,1.5+t,.82,'195,218,212',.43*Math.sin(Math.PI*t));
      ripple(ctx,x,y,t,5+(i%3)*2,.62);
    }
  }
  feather(ctx,175+22*p,720,8,2,'87,144,143',.23*Math.sin(Math.PI*p)*(1-env.rain));
}

function jumpingFish(ctx,p,env) {
  for(let i=0;i<4;i++) {
    const t=(p-[.17,.31,.37,.68][i])/.22;
    if(t<=0||t>=1) continue;
    const x=470+i*12+t*(8+i), y=770+i*7.8;
    const arc=8.8*Math.sin(Math.PI*clamp(t*1.56));
    if(t<.65) {
      ctx.save();ctx.translate(x,y-arc);ctx.rotate(-.89+1.82*t);
      oval(ctx,0,0,3.15,.84,'#9fb7b2');
      stroke(ctx,[[-2.3,.2],[.9,.32],[2.2,.1]],'#d0dbca',.44);
      polygon(ctx,[[-2.4,0],[-4,-1.2],[-3.8,.86]],'#7f9995');ctx.restore();
    }
    ripple(ctx,x,y,(t-.64)*2.65,9,.71);
    if(t>.62) feather(ctx,x+.5,y-.7,2.2,1.3,'202,219,208',.37*(1-t));
  }
}

function harborSignal(ctx,p,env) {
  const ready=phase(p,.35,.48), enter=phase(p,.53,.99);
  const x=328+104*enter-12*phase(p,.02,.27), y=398-15*enter;
  stroke(ctx,[[272,360],[272,348.2]],'#747e75',1.25);
  oval(ctx,272,348.9,2.24,3.3,'#4a5857');
  feather(ctx,272,348.15,5,2.6,'226,119,72',.67*(1-ready));
  feather(ctx,272,350.35,5,2.6,'159,203,142',.73*ready);
  oval(ctx,272,mix(348.1,350.25,ready),.72,.57,ready>.5?'#b7ce9c':'#d9916e');
  hull(ctx,x,y,1,1.12,'work',-.08*enter);
  wake(ctx,x-11,y,1,-.14,26,env.time,.51*enter+.13);
}

function bathingGull(ctx,p,env) {
  const swim=phase(p,.05,.96), shake=windowed(p,.26,.78);
  const x=233+24*swim,y=478+3*swim;
  ripple(ctx,x,y,(env.time*.63)%1,8,.50);
  bird(ctx,x,y,.73,.08+shake*Math.sin(p*83)*.98);
  for(let i=0;i<11;i++) {
    const t=(p-.28-.023*i)*3.15;
    if(t<=0||t>=1)continue;
    const spread=(i-5)*(.85+1.4*t);
    feather(ctx,x+spread,y-7*Math.sin(Math.PI*t)+i%2,.83,.54,'200,221,215',.47*(1-t));
  }
}

function floatingPier(ctx,p,env) {
  const a=[122,915], b=[144,917], c=[165,921], d=[189,924];
  const nodes=[a,b,c,d].map(([x,y],i)=>[x,y+(i===0?0:2.1*Math.sin(p*Math.PI*4.4-i*.89))]);
  for(let i=0;i<3;i++) {
    const [u,v]=nodes[i], [x,y]=nodes[i+1];
    polygon(ctx,[[u,v+2.9],[x,y+2.9],[x,y-.2],[u,v-.2]],'#516363');
    polygon(ctx,[[u,v],[x,y],[x+.4,y-5.05],[u+.55,v-5.05]],'#9b9585');
    for(let step=1;step<5;step++) {
      const f=step/5, dx=mix(u,x,f),dy=mix(v,y,f);
      stroke(ctx,[[dx,dy-.1],[dx+.28,dy-4.6]],'#777e74',.46);
    }
    feather(ctx,(u+x)*.5,(v+y)*.5+2.9,(x-u)*.7,1.45,'170,200,196',.28+.10*Math.sin(env.time+i));
  }
}

const scene = (id, duration, draw, options = {}) => ({id,duration,draw,...options});
export const coastScenes = [
  scene('meeting-boats',16,meetingBoats),
  scene('casting-off',16,castingOff),
  scene('passing-ferry',17,passingFerry,{behind:true}),
  scene('rowing-skiff',16,rowingSkiff),
  scene('anchor-swing',17,anchorSwing),
  scene('inspection-camera',14,inspectionCamera),
  scene('deck-awning',14,deckAwning),
  scene('starting-exhaust',14,startingExhaust),
  scene('stern-gulls',13,sternGulls),
  scene('deck-wash',13,deckWash),
  scene('lowering-sail',15,loweringSail),
  scene('planing-boat',13,planingBoat),
  scene('harbor-signal',15,harborSignal),
  scene('bathing-gull',13,bathingGull),
  scene('floating-pier',14,floatingPier),
];
export const coastalDetails = [
  scene('hull-refraction',13,hullRefraction,{behind:true}),
  scene('bridge-wipers',8,bridgeWiper,{condition:'afterRain'}),
  scene('fishing-float',14,fishingFloat),
  scene('breakwater-spray',12,breakwaterSpray),
  scene('diver-bubbles',12,diverBubbles),
  scene('jumping-fish',11,jumpingFish),
];
