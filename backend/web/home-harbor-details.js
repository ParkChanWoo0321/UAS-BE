// Artwork is registered to the unscaled 1536 × 1024 waterfront photograph.
const tau = Math.PI * 2;
const saturate = n => Math.min(1, Math.max(0, n));
const distance = (a, b, x, y) => Math.hypot(a - x, b - y);
function smooth(a, b, value) {
  const k = saturate((value - a) / (b - a));
  return k * k * (3 - 2 * k);
}
function polygon(ctx, vertices) {
  ctx.beginPath();
  vertices.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
}
function oval(ctx, x, y, rx, ry, color, tilt = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, 0, tau);
  ctx.fill();
}
function photographPoint(photoBounds, x, y) {
  return { x: (x - photoBounds.left) / photoBounds.width * (1536 / 1.88),
    y: ((y - photoBounds.top) / photoBounds.height + .18) * (1024 / 1.18) };
}

// The animation already measures both axles to steer its models. Those same
// stations locate the lamps and the wheels when the desktop crops the photograph.
const referenceCache = new WeakMap();
function references(env) {
  const photo = env.photoElement;
  if (!photo) return null;
  if (!referenceCache.has(photo)) {
    function vehicle(selector) {
      const route = photo.querySelector(selector);
      return { route, canvas: route?.querySelector('canvas'), previous: route?.querySelector('[data-axle-station="previous"]'),
        next: route?.querySelector('[data-axle-station="next"]') };
    }
    referenceCache.set(photo, { photo, truck: vehicle('.patrol-quay-vehicle--lower'), van: vehicle('.patrol-quay-vehicle--title'),
      hook: photo.querySelector('.patrol-crane-hook'), cargo: photo.querySelector('.patrol-crane-cargo') });
  }
  return referenceCache.get(photo);
}
function pose(env, kind) {
  const refs = references(env), actor = refs?.[kind];
  if (!actor?.canvas || !actor.previous || !actor.next) return null;
  const photo = refs.photo.getBoundingClientRect();
  const a = actor.previous.getBoundingClientRect(), b = actor.next.getBoundingClientRect();
  const back = photographPoint(photo, a.left, a.top), front = photographPoint(photo, b.left, b.top);
  if (actor.route.dataset.quayDirection === 'return') return { back: front, front: back, canvas: actor.canvas };
  return { back, front, canvas: actor.canvas };
}

const vanTurns = [[185, 366], [164, 371], [155, 382]];
function turnSignal(ctx, p, env) {
  const vehicle = pose(env, 'van');
  if (!vehicle || !env.van) return;
  const { front, back } = vehicle, { x, y } = env.van;
  const dx = front.x - back.x, dy = front.y - back.y;
  const len = Math.hypot(dx, dy);
  if (len < .2) return;
  // The indicator on the inside of each bend goes dark as the van straightens.
  const target = vanTurns.reduce((best, v) => distance(...v, x, y) < distance(...best, x, y) ? v : best);
  const approach = ((target[0] - x) * dx + (target[1] - y) * dy) / len;
  const pulse = (env.time * 1.43) % 1;
  if (approach < -2.5 || approach > 14 || pulse > .6 || y < 363 || y > 392) return;
  const side = (target === vanTurns[1] ? -1 : 1) * (dy + dx > 0 ? 1 : -1);
  const width = Math.max(.8, len * .19);
  const px = front.x + dx * .25 - side * dy / len * width;
  const py = front.y + dy * .25 + side * dx / len * width - .9;
  ctx.globalAlpha *= smooth(0, .1, pulse) * (1 - smooth(.46, .59, pulse));
  oval(ctx, px, py, 1.45, .84, 'rgba(242,167,66,.33)');
  oval(ctx, px, py, .78, .53, '#efb869');
}

const craneStates = new WeakMap();
function craneReady(env) {
  const hook = references(env)?.hook;
  if (!hook) return false;
  const state = parseFloat(getComputedStyle(hook).getPropertyValue('--harbor-container-grounded'));
  return state >= .93;
}
function enterCrane(env) {
  const refs = references(env);
  if (!refs?.hook || !refs.cargo) return;
  const {hook, cargo, photo} = refs;
  const state = { opacity: hook.style.opacity, normalOpacity: Number(getComputedStyle(hook).opacity),
    playState: hook.style.animationPlayState, hook };
  hook.style.animationPlayState = 'paused';
  const box = cargo.getBoundingClientRect(), bounds = photo.getBoundingClientRect();
  const center = photographPoint(bounds, box.left + box.width / 2, box.top);
  state.x = center.x;
  state.y = center.y;
  state.width = Math.max(4, box.width / bounds.width * (1536 / 1.88));
  state.height = Math.max(2.4, box.height / bounds.height * (1024 / 1.18));
  craneStates.set(photo, state);
}
function exitCrane(env) {
  const refs = references(env), state = craneStates.get(env.photoElement);
  if (!state) return;
  refs.hook.style.opacity = state.opacity;
  refs.hook.style.animationPlayState = state.playState;
  craneStates.delete(refs.photo);
}
function craneCable(ctx, p, env) {
  const state = craneStates.get(env.photoElement);
  if (!state) return;
  const {x,y,width,height} = state;
  state.hook.style.opacity = String(state.normalOpacity * (1 - ctx.globalAlpha));
  const hoist = smooth(.21, .50, p) * (1 - smooth(.73, .97, p));
  const sway = Math.sin((p-.20) * 21) * Math.exp(-Math.max(0, p-.20) * 5) * hoist;
  const hookX = x + 2.1*sway, hookY = y - height*.6 - 16*hoist;
  const slack = 1.9 * Math.sin(Math.PI * smooth(.04, .25, p));
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(49,62,66,.84)'; ctx.lineWidth = .62;
  ctx.beginPath(); ctx.moveTo(238,273);
  ctx.quadraticCurveTo((238+hookX)/2+slack,(273+hookY)/2+slack,hookX,hookY); ctx.stroke();
  ctx.lineWidth = .75; ctx.beginPath(); ctx.arc(hookX+.60, hookY, .80, 0, Math.PI*1.58); ctx.stroke();
  const liftStraps = 1 - smooth(.08, .23, p) + smooth(.88, .97, p);
  ctx.beginPath(); ctx.moveTo(x-width*.39,y); ctx.lineTo(x,y-1-height*.48*liftStraps); ctx.lineTo(x+width*.39,y); ctx.stroke();
  ctx.fillStyle = '#94755b'; ctx.fillRect(x-width/2,y,width,height);
  ctx.fillStyle = '#bc9a77'; ctx.fillRect(x-width/2,y,width,.72);
  ctx.fillStyle = '#76604f'; for (let i=1;i<6;i++) ctx.fillRect(x-width/2+width*i/6,y+.85,.42,height-.9);
  ctx.fillStyle = 'rgba(42,48,48,.65)'; ctx.fillRect(x-width/2+.9,y+height,width,.5);
}

// Drain and reflected light share the photographed, south-facing wall under the crane.
const wharfFace = [[165,372.1],[273.5,368.4],[273.5,372.1],[164,378.8]];
function dockDrain(ctx, p, env) {
  const x=180.8, y=373.5, waterY=378.1;
  const flow = (1-smooth(.14,.65,p))*.85;
  ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x-.55,y); ctx.lineTo(x+.7,y-.15);
  ctx.strokeStyle='#293d40'; ctx.lineWidth=1.25; ctx.stroke();
  if (flow>.03) {
    ctx.beginPath(); ctx.moveTo(x+.20,y+.2);
    ctx.quadraticCurveTo(x+1.05,y+1.28,x+1.4+Math.sin(env.time*11)*.16,waterY);
    ctx.lineWidth = .42 + flow*.7; ctx.strokeStyle=`rgba(187,209,207,${.70*flow})`; ctx.stroke();
  }
  const drips = env.time * (p<.65 ? 2.1 : 1.15), drop = drips-Math.floor(drips);
  if (drop < .60 && p < .93) oval(ctx,x+1.35,y+.45+(waterY-y-.45)*(drop/.60)**2,.30,.48,'#bed2d0');
  const ring=(drop+.4)%1;
  ctx.beginPath(); ctx.ellipse(x+1.45,waterY+1.3,.6+3.2*ring,.22+.87*ring,-.10,0,tau);
  ctx.lineWidth=.43; ctx.strokeStyle=`rgba(184,212,215,${(1-ring)*.59})`; ctx.stroke();
}
function liftingTarp(ctx,p,env) {
  // A blue tarpaulin is visible on the parked flatbed beside the red container.
  const strength = (.27+.73*env.wind)*Math.sin(Math.PI*p);
  const u = strength * (.45+.55*Math.sin(env.time*3.7+.6*Math.sin(env.time))**2);
  const tipX = 116.45 + .42*u, tipY = 782.34-2.4*u;
  polygon(ctx,[[111.9,782.6],[115.64,785.1],[116.8,784.7],[tipX,tipY]]);
  ctx.fillStyle='rgba(35,51,49,.71)';ctx.fill();
  polygon(ctx,[[111.8,782.3],[114.4,782.35-.6*u],[tipX,tipY],[116.1,784.10-1.68*u],[114.1,783.71-.22*u]]);
  ctx.fillStyle='#708d91';ctx.fill();
  ctx.beginPath();ctx.moveTo(112.3,782.58);ctx.quadraticCurveTo(114.4,782.91-u,tipX,tipY);
  ctx.strokeStyle='#a0ada6';ctx.lineWidth=.40;ctx.stroke();
}
function seaweed(ctx,p,env) {
  // Shallow water is east of this corner throughout the small recirculation arc.
  for(let i=0;i<5;i++) {
    const q=saturate((p-i*.027)/.887), swirl=smooth(.25,.68,q), leave=smooth(.63,1,q);
    const theta=-1.83+swirl*3.62;
    const x=151+12*Math.cos(theta)-17*(1-smooth(0,.27,q))+leave*(13+i*1.4)+i*1.42;
    const y=942+6*Math.sin(theta)-12*(1-smooth(0,.25,q))+leave*(7-i*1.65)+i*.5;
    ctx.save();ctx.translate(x,y);ctx.rotate(.6*Math.sin(q*5+i*.4)+swirl*1.54+i*.43);
    const curl=Math.sin(env.time*2+i)*.5;
    ctx.beginPath();ctx.moveTo(-3.4,.3);ctx.quadraticCurveTo(-1.1,-1.8+curl,1.2,.12);ctx.quadraticCurveTo(2.2,.62,3.4,-.4);
    ctx.strokeStyle=i%2?'#515844':'#675d42';ctx.lineWidth=.64;ctx.stroke();
    oval(ctx,-.85,-.38,1.5,.39,'#787954',-.48); oval(ctx,1.4,.2,.88,.38,'#656946',.37);ctx.restore();
  }
}

const joints = [[105,739.1],[86,776.0],[80,816.2],[67,899.4],[27,954.6]];
function nearJoint(env) {
  const center=env.truck;
  if (!center) return null;
  return joints.find(([x,y])=>Math.abs(center.y-y)<29 && Math.abs(center.x-x)<17);
}
const suspension = new WeakMap();
function enterJoint(env) {
  const canvas=references(env)?.truck.canvas, joint=nearJoint(env);
  if (canvas && joint) suspension.set(env.photoElement,{canvas,joint,transform:canvas.style.transform});
}
function exitJoint(env) {
  const s=suspension.get(env.photoElement);
  if (s) {s.canvas.style.transform=s.transform;suspension.delete(env.photoElement);}
}
function wheelJoint(ctx,p,env) {
  const state=suspension.get(env.photoElement), v=pose(env,'truck');
  if (!state || !v) return;
  const [x,y]=state.joint;
  ctx.beginPath();ctx.moveTo(x-8.8,y+.9);ctx.lineTo(x+8.3,y-.85);
  ctx.lineWidth=.46;ctx.strokeStyle='rgba(68,64,53,.71)';ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-8.8,y+1.35);ctx.lineTo(x+8.3,y-.40);
  ctx.strokeStyle='rgba(201,188,157,.47)';ctx.stroke();
  function lift(point) {
    const delta=point.y+(point.x-x)*.102-y;
    return Math.abs(point.x-x)<9 ? Math.exp(-delta*delta/1.12) : 0;
  }
  const a=lift(v.front), b=lift(v.back);
  state.canvas.style.transform=`translateY(${(-.70*(a+b)).toFixed(2)}px) rotate(${((a-b)*1.25*Math.sign(v.front.x-v.back.x)).toFixed(2)}deg)`;
}

function windowReflection(ctx,p,env) {
  const van=env.van;
  if(!van) return;
  const exposure=1-smooth(8,25,distance(van.x,van.y,155,389));
  if (!exposure) return;
  // Each little window of the white store occludes the reflection independently.
  const panes=[[147.6,398.2,1.9,1.95],[151.2,398.1,2.0,2.10],[154.2,398.2,1.7,1.9],
    [160.4,397.7,2.1,2.05],[165.8,397.6,2.5,2.05]];
  ctx.beginPath(); for (const [x,y,w,h] of panes) ctx.rect(x,y,w,h);ctx.clip();
  const cx=159.5+(van.x-155)*.83-(van.y-387)*.80;
  const tint=ctx.createLinearGradient(cx-3.6,0,cx+3.6,0);
  tint.addColorStop(0,'rgba(193,195,177,0)');tint.addColorStop(.3,`rgba(190,196,186,${.43*exposure})`);
  tint.addColorStop(.58,`rgba(227,223,198,${.59*exposure})`);tint.addColorStop(1,'rgba(209,214,192,0)');
  ctx.fillStyle=tint;ctx.fillRect(cx-3.6,397,7.2,4.1);
}
function dryingRoad(ctx,p) {
  const edge=[[80,721],[103,717],[105,731],[99,746],[94,761],[90,776],[87,786],[76,785],[75,768],[77,743]];
  polygon(ctx,edge);ctx.clip();
  ctx.fillStyle=`rgba(46,69,77,${.25*(1-smooth(.05,.7,p))})`;ctx.fillRect(72,715,38,74);
  // The worn wheel channels and the strip nearest the shed stay wet longer.
  for (const offset of [-4.1,4.4,-9.2]) {
    const remaining=1-smooth(.38,.99,p);
    ctx.beginPath();ctx.moveTo(96+offset,718);ctx.bezierCurveTo(95+offset,739,86+offset,747,83.7+offset,787);
    ctx.lineWidth=offset < -8 ? 4.2 : 1.43;ctx.strokeStyle=`rgba(50,72,77,${remaining*.32})`;ctx.stroke();
  }
}
function cabinLight(ctx,p) {
  // This is the forward face of the stationary white workboat on the lower berth.
  const windows = smooth(.06,.22,p), door = smooth(.44,.59,p)*(1-smooth(.76,.93,p));
  ctx.fillStyle=`rgba(253,211,142,${.88*windows})`;
  for(const [x,y] of [[151.2,644.2],[155.4,643.5],[162.2,642.2]]) ctx.fillRect(x,y,1.12,1.31);
  const spill=ctx.createLinearGradient(0,648.9,0,653.1);
  spill.addColorStop(0,`rgba(248,197,121,${.70*door})`);spill.addColorStop(1,'rgba(229,179,105,0)');
  polygon(ctx,[[166.7,648.5],[167.1+1.9*door,648.35],[172.1,652.0],[167.8,653.3]]);ctx.fillStyle=spill;ctx.fill();
  ctx.fillStyle=`rgba(252,208,134,${door*.90})`;ctx.fillRect(166.5,645.4,2.0*door,3.5);
}
function wallCaustics(ctx,p,env) {
  polygon(ctx,wharfFace);ctx.clip();
  for(let row=0;row<3;row++) {
    ctx.beginPath();
    for(let x=161;x<277;x+=2) {
      const local=x-166, t=env.time*.92;
      const y=374.0-local*.041+row*1.35+Math.sin(local*.193+t+row*.81)*.70+Math.sin(local*.063-t*1.3)*.67;
      if(x===161)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.lineWidth=.52+row*.09;ctx.strokeStyle=`rgba(174,204,194,${.19+.09*Math.sin(env.time+row)**2})`;ctx.stroke();
  }
}
function roofVent(ctx,p,env) {
  ctx.save();ctx.translate(47.0,658.3);
  oval(ctx,1.7,1.8,4.4,1.07,'rgba(53,59,60,.38)',-.10);
  oval(ctx,0,.70,3.35,1.2,'#646e72',-.06);
  const cap=ctx.createLinearGradient(-2.7,-3.3,2.8,.8);
  cap.addColorStop(0,'#b7b8a9');cap.addColorStop(.47,'#919d9c');cap.addColorStop(1,'#56686e');
  oval(ctx,0,-.68,2.71,2.05,cap);
  ctx.beginPath();ctx.ellipse(0,-.68,2.68,2.01,0,0,tau);ctx.clip();
  const phase=(env.time*.7+env.wind*.23)*tau;
  for(let i=0;i<8;i++) {
    const a=phase+i*tau/8;if(Math.cos(a)<0)continue;
    const side=Math.sin(a);
    ctx.beginPath();ctx.moveTo(side*.94,-2.61);ctx.quadraticCurveTo(side*3.9,-1.49,side*2.17,.93);
    ctx.strokeStyle=`rgba(224,223,196,${.18+.33*Math.cos(a)**2})`;ctx.lineWidth=.51;ctx.stroke();
  }
  ctx.restore();
}

const roofAreas=[[[37,427],[90,424],[96,438],[34,441]],[[99,425],[191,414],[201,421],[99,434]],
  [[3,494],[59,487],[71,494],[2,503]],[[55,378],[101,375],[105,384],[53,389]],
  [[149,350],[178,348],[179,354],[149,357]],[[168,357],[192,353],[196,358],[170,363]],
  [[79,388],[104,387],[104,392],[78,394]],[[143,396],[173,392],[176,397],[145,401]],
  [[3,630],[74,617],[77,638],[0,649]],[[8,656],[66,652],[62,671],[0,666]]];
function heightAt(x,y) {
  return roofAreas.some(area=>{
    let inside=false;
    for(let i=0,j=area.length-1;i<area.length;j=i++) {
      const [ax,ay]=area[i],[bx,by]=area[j];
      if((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
    }
    return inside;
  });
}
function gullShadow(ctx,p,env) {
  const bird=env.gull;
  if(!bird || bird.x<0 || bird.x>258 || bird.y<212 || bird.y>705) return;
  const roof=heightAt(bird.x+7,bird.y+10);
  const x=bird.x+(roof?6.7:12.2), y=bird.y+(roof?9:21);
  // Clip to the quay outline so a roof-level shadow cannot spill onto open water.
  polygon(ctx,[[0,185],[179,185],[122,277],[143,336],[150,348],[276,354],[278,373],
    [158,377],[145,397],[179,396],[177,412],[204,417],[207,465],[164,468],
    [152,501],[136,547],[110,613],[149,689],[145,735],[0,735]]);
  ctx.clip();
  // Only the gull's shadow jumps at a roof edge, leaving its flight unaltered.
  const span=roof?5.65:6.8, wing=Math.sin(env.time*tau/3.15)*.85;
  ctx.beginPath();ctx.moveTo(x-span,y-1.13-wing*.45);
  ctx.quadraticCurveTo(x-span*.55,y-2.42-wing,x,y);
  ctx.quadraticCurveTo(x+span*.43,y-1.4-wing,x+span,y+.55);
  ctx.lineCap='round';ctx.lineWidth=roof?1.06:1.33;ctx.strokeStyle=roof?'rgba(30,41,43,.42)':'rgba(38,48,48,.29)';ctx.stroke();
  oval(ctx,x,y+.1,.68,1.2,'rgba(34,45,46,.34)',.57);
}
function cornerHeadlights(ctx,p,env) {
  if(!env.van) return;
  // The loading shed wall receives light first as the van approaches the doorway.
  const {x,y}=env.van;
  const vis=1-smooth(7,26,distance(x,y,181,369));
  if (vis<=0) return;
  const center=179.4+.64*(x-178.4)-.69*(y-368.2);
  polygon(ctx,[[169.1,360.4],[194.4,357.9],[194.4,366.3],[169.1,367.5]]);ctx.clip();
  ctx.save();ctx.translate(center,364.3);ctx.scale(1,.42);
  const g=ctx.createRadialGradient(0,0,.2,0,0,7.8);
  g.addColorStop(0,`rgba(248,211,144,${vis*.63})`);g.addColorStop(.42,`rgba(227,187,117,${vis*.35})`);g.addColorStop(1,'rgba(223,180,108,0)');
  ctx.fillStyle=g;ctx.fillRect(-8,-8,16,16);ctx.restore();
}

export const detailScenes = [
  {id:'turn-signal',duration:13,ready:env=>Boolean(env.van && env.van.y>363 && env.van.y<392),draw:turnSignal},
  {id:'crane-cable',duration:8,ready:craneReady,enter:enterCrane,exit:exitCrane,draw:craneCable},
  {id:'dock-drain',duration:8,condition:'afterRain',draw:dockDrain},
  {id:'tarp-wind',duration:7,draw:liftingTarp},
  {id:'seaweed',duration:12,draw:seaweed},
  {id:'wheel-joint',duration:9,ready:env=>Boolean(nearJoint(env)),enter:enterJoint,exit:exitJoint,draw:wheelJoint},
  {id:'window-reflection',duration:11,ready:env=>Boolean(env.van && distance(env.van.x,env.van.y,155,389)<22),draw:windowReflection},
  {id:'dry-road',duration:13,condition:'afterRain',draw:dryingRoad},
  {id:'cabin-light',duration:12,condition:'dusk',draw:cabinLight},
  {id:'wall-caustics',duration:13,draw:wallCaustics},
  {id:'roof-vent',duration:11,draw:roofVent},
  {id:'gull-shadow',duration:8,ready:env=>Boolean(env.gull && env.gull.x>0 && env.gull.x<226 && env.gull.y>212 && env.gull.y<705),draw:gullShadow},
  {id:'corner-headlights',duration:11,condition:'dusk',ready:env=>Boolean(env.van && distance(env.van.x,env.van.y,181,369)<23),draw:cornerHeadlights},
];
