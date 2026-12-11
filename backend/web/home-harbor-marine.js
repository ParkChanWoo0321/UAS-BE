import { box, ground, mix, oval, person, phase, polygon, skiff, stroke } from './home-harbor-yard-art.js';
import { curve, feather, heading, hull, ripple, wake, windowed } from './home-harbor-scene-art.js';

const foam = '184,208,204';
const steel = ['#728082', '#566b6d', '#a3aaa0'];
const timber = ['#85765f', '#625e53', '#b2a389'];
const water = (ctx, x, y, width = 16) => feather(ctx, x, y, width, 3, '27,57,68', .5);
const spray = (ctx, x, y, p, width = 12, color = foam) => {
  for (let i = 0; i < 9; i++) {
    const t = (p * 2.6 + i * .127) % 1;
    feather(ctx, x + (i % 5 - 2) * width * .45 * t, y + (i % 3) * .7 + 6 * t * t,
      .66, .58, color, .64 * (1 - t));
  }
};

function researchSub(ctx, p) {
  const x = 363, y = 548, up = phase(p, .11, .68);
  water(ctx, x, y, 22);
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 28, y - 24, 56, 24); ctx.clip();
  const line = y + 7 - 12 * up;
  const hullShade = ctx.createLinearGradient(x, line - 5, x, line + 5);
  hullShade.addColorStop(0, '#b0ae91');
  hullShade.addColorStop(.46, '#788a7c');
  hullShade.addColorStop(1, '#435e60');
  oval(ctx, x, line, 16.9, 5.5, hullShade);
  curve(ctx, [x - 14, line -.6], [x + 1, line - 6.5], [x + 14, line - 1], '#bec2a6', .59);
  oval(ctx, x + 3, line - 5.3, 4.2, 2.27, '#949b88');
  oval(ctx, x + 3.41, line - 5.48, 2.64, .88, '#71877f');
  stroke(ctx, [[x + 3.1, line - 6.9], [x + 3.15, line - 9.1], [x + 5, line - 9.1]], '#8f9f96', .52);
  ctx.restore();
  ripple(ctx, x, y + 1, (p * 2) % 1, 22, .72);
  if (up > .48 && p < .87) spray(ctx, x, y + 1 - 6 * up, p);
}

function outriggers(ctx, p) {
  const x = 170, y = 838, a = phase(p, .16, .62), b = phase(p, .31, .78);
  const wobble = .16 * (a - b) * Math.sin(p * 34);
  hull(ctx, x, y, 1, .92, 'work', wobble);
  for (const [side, reach] of [[-1, a], [1, b]]) {
    const px = x + 4 * reach, py = y + side * (3 + 7 * reach);
    stroke(ctx, [[x - 4,y + side], [px - 4,py]], '#9a9d8c', .8);
    stroke(ctx, [[x + 2,y + side], [px + 3,py]], '#8f9285', .68);
    oval(ctx, px, py, 7.2, 1.3, '#798e83', .09 * side);
    ripple(ctx, px, py, (p * 2 + reach) % 1, 8, .32 * reach);
  }
}

function boatHook(ctx, p) {
  const x = 142, y = 877, draw = phase(p, .29, .83), bx = x + 35 - 20 * draw;
  const by = y + 3 - 4 * draw;
  hull(ctx, bx, by, -1, .96, 'work', .18 * draw);
  person(ctx, bx - 4, by - 1, { size: .9, face: -1, arm: .82 - draw * .54 });
  oval(ctx, x - 13, y - 1, 1.18, .84, '#9d9c85');
  curve(ctx, [bx - 7,by - 4], [x + 5,y - 5], [x - 13,y - 1], '#ada58f', .9);
  ripple(ctx, bx - 6, by + 2, p, 17, .69);
}

function fireboatSpray(ctx, p) {
  const x = 338, y = 631, flow = windowed(p, .17, .9, .17);
  hull(ctx, x, y, 1, 1.15, 'work');
  stroke(ctx, [[x - 8,y - 1.7], [x + 9,y - 1.55]], '#b6806d', 1.2);
  for (const side of [-1, 1]) {
    const sx = x + side * 4, sy = y - 8;
    const ex = sx + side * (13 + 27 * flow), ey = y + 5 + Math.sin(p * 9 + side) * 4;
    if (flow < .01) continue;
    curve(ctx, [sx,sy], [mix(sx,ex,.38),sy-23*flow], [ex,ey], 'rgba(194,213,204,' + (.62*flow) + ')', .85);
    ripple(ctx, ex, ey, (p * 3 + side * .18 + 1) % 1, 15, flow * .75);
    spray(ctx, ex, ey, p + side * .13, 6);
  }
}

function raftCheck(ctx, p) {
  const x = 167, y = 918, inflate = phase(p, .16, .61), canopy = phase(p, .56, .87);
  water(ctx, x, y, 16);
  oval(ctx, x, y, 4 + 9 * inflate, 1.9 + 2.6 * inflate, '#989177');
  oval(ctx, x, y - .45, 2.8 + 7.7 * inflate, 1.1 + 1.5 * inflate, '#625b50');
  polygon(ctx, [[x - 9 * inflate,y], [x - 6 * inflate,y - 8 * canopy], [x + 5 * inflate,y - 7 * canopy],
    [x + 11 * inflate,y + .5]], '#ba855f');
  stroke(ctx, [[x - 7 * inflate,y], [x - 5 * inflate,y - 8 * canopy], [x + 4 * inflate,y - 7 * canopy]], '#cc9e72', .71);
  ripple(ctx, x, y, p, 14, .56);
}

function dredge(ctx, p) {
  const x = 299, y = 442, lift = phase(p, .16, .69), tip = [x + 20,y - 9 - 14 * lift];
  hull(ctx, x, y, 1, 1.48, 'work');
  stroke(ctx, [[x + 5,y - 4], [x + 9,y - 22], [x + 23,y - 27]], '#81897d', 2.2);
  stroke(ctx, [[x + 23,y - 27],tip], '#8f9181', .63);
  polygon(ctx, [[tip[0]-4,tip[1]],[tip[0]+4,tip[1]],[tip[0]+3,tip[1]+5],[tip[0]-2,tip[1]+5]], '#777765');
  const drip = windowed(p, .25, .91, .15);
  if (drip > .01) {
    spray(ctx, ...tip, p, 6, '165,148,112');
    feather(ctx, tip[0]+13*p, y+1, 3+18*p, 1.5+4*p, '154,132,105', .54*drip);
  }
}

function pedalBoat(ctx, p, env) {
  const x = 319 - 91 * p, y = 730 + 12 * p;
  wake(ctx, x + 6, y + .5, -1, .13, 17, env.time, .47);
  skiff(ctx, x, y, heading(-91, 12), 1.46);
  person(ctx,x-2,y-1,{size:.72,face:-1,walk:Math.sin(p*46)*.24});
  oval(ctx,x+5,y-1.05,2.75,2.54,'#7c9a93');
  for (let i=0;i<5;i++) {
    const a=p*46+i*Math.PI*2/5;
    stroke(ctx,[[x+5,y-1.05],[x+5+2.7*Math.cos(a),y-1.05+2.48*Math.sin(a)]],'#a9ac97',.51);
  }
  ripple(ctx,x+6,y+1,(p*8)%1,8,.58);
}

function liftBridge(ctx, p) {
  const x = 181, y = 554;
  const rise = (phase(p,.08,.38)-phase(p,.74,.99))*1.35, cross = phase(p,.30,.79);
  const end = [x-32*Math.cos(rise), y+5*Math.cos(rise)-23*Math.sin(rise)];
  stroke(ctx,[[x,y],[x-5,y+7]],'#899386',3.5);
  stroke(ctx,[[x-32,y+5],[x-34,y+10]],'#7d8980',3.2);
  hull(ctx,x-17 + 7*cross,y+24-34*cross,1,.64,'fast',-.13);
  stroke(ctx,[[x,y],end],'#a6a698',3);
  stroke(ctx,[[x,y-3],[end[0],end[1]-3]],'#c0bda9',.69);
  stroke(ctx,[[x,y-3],[x,y],[end[0],end[1]],[end[0],end[1]-3]],'#87948a',.48);
}

function floatingStep(ctx, p, env) {
  const x = 158, y = 774, u = phase(p,.14,.80), tilt = Math.sin(u*Math.PI*2)*2.05;
  const pr = ground(x,y,-.26 + tilt*.095,1.22);
  water(ctx,x,y,15);
  box(ctx,pr,-9,9,6,.05,1.63,timber);
  for(let i=-8;i<9;i+=2) stroke(ctx,[pr(i,-2.9,1.64),pr(i,2.9,1.64)],'#877a64',.51);
  const to=pr(mix(-10,6,u),.32,1.65);
  person(ctx,...to,{size:1.05,walk:Math.sin(env.time*7.8)});
  ripple(ctx,x-8*Math.sign(tilt),y,(p*2.6)%1,12,.42);
}

function mooringSleeve(ctx, p) {
  const x=149,y=718, up=windowed(p,.15,.89,.22), fit=phase(p,.37,.66);
  hull(ctx,x+27,y+10,-1,.87,'work',-.08);
  person(ctx,x-11,y-2,{face:1,size:1.03,arm:.5+.5*up});
  curve(ctx,[x-10,y-4],[x+4,y+1-9*up],[x+21,y+8],'#b1a48b',.77);
  const sx=mix(x-7,x+2,fit), sy=y-3-3*up;
  stroke(ctx,[[sx-3,sy-1],[sx+3,sy+1]],'#9c785d',1.53);
  oval(ctx,x-8,y-2,1.1,.7,'#9a9883');
}

function hydrofoil(ctx,p,env) {
  const x=262+230*p,y=577-28*p, lift=phase(p,.16,.62)*(1-phase(p,.87,1)), rise=10*lift;
  for(const u of [-6,7]) {
    wake(ctx,x+u,y-.6,1,-.13,31,env.time+u,.38);
    stroke(ctx,[[x+u-1,y-rise],[x+u,y]],'#829d96',1.25);
  }
  hull(ctx,x,y-rise,1,1.31,'fast',-.08*lift);
  feather(ctx,x-5,y+1,14,2,'32,64,73',.44+lift*.1);
}

function sinkingDock(ctx,p) {
  const x=180,y=684, lower=windowed(p,.12,.89,.24), out=phase(p,.34,.85);
  const pr=ground(x,y+2.4*lower,-.22,1.19);
  water(ctx,x,y,24);
  ctx.save(); ctx.globalAlpha *= 1-.48*lower;
  box(ctx,pr,-16,16,12,.2,1.7,steel);
  box(ctx,pr,-16,16,1.8,1.7,3.5,steel,-6.4);
  box(ctx,pr,-16,16,1.8,1.7,3.5,steel,6.4);
  ctx.restore();
  hull(ctx,x+39*out,y-3*(1-lower)-7*out,1,.93,'fast');
  ripple(ctx,x+6,y, (p*2.4)%1,26,.64);
}

function hingedFloat(ctx,p) {
  const x=173,y=581, tilt=.24+1.22*(.5+.5*Math.sin(p*25))**2, top=[x+13*Math.cos(tilt),y-11*Math.sin(tilt)];
  oval(ctx,x-1,y+1,3,1.27,'#627d77');
  stroke(ctx,[[x,y+1],[x-1,y-12]],'#9a9c85',1.65);
  polygon(ctx,[[x,y-2],top,[top[0]+2,top[1]+1.5],[x+1.4,y]],'#a8a78b');
  oval(ctx,x,y-1,1.04,.81,'#536861');
  ripple(ctx,x+8,y+1,(p*3.7)%1,11,.48);
}

function ferryPassage(ctx,p) {
  const x=341,y=513, car=phase(p,.17,.82);
  hull(ctx,x,y,1,1.85,'ferry',-.018);
  polygon(ctx,[[x-16,y-8],[x+14,y-8],[x+14,y-2],[x-16,y-2]],'#384e50');
  ctx.save();
  ctx.beginPath();ctx.rect(x-15,y-7.7,28,5.1);ctx.clip();
  const cx=mix(x-22,x+17,car);
  feather(ctx,cx+6,y-4,8,2.7,'207,188,129',.63);
  polygon(ctx,[[cx-5,y-3],[cx+4,y-3],[cx+3.4,y-5],[cx-3,y-6],[cx-5,y-5]],'#8c8f7e');
  for(const u of [-3,2.6]) oval(ctx,cx+u,y-3,.75,.62,'#4e5b59');
  ctx.restore();
  for(const u of [-16,-6,4,14])stroke(ctx,[[x+u,y-8],[x+u,y-2]],'#abb3a5',.68);
}

function kayakRoll(ctx,p) {
  const x=227+19*p,y=813+.6*Math.sin(p*12), roll=phase(p,.18,.67)*Math.PI*2;
  const edge=Math.cos(roll), under=(1-edge)/2;
  water(ctx,x,y,13);
  oval(ctx,x,y+under*1.3,11,1.3+Math.abs(Math.sin(roll))*1.2,edge>=0?'#a18a5a':'#616955',-.13);
  if(edge>-.16) {
    person(ctx,x,y+1.7*under,{size:.87,face:1,arm:.68});
    const a=roll-.31;
    stroke(ctx,[[x-7*Math.cos(a),y-3-4*Math.sin(a)],[x+7*Math.cos(a),y-3+4*Math.sin(a)]],'#d0bea0',.62);
  }
  ripple(ctx,x,y+1,p,16,.7);
  if(p>.60&&p<.86) spray(ctx,x+3,y+.1,p,9);
}

function bubbleBarrier(ctx,p) {
  const x=228,y=644;
  for(let i=0;i<19;i++) {
    const f=(p*5+i*.137)%1;
    const bx=x+8*Math.sin(i*.27)+i*1.1, by=y+i*1.68;
    oval(ctx,bx+f*1.4,by-f*3.3,.46+f*.59,.37+f*.19,'rgba(201,222,218,'+(.57*(1-f))+')');
  }
  for(let i=0;i<8;i++) {
    const u=(p+i*.12)%1, split=phase(u,.36,.68), side=i%2?1:-1;
    oval(ctx,x-26+48*u+side*15*split,y+5+i*3.2+side*8*split,1.65,.59,i%2?'#9b9f78':'#a8bcb1',u*2);
  }
}

function fishingLight(ctx,p,env) {
  const x=250,y=852, grow=phase(p,.18,.48), swell=1+.11*Math.sin(env.time*2.4);
  hull(ctx,x,y-.6,1,1.15,'work');
  feather(ctx,x+3,y+6,25*grow*swell+.5,7*swell,'105,177,158',.64*grow);
  for(let i=0;i<7;i++) {
    const d=i*3.2-10;
    curve(ctx,[x+d,y+3],[x+d+3,y+4+i*.4],[x+d+6,y+3.5+i*.7],'rgba(157,208,181,'+(.34*grow)+')',.66);
  }
}

function sidePlatform(ctx,p,env) {
  const x=212,y=737, move=phase(p,.16,.85), px=x-19+38*move;
  hull(ctx,x,y,1,2.16,'work');
  water(ctx,px,y+8,9);
  const pr=ground(px,y+7,-.09,.86);
  box(ctx,pr,-7,7,5,.07,.85,steel);
  stroke(ctx,[pr(-6,-2,.7),pr(-6,-2,3.2),pr(6,-2,3.2),pr(6,-2,.7)],'#b4b4a2',.62);
  for(const d of [-4,4]) oval(ctx,px+d,y+4+.65*phase(p,.72,.92),1.25,.83,'#495b59');
  person(ctx,px+1,y+6,{size:.96,face:1,walk:Math.sin(env.time*7)*.3});
  ripple(ctx,px,y+8,(p*3)%1,9,.45);
}

function fishFeed(ctx,p) {
  const x=200,y=805, gather=windowed(p,.12,.90,.25), pulse=phase(p,.16,.84);
  ripple(ctx,x,y,(p*4)%1,12,.8*gather);
  for(let i=0;i<12;i++) {
    const angle=i*2.399+p*.84,r=9+(13+i%4*5)*(1-gather);
    const bx=x+r*Math.cos(angle), by=y+r*.44*Math.sin(angle);
    oval(ctx,bx,by,1.45,.56,'rgba(48,75,75,.78)',angle+pulse*.25);
  }
}

function satelliteDish(ctx,p) {
  const x=238,y=672, t=phase(p,.13,.70), back=phase(p,.71,.85);
  hull(ctx,x,y,1,1.18,'work');
  const angle=-1.22+2.3*t-.24*back;
  const cx=x+3*Math.sin(angle), cy=y-13;
  stroke(ctx,[[x,y-7],[x,y-11],[cx,cy]],'#99a095',.75);
  oval(ctx,cx,cy,4.6,1.15+Math.abs(Math.cos(angle))*1.7,'#c4c2aa',angle*.71);
  stroke(ctx,[[cx,cy],[cx+Math.sin(angle)*3,cy-3]],'#657e7a',.62);
}

export const marineScenes = [
  ['research-sub', 8.2, researchSub], ['boat-outriggers', 7.1, outriggers],
  ['boat-hook', 7.3, boatHook], ['fireboat-spray', 8.6, fireboatSpray],
  ['raft-check', 7.9, raftCheck], ['dredge-drain', 8.4, dredge],
  ['pedal-paddlewheel', 8.3, pedalBoat], ['lift-footbridge', 9.1, liftBridge],
  ['floating-step', 7.6, floatingStep], ['mooring-sleeve', 7.5, mooringSleeve],
  ['hydrofoil-lift', 8.5, hydrofoil], ['sinking-dock', 9.2, sinkingDock],
  ['hinged-float', 7.8, hingedFloat], ['ferry-passage', 8.6, ferryPassage],
  ['kayak-roll', 7.4, kayakRoll], ['bubble-barrier', 8, bubbleBarrier],
  ['fishing-light', 9, fishingLight, 'dusk'], ['side-platform', 8.2, sidePlatform],
  ['fish-feed', 7.9, fishFeed], ['satellite-dish', 7.6, satelliteDish],
].map(([id, duration, draw, condition]) => ({ id, duration, draw, condition }));
