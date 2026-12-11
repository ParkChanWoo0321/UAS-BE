import { box, ground, mix, oval, phase, person, polygon, stroke, vehicle } from './home-harbor-yard-art.js';
import { bird, curve, feather, heading, ripple, wake, windowed } from './home-harbor-scene-art.js';

const sky = '199,213,200';
const panel = ['#778f8e','#526d72','#a7b4a7'];
const taskLight = '#c8b890';

function wingDrips(ctx,p,env) {
  const wing=env.point(env.airframeNode,.731,.396), t=phase(p,.12,.63), fall=phase(p,.56,.9);
  const x=wing.x+mix(-18,1,t), y=wing.y+mix(-1,.8,t)+19*fall*fall;
  feather(ctx,x,y,1.31-.42*fall,1.18+1.17*fall,sky,windowed(p,.09,.91,.17)*.93);
  if(p>.53) feather(ctx,x-.73,y-.66+3*fall,.54,.93,sky,windowed(p,.54,.91,.18)*.65);
}

function glider(ctx,p) {
  const x=153+238*p,y=233+45*p;
  const bank=.6*Math.sin(p*7);
  ctx.save();ctx.translate(x,y);ctx.rotate(.16+bank*.21);
  polygon(ctx,[[-13,1.5],[-1,-1.15],[2,-1],[14,1-.9*bank],[13,2.1],[2,1.1],[-12,2.4]],'#b4baae');
  stroke(ctx,[[-3,-.45],[5,1.19],[7,1.18]],'#6c8584',1.1);
  stroke(ctx,[[-3,.23],[-5,.84]],'#859992',.54);
  ctx.restore();
}

function freightTrain(ctx,p) {
  const x=49+128*p,y=347-60*p, yaw=heading(128,-60);
  ctx.save();
  // Gaps between the tower blocks are the only places the rails can be seen.
  ctx.beginPath();
  ctx.moveTo(54,337);ctx.lineTo(72,329);ctx.lineTo(81,332);ctx.lineTo(76,346);ctx.lineTo(59,352);ctx.closePath();
  ctx.moveTo(100,311);ctx.lineTo(113,306);ctx.lineTo(120,316);ctx.lineTo(107,323);ctx.closePath();
  ctx.moveTo(125,304);ctx.lineTo(146,296);ctx.lineTo(147,304);ctx.lineTo(130,313);ctx.closePath();ctx.clip();
  for(let i=8;i>=0;i--) {
    const pr=ground(x-i*12.6,y+i*5.88,yaw,.87);
    box(ctx,pr,-6.3,6.3,3.9,.22,2.85,i%3===0?['#9e8169','#766f62','#b09b7d']:panel);
    stroke(ctx,[pr(6.5,0,.39),pr(7.6,0,.39)],'#737d71',.5);
  }
  ctx.restore();
}

function rooftopSolar(ctx,p) {
  const x=109,y=427;
  for(let row=0;row<3;row++) {
    const tilt=phase(p,.12+row*.11,.57+row*.11), y0=y+row*3.27;
    for(let i=0;i<3;i++) {
      const sx=x+i*4.3, sy=y0-i*.29, fy=sy-1-2.1*tilt;
      polygon(ctx,[[sx,sy],[sx+4,sy-.3],[sx+3.5,fy-.54],[sx-.56,fy]],'#637e83');
      stroke(ctx,[[sx-.56,fy],[sx+3.5,fy-.54]],'#9eaea7',.51);
      feather(ctx,sx+.35+2.6*tilt,sy-.42,1.05,.55,sky,.67*Math.sin(Math.PI*tilt));
    }
  }
}

function glassBird(ctx,p,env) {
  const x=103+103*p,y=450-20*p;
  bird(ctx,x,y,.96,Math.sin(env.time*14));
  ctx.save();
  ctx.beginPath();
  for(let i=0;i<10;i++)ctx.rect(97+i*4.7,451-i*.51,3.6,5.8);
  ctx.clip();
  ctx.globalAlpha*=.68;
  bird(ctx,x-6,y+9.6,.75,-Math.sin(env.time*14),1);
  ctx.restore();
}

function mastShadow(ctx,p,env) {
  const head=env.gimbal, boat=env.point(env.hullNode,.629,.621);
  const yaw=Math.atan2(boat.y-head.y,boat.x-head.x);
  const lit=windowed(p,.08,.93,.19), pass=phase(p,.13,.77);
  ctx.save();ctx.translate(boat.x,boat.y+6);ctx.rotate(.49*yaw);
  feather(ctx,5-9*pass,3.4,9,3.5,'197,223,216',lit*.47);
  polygon(ctx,[[0,-1],[1,-1],[1+10*pass,6.3],[.7+10*pass,6.3]],'rgba(45,69,74,'+(.55*lit)+')');
  ctx.restore();
}

function gimbalCable(ctx,p,env) {
  const mount=env.gimbal, front=env.point(env.cameraNode,.77,.26), back=env.point(env.airframeNode,.629,.407);
  const bend=windowed(p,.10,.78,.22)*2.9, release=windowed(p,.53,.83,.15)*Math.sin(p*30)*.45;
  curve(ctx,[back.x,back.y],[mount.x+1+bend+release,mount.y-2.65],[front.x,front.y],'#4e6060',1.07);
  curve(ctx,[back.x,back.y-.43],[mount.x+.92+bend,mount.y-3.1],[front.x,front.y-.31],'#858c7e',.41);
}

function floatPlane(ctx,p,env) {
  const x=325+249*p, settle=phase(p,.18,.58), y=272+48*settle+4*p;
  if(p>.47)for(const side of [-1,1])wake(ctx,x-2,y+side*3.2+5,1,.035,27,env.time+side,.42*settle);
  box(ctx,ground(x,y,.04),-10,9,1.8,4,5.4,['#7c9696','#687d80','#c2c7b5']);
  polygon(ctx,[[x-5,y-6],[x+6,y-6.5],[x+12,y-9],[x+4,y-9.4],[x-9,y-7]],'#a9b5aa');
  stroke(ctx,[[x-8,y-4],[x-8.4,y-8],[x-6,y-8.5]],'#899d96',.94);
  for(const side of [-1,1]){
    stroke(ctx,[[x-5,y-2+side],[x-4,y+3+side*1.8],[x+4,y+3+side*1.8],[x+5,y-2+side]],'#8b9f9a',.67);
    stroke(ctx,[[x-7,y+3+side*1.8],[x+7,y+2.78+side*1.8]],'#bdc4b1',1.1);
  }
}

function glassCargoLight(ctx,p) {
  const t=phase(p,.10,.91), x=86+9*t,y=761-28*t, yaw=heading(9,-28);
  const pr=vehicle(ctx,x,y,yaw,'truck',{scale:1.14});
  polygon(ctx,[pr(-5,1.1,2.2),pr(-.6,1.1,2.35),pr(-.6,0,6.9),pr(-5,0,6.58)],'#a4b8b1');
  const a=windowed(p,.23,.81,.20), surface=57+19*t;
  ctx.save();
  ctx.beginPath();ctx.moveTo(51,723);ctx.lineTo(69,724);ctx.lineTo(73,750);ctx.lineTo(51,755);ctx.closePath();ctx.clip();
  polygon(ctx,[[surface-4,745],[surface+9,741],[surface+8,735],[surface-4,739]],'rgba(229,219,177,'+(.48*a)+')');
  feather(ctx,surface+2,740,9,3,'237,230,197',.26*a);
  ctx.restore();
}

function fogHeadlights(ctx,p) {
  const x=66+17*p,y=857-9*p, band=windowed(p,.19,.83,.19);
  const pr=vehicle(ctx,x,y,heading(17,-9),'van',{scale:1.03});
  feather(ctx,83,847,17,5,sky,.32*band);
  for(const side of [-1,1]) {
    const start=pr(6.55,side*1.8,1.4), end=pr(22,side*2.23,.16);
    feather(ctx,...end,5,1.4,'229,216,174',.37*band);
    polygon(ctx,[start,[end[0],end[1]-1],[end[0]+3,end[1]+.16],[end[0]-1,end[1]+1.07]],
      'rgba(230,222,191,'+(.57*band)+')');
  }
}

function facadeClock(ctx,p,env) {
  const x=92,y=461,a=Math.floor(env.time)*Math.PI/30-Math.PI/2;
  oval(ctx,x,y,4.1,3.96,'#6b807d');oval(ctx,x,y,3.43,3.49,'#b7b9a4');
  for(let i=0;i<12;i++) {
    const t=i*Math.PI/6;
    stroke(ctx,[[x+2.63*Math.cos(t),y+2.65*Math.sin(t)],[x+3.05*Math.cos(t),y+3.08*Math.sin(t)]],'#667e78',.44);
  }
  stroke(ctx,[[x-1.7,y+.89],[x,y],[x+.78,y-2.16]],'#617772',.63);
  stroke(ctx,[[x,y],[x+2.85*Math.cos(a),y+2.85*Math.sin(a)]],'#987f63',.47);
}

function scrubGauge(ctx,p) {
  const x=131,y=787, sweep=phase(p,.16,.89);
  polygon(ctx,[[x,y-22],[x+4,y-22.4],[x+3.6,y],[x-.2,y+.46]],'#a0a899');
  for(let i=0;i<8;i++){
    const f=i/7, view=phase(sweep,f*.80,f*.80+.20);
    stroke(ctx,[[x+.29,y-20+f*18],[x+2.6+(.66*(i%2)),y-20.4+f*18]],'rgba(60,81,78,'+(.82*view)+')',.58);
  }
  person(ctx,x-6,y-4+6*sweep,{size:1.05,arm:.74,face:1});
  stroke(ctx,[[x-5,y-10+5*sweep],[x+1.5,y-21+17*sweep]],'#a39c7f',.74);
  ripple(ctx,x+1.2,y+.9,(p*3)%1,6,.47);
}

function ventRibbon(ctx,p,env) {
  const x=76,y=701, flow=windowed(p,.13,.88,.26);
  polygon(ctx,[[x-5,y-4],[x+3,y-4.7],[x+3,y+1],[x-5,y+1.6]],'#667e7c');
  for(let i=0;i<5;i++)stroke(ctx,[[x-4,y-3+i],[x+2,y-3.6+i]],'#a0a99a',.48);
  curve(ctx,[x+1.6,y-.21],[x+3+2.7*flow,y+2],[x+1.7+12*flow,y+7-7.6*flow+Math.sin(env.time*7)*flow],
    '#b3a785',.94);
}

function testWorklight(ctx,p) {
  const x=92,y=784, down=phase(p,.1,.47), light=windowed(p,.45,.9,.09);
  for(const side of [-1,1]) stroke(ctx,[[x+side*1.7,y],[x-1+side*1.7,y-13.2]],'#9e9e8d',.58);
  for(let i=0;i<7;i++)stroke(ctx,[[x-1.7-i*.13,y-i*1.86],[x+1.65-i*.13,y-i*1.86]],'#828d7f',.48);
  person(ctx,x-1-4*down,y-10+13*down,{size:.95,face:1,arm:.5+.4*light});
  stroke(ctx,[[x,y-14.9],[x+4.9,y-15.2],[x+4.9,y-14.1]],taskLight,.95);
  feather(ctx,x+5,y-12.8,3.6,2.2,'245,221,172',light*.81);
  feather(ctx,x+4.9,y+2,12.1,3.3,'242,221,176',light*.53);
}

function parkingIndicator(ctx,p) {
  const x=62,y=894, arrival=phase(p,.05,.49), leave=phase(p,.74,.96);
  const parked=windowed(p,.43,.82,.1), pos=x+11*(1-arrival)+16*leave;
  const pr=ground(x,y,-.40);
  for(const offset of [-3,3])stroke(ctx,[pr(-7,offset,.03),pr(7,offset,.03)],'#b1b7a1',.58);
  vehicle(ctx,pos,y+2.7*(1-arrival)-4.8*leave,-.40,'van',{scale:1.07});
  stroke(ctx,[[x-8,y+1],[x-8,y-7]],'#83968b',.77);
  oval(ctx,x-8,y-7,1.76,1.02,'#6c837e');
  feather(ctx,x-8,y-7,1.55,1.07,parked>.51?'207,164,123':'154,204,155',.96);
}

export const perspectiveScenes = [
  ['wing-drips',7.8,wingDrips,'afterRain'], ['distant-glider',8.9,glider], ['freight-train',8.7,freightTrain],
  ['rooftop-solar',8.4,rooftopSolar,'daylight'], ['glass-bird',8,glassBird], ['mast-shadow',7.1,mastShadow],
  ['gimbal-cable',7.4,gimbalCable], ['floatplane-touchdown',8.8,floatPlane], ['glass-cargo-light',8.2,glassCargoLight,'daylight'],
  ['fog-headlights',8.1,fogHeadlights,'dusk'], ['facade-clock',8.4,facadeClock], ['scrub-gauge',8.4,scrubGauge],
  ['vent-ribbon',7.6,ventRibbon], ['test-worklight',8.3,testWorklight,'dusk'], ['parking-indicator',8.1,parkingIndicator],
].map(([id,duration,draw,condition])=>({id,duration,draw,condition,
  delay:id==='mast-shadow'?.5:undefined,trigger:id==='mast-shadow'?'arrival':undefined}));
