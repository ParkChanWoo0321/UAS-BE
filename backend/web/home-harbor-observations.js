import { box, ground, mix, oval, person, phase, polygon, stroke } from './home-harbor-yard-art.js';
import { bird, clamp, curve, feather, gait, hull, ripple, wake, windowed } from './home-harbor-scene-art.js';

function firstDrops(ctx,p) {
  // These marked points stay on the apron, while the sizes of the wet spots change.
  for(let i=0;i<45;i++) {
    const age=phase(p,i*.013,i*.013+.32);
    if(age<=0)continue;
    const x=78+(i*23%97)*.24,y=837+(i*59%101)*.45;
    feather(ctx,x,y,.53+4.63*age,.37+1.41*age,'58,86,89',.41*age);
    if(age<.25)ripple(ctx,x,y,age*3,2.7,.32);
  }
}

function clearCoast(ctx,p,env) {
  for(let i=0;i<7;i++) {
    const peel=phase(p,.09+i*.05,.62+i*.04);
    feather(ctx,118+26*i,232+3.69*i+2.3*env.wind,54,5.8+i*.37,'160,187,191',.25*(1-peel));
  }
  // The original coast pixels reappear through a thinning strip of mist.
  if(env.photo?.naturalWidth) {
    ctx.save();ctx.globalAlpha*=.22*phase(p,.23,.82);
    ctx.drawImage(env.photo,67,226,171,25,67,226,171,25);
    ctx.restore();
  }
}

const windowPanes=[[40,285],[44,289],[49,293],[55,298],[60,302],[69,309]];
function windowSun(ctx,p,env) {
  for(let i=0;i<windowPanes.length;i++){
    const [x,y]=windowPanes[i], power=windowed(p,.08+i*.095,.29+i*.093,.07);
    feather(ctx,x,y,2.6,1.95,'234,210,154',.79*power*(1-env.rain));
    if(power>.15)oval(ctx,x,y,.69,.54,`rgba(238,223,182,${.57*power})`);
  }
}

function reefRefraction(ctx,p,env) {
  for(let i=0;i<13;i++){
    const x=147+(i*17%39),y=903+(i*16%35),phaseShift=env.time*2+i*.83;
    const offset=Math.sin(phaseShift)*1.4, lift=.13+.17*Math.sin(phaseShift+.63)**2;
    feather(ctx,x+offset,y+.34*Math.cos(phaseShift),2.1+i%3*.62,.87+i%2*.42,'48,93,98',lift);
    curve(ctx,[x-1.66+offset,y+.15],[x+offset,y-1.25],[x+2+offset,y],
      `rgba(184,211,196,${lift*.75})`,.54);
  }
}

function moonPath(ctx,p,env) {
  const x=Math.min(702,(env.visibleRight??815)-54);
  for(let i=0;i<38;i++) {
    const t=i/38,y=225+t*424, flicker=Math.sin(env.time*2.25+i*4.7);
    const lane=x+(i%9-4)*(2.1+t*1.44)+5.2*flicker;
    const power=.48*(.14+.86*Math.sin(i*2.64+env.time)**2)*(1-t*.48);
    feather(ctx,lane,y,1.4+5.6*t,.46+1.19*t,'177,199,213',power);
  }
}

function leafInPuddle(ctx,p,env) {
  const t=phase(p,.09,.91),x=77+13*t,y=846+.7*Math.sin(p*6);
  feather(ctx,82,y,11.5,3.65,'82,112,115',.39);
  ctx.save(); ctx.translate(x,y);ctx.rotate(-.78+2.54*t);
  curve(ctx,[-1.85,0],[.15,-1.4],[2.0,0],'#a09466',1.25);
  stroke(ctx,[[-1.69,.12],[1.83,0]],'#bcaa7e',.45);ctx.restore();
  ripple(ctx,x+.25,y,(env.time*.93)%1,4.8,.51);
}

function dolphins(ctx,p,env) {
  const end=Math.min(781,(env.visibleRight??815)-24);
  const route=447+(end-447)*p;
  for(let i=0;i<3;i++){
    const t=(p*2.6-i*.17+.04)%1, raised=Math.sin(Math.PI*clamp(t*1.47));
    if(t<0)continue;
    const x=route-i*9,y=510+8*i+p*16;
    if(t<.65)polygon(ctx,[[x-4.2,y],[x-.19,y-1.8*raised],[x+.91,y-5*raised],[x+2.59,y-.9*raised],[x+4.2,y]],'#536c75');
    ripple(ctx,x,y+.4,t,8,.51);
  }
}

function runningTakeoff(ctx,p,env) {
  const t=phase(p,.13,.88), lift=phase(p,.40,.95);
  const x=224+96*t,y=547+12*t-57*lift, flap=.62*Math.sin(p*93);
  bird(ctx,x,y,.91,flap+.17);
  for(let i=0;i<7;i++){
    const start=.12+i*.046,pulse=(p-start)*4.0;
    if(pulse<=0||pulse>=1)continue;
    const u=phase(start,.13,.88);
    ripple(ctx,224+96*u,549+12*u,pulse,7,.63);
  }
}

function gullSteps(ctx,p,env) {
  const t=phase(p,.22,.82),x=248+22*t,y=360+2.0*t, nod=Math.sin(t*58)*.43;
  bird(ctx,x,y-1.1+nod,.65,.02);
  for(const side of [-1,1])stroke(ctx,[[x+side*.43,y-.68],[x+side*(.43+nod),y+1.5]],'#a59473',.47);
}

function eaveSwallows(ctx,p,env) {
  const t=phase(p,.03,.97), x=150+94*t,y=387-42*Math.sin(t*Math.PI);
  for(let i=0;i<3;i++){
    const bx=x-i*(3+8*t),by=y+4.5*i+8*Math.sin(t*3+i);
    bird(ctx,bx,by,.49+i*.04,.53*Math.sin(p*88+i),1);
    stroke(ctx,[[bx-1.1,by],[bx-2.51,by-.61],[bx-2.23,by+.16]],'#536566',.45);
  }
}

function hullShadow(ctx,p,env) {
  const {x,y}=env.boat;
  const t=phase(p,.10,.91), dx=mix(21,-19,t), depth=windowed(p,.1,.92,.25);
  ctx.save();
  polygon(ctx,[[x-37,y-5],[x-32,y-10],[x+25,y-11],[x+34,y-4],[x+25,y+7],[x-28,y+8]],'transparent');
  ctx.clip();
  feather(ctx,x+dx,y-1.2,33,4.9,'42,62,74',.39*depth);
  feather(ctx,x+dx-2,y-3,11,6.3,'43,67,78',.27*depth);
  ctx.restore();
}

function focusRing(ctx,p,env) {
  const {x,y}=env.gimbal;
  const turn=phase(p,.17,.76);
  ctx.save();ctx.translate(x,y+1.1);ctx.rotate(turn*1.27-.56);
  ctx.beginPath();ctx.ellipse(0,0,2.25,1.78,.19,0,Math.PI*2);
  ctx.strokeStyle='rgba(157,174,171,.83)';ctx.lineWidth=.33;ctx.stroke();
  for(const i of [0,1.7,3.69,5.05])stroke(ctx,[[2.02*Math.cos(i),1.53*Math.sin(i)],[2.41*Math.cos(i),1.94*Math.sin(i)]],'#c1c7b3',.39);
  ctx.restore();
}

function propTipGlint(ctx,p,env) {
  const {x,y}=env.propeller;
  const power=windowed(p,.23,.68,.18);
  const spin=env.time*33.6;
  for(const side of [-1,1]){
    feather(ctx,x+side*3.1*Math.cos(spin),y+side*4.8*Math.sin(spin),1.14,.95,'229,224,180',power*.59);
  }
}

function tangledFlag(ctx,p,env) {
  const x=236,y=348,fold=phase(p,.08,.46)-phase(p,.57,.92), width=9.4-7.65*fold;
  stroke(ctx,[[x,y],[x,y-17.2]],'#abae99',.69);
  const flick=.74*Math.sin(env.time*4.6)*env.wind;
  polygon(ctx,[[x,y-14.71],[x+width*.43,y-13.96],[x+width,y-14.76+flick],
    [x+width,y-12.49+flick],[x+width*.37,y-11.78],[x,y-12.05]],'#a97d67');
  stroke(ctx,[[x,y-13.73],[x+width*.48,y-13.14],[x+width,y-13.73+flick]],'#c3b58c',.58);
}

function rollingPail(ctx,p,env) {
  const {x,y}=env.coastal, roll=phase(p,.14,.69);
  const start=[x-9,y-1.5],dx=start[0]+12*roll, dy=start[1]-.83*roll;
  ctx.save();ctx.translate(dx,dy);ctx.rotate(roll*5);
  oval(ctx,0,0,2.14,1.33,'#a19c83');
  oval(ctx,.55,0,1.54,1.22,'#8a9e96');
  stroke(ctx,[[-1.38,-.81],[-1.39,.82]],'#c8c3aa',.48);ctx.restore();
  if(roll>.87)stroke(ctx,[[dx+1.66,dy-1.52],[dx+1.68,dy+1.08]],'#5a6e69',.66);
}

function dockWave(ctx,p,env) {
  const x=110,y=697, raise=phase(p,.13,.48)-phase(p,.61,.89);
  person(ctx,x,y,{size:1.09,arm:raise*(.63+.24*Math.sin(p*62)),face:1});
  const boatX=196+83*p,boatY=708-11*p;
  hull(ctx,boatX,boatY,1,1.1,'work');
  wake(ctx,boatX-9,boatY,1,-.14,32,env.time,.47);
}

function cabinBlind(ctx,p,env) {
  const x=171,y=482,close=phase(p,.11,.81);
  for(let i=0;i<4;i++){
    const a=x+i*4.45,b=y-i*.37;
    polygon(ctx,[[a,b],[a+3.9,b-.22],[a+4,b+3.2],[a,b+3.44]],'#5f7979');
    const height=close*3.31;
    polygon(ctx,[[a,b],[a+3.9,b-.22],[a+3.98,b+height-.22],[a,b+height]],'#a6aa96');
    if(close>.05)stroke(ctx,[[a,b+height],[a+3.98,b+height-.22]],'#bebba0',.43);
  }
}

function fromPierShade(ctx,p,env) {
  const x=256+168*p,y=396+17*p, sun=phase(x,272,316);
  ctx.save();ctx.globalAlpha *= .61+.39*sun;
  hull(ctx,x,y,1,1.45,'work');
  ctx.restore();
  feather(ctx,x-1.5,y-5.5,8,1.85,'228,214,166',.29*sun);
  wake(ctx,x-14,y,1,.12,36,env.time,.34+.30*sun);
}

function signalMirror(ctx,p,env) {
  const x=262,y=355, lifts=phase(p,.14,.53);
  person(ctx,x,y,{size:.89,arm:.71*lifts,face:1});
  const steer=1.4*Math.sin(p*26);
  oval(ctx,x+1.55,y-3.65-2.47*lifts,1.06,.8,'#b9c2ba',steer);
  for(const flash of [.47,.67]){
    const power=windowed(p,flash,flash+.105,.04);
    feather(ctx,x+1.55,y-3.65-2.45*lifts,4.3,2.28,'231,219,175',.83*power);
  }
}

function foldWorkbench(ctx,p,env) {
  const x=67,y=814, take=phase(p,.03,.28), fold=phase(p,.31,.80),out=phase(p,.81,.98);
  const a=x-6.1*out,b=y-2.81*out;
  stroke(ctx,[[a-4,b-3.55],[a+4.3,b-4.24]],'#b3a48a',1.25);
  for(const side of [-1,1])stroke(ctx,[[a+side*3.2,b-3.72],[a+side*(3.24-2.93*fold),b-.16-3.27*fold]],'#7a8279',.77);
  if(take<.99)oval(ctx,a+take*4,b-4.44-take*1.4,1.17,.75,'#8c9a90');
  person(ctx,a-5,b+1.22,{size:.91,arm:.66,face:1,walk:gait(env.time,out>0&&out<1)});
}

function calmBoundary(ctx,p,env) {
  const start=268+224*phase(p,.05,.97);
  for(let k=0;k<9;k++) {
    const y=603+9.5*k, heat=.25+.27*Math.sin(k*2.81+env.time)**2;
    feather(ctx,start+2.7*k,y,71,3.3,'127,161,168',heat*.64);
    for(let i=0;i<7;i++) {
      const x=start+13*i-34,alpha=.23*Math.sin(i/7*Math.PI)*(1-k/10);
      curve(ctx,[x,y],[x+2.54,y-1.4],[x+10.2,y+.51],`rgba(191,212,204,${alpha})`,.44);
    }
  }
}

function standingWave(ctx,p,env) {
  for(let layer=0;layer<3;layer++){
    const t=env.time*2.8-layer*.84;
    const lift=1.1+2.13*Math.sin(t)**2;
    ctx.beginPath();
    for(let i=0;i<=32;i++){
      const f=i/32,x=148+f*74,y=562+layer*3.45+Math.sin(f*Math.PI*3)*lift*Math.sin(t);
      if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.lineWidth=.44+lift*.15;
    ctx.strokeStyle=`rgba(177,206,203,${.19+.17*lift/3.3})`;ctx.stroke();
  }
}

function fenceShadows(ctx,p) {
  const drift=mix(3.1,12.4,phase(p,.08,.91));
  for(let i=0;i<8;i++){
    const x=103-i*.84,y=712+6.65*i;
    curve(ctx,[x,y],[x-drift*.58,y+drift*.48],[x-drift,y+drift*.90],'rgba(49,73,72,.30)',.79+.08*Math.sin(i));
  }
  stroke(ctx,[[101-drift*.51,711+drift*.41],[95.9-drift*.51,759.4+drift*.42]],'rgba(61,75,70,.24)',.74);
}

function roofMirage(ctx,p,env) {
  if(!env.photo?.naturalWidth)return;
  const strength=windowed(p,.03,.94,.25)*(1-env.rain);
  ctx.save();
  ctx.globalAlpha*=.57*strength;
  for(let row=0;row<23;row++){
    const y=608+row*.63, shift=.95*Math.sin(row*.89+env.time*4.3)*Math.sin(row/23*Math.PI)*strength;
    ctx.drawImage(env.photo,4,y,70,.88,4+shift,y,70,.88);
  }
  ctx.restore();
  feather(ctx,42,618,34,6.6,'183,191,177',.12*strength);
}

function railingDrip(ctx,p,env) {
  const x=110.7,y=788;
  for(let j=0;j<2;j++){
    const t=(p*2.13+j*.42)%1, swell=phase(t,.0,.54),drop=phase(t,.55,.92);
    const a=x+5.9*j,b=y+drop*8.75-.6*j;
    oval(ctx,a,b,.33+.58*swell*(1-drop),.48+.99*swell*(1-drop),'rgba(184,209,200,.69)',.14);
    oval(ctx,a-.18,b-.26,.25,.39,'rgba(218,231,217,.58)',.21);
    ripple(ctx,a,y+8.3,(t-.79)*5.0,3.6,.51);
  }
}

function wirePerch(ctx,p,env) {
  const x=46,y=385,arrival=phase(p,.08,.43), elapsed=Math.max(0,p-.42);
  const quiver=1.32*Math.sin(elapsed*50)*Math.exp(-elapsed*10);
  curve(ctx,[x-22,y-1.87],[x,y+1.55+quiver],[x+28,y-3.95],'#61767191',.68);
  bird(ctx,x-5,y-.24+quiver*.68,.48,.02);
  bird(ctx,x+7+29*(1-arrival),y-1.04-18*(1-arrival)+quiver*.69,.50,
    (1-arrival)*Math.sin(env.time*13),-1);
}

function heronStep(ctx,p,env) {
  const t=phase(p,.11,.91),x=168+12.8*t,y=754+2.18*t, stepping=Math.sin(p*34);
  for(const side of [-1,1]){
    const dx=side*1.38+side*stepping,dy=-1.71*Math.max(0,side*stepping);
    stroke(ctx,[[x-.15+side*.88,y-6.96],[x+.14+dx*.37,y-3.42],[x+dx,y+dy]],'#818980',.63);
    ripple(ctx,x+dx,y+dy,(p*5.38+side*.16)%1,4.8,.44);
  }
  oval(ctx,x-.11,y-7.9,4.4,1.75,'#9ca6a0',-.11);
  curve(ctx,[x-3.6,y-8.12],[x+3.59,y-8.66],[x+3.30,y-15.30],'#bbc0b4',1.05);
  oval(ctx,x+4.02,y-15.18,1.17,.63,'#bcc4b5');
  stroke(ctx,[[x+4.70,y-15.04],[x+7.00,y-14.89]],'#b2a37e',.39);
}

function migratingFormation(ctx,p,env) {
  const end=Math.min(781,(env.visibleRight??815)-38), x=mix(271,end,p), y=253-25*p;
  const switchLead=phase(p,.32,.72);
  for(let i=0;i<9;i++){
    const side=i%2?1:-1, rank=Math.ceil(i*.5), change=i===0?switchLead:i===4?-switchLead:0;
    const bx=x-rank*7.76-change*19,by=y+side*rank*4.04+8*change+.91*Math.sin(env.time*2+i);
    bird(ctx,bx,by,.43,.54*Math.sin(p*75+i*.81),1);
  }
}

function crabs(ctx,p,env) {
  for(let i=0;i<3;i++){
    const t=phase(p,.16+.071*i,.77+.051*i),x=149+i*6.1+9.2*t,y=913+3.1*i-4.5*t;
    ctx.save();ctx.translate(x,y);
    for(const side of [-1,1])for(let n=0;n<3;n++){
      const step=.68*Math.sin(env.time*7.21+i+n+side*.65);
      stroke(ctx,[[side*.65,n*.41],[side*(1.63+step),n*.66+.64]],'#7c7c6b',.49);
    }
    oval(ctx,0,.04,1.72,1.12,'#9b8970');ctx.restore();
  }
}

function jellyfish(ctx,p,env) {
  for(let i=0;i<4;i++){
    const phaseShift=p*21+i*.94, fold=.68+.26*Math.sin(phaseShift);
    const x=188+i*9.3+23*p,y=923+6.6*i-3.9*p+1.75*Math.cos(phaseShift);
    feather(ctx,x,y,4.1*fold,2.3/fold,'184,199,184',.46);
    for(let n=0;n<3;n++)curve(ctx,[x-1+n,y],[x-2+n+.81*Math.sin(phaseShift),y+1.8],
      [x-1+n+.41*Math.sin(phaseShift+.79),y+3.4],'rgba(166,188,177,.37)',.47);
  }
}

function airframeCloud(ctx,p,env) {
  env.airframeNode.style.setProperty('--episode-airframe-dim',String(1-.27*windowed(p,.04,.95,.23)));
}

function settleCamera(ctx,p,env) {
  const amount=1.15*Math.sin(p*40)*Math.exp(-p*5.6)*phase(p,0,.10);
  env.cameraNode.style.setProperty('--episode-mount-y',amount.toFixed(2)+'px');
}

function birdAvoidance(ctx,p,env) {
  const {x,y}=env.gimbal;
  const travel=phase(p,.06,.9), peel=phase(p,.39,.76);
  const bx=x-74+53*travel-39*peel,by=y-19+11*travel-46*peel;
  bird(ctx,bx,by,.74,.59*Math.sin(p*79),peel>.5?-1:1);
}

function weatherBalloon(ctx,p,env) {
  const t=phase(p,.07,.95),x=219+72*t,y=329-99*t;
  oval(ctx,x,y,3.03+.44*t,3.79+.63*t,'#c3c7b8',.21);
  feather(ctx,x-.91,y-.79,1.55,2.27,'230,224,201',.77);
  const sway=.92*Math.sin(env.time*2.73)+1.5*env.wind;
  curve(ctx,[x,y+3.64+t*.58],[x+sway*.43,y+6.26],[x+sway,y+8.7],'#86958e',.43);
  oval(ctx,x+sway,y+9.08,.68,.55,'#93978a');
}

function facadeGondola(ctx,p,env) {
  const t=.34*phase(p,.09,.38)+.66*phase(p,.53,.97),x=64,y=313+41*t;
  for(const d of [-6.82,6.81])stroke(ctx,[[x+d,303],[x+d,y]],'#80908a9a',.62);
  polygon(ctx,[[x-7,y-2.68],[x+7,y-2.96],[x+6.65,y+.55],[x-6.61,y+.81]],'#90998d');
  stroke(ctx,[[x-7,y-3.4],[x+7.1,y-3.71]],'#a5afa3',.68);
  person(ctx,x-2.1,y-.99,{size:.56,arm:.67+.13*Math.sin(env.time*9),coat:'#a0977e'});
  person(ctx,x+3.95,y-.95,{size:.54,face:-1,arm:.70});
}

function behindBreakwater(ctx,p,env) {
  const x=200+155*p,y=365+4*p, scale=1.74;
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,1536,1024);
  ctx.moveTo(140,349);ctx.lineTo(277,350);ctx.lineTo(284,355);
  ctx.lineTo(286,378);ctx.lineTo(140,378);ctx.closePath();ctx.clip('evenodd');
  wake(ctx,x-15,y,1,.019,37,env.time,.62);
  hull(ctx,x,y,1,scale,'ferry');
  ctx.restore();
}

function approachingLamp(env) {
  for(const car of env.photoElement.querySelectorAll('.patrol-city-car .patrol-quay-vehicle')){
    const at=env.point(car);
    if(at.y>369&&at.y<435&&at.x>24&&at.x<67)return at;
  }
}
function puddleHeadlight(ctx,p,env) {
  const car=approachingLamp(env);
  const x=55,y=404;
  feather(ctx,x,y,7,2.34,'88,125,138',.51);
  if(car) {
    const sweep=x+(car.y-401)*.49;
    for(let i=0;i<7;i++){
      const row=y-.9+i*.21,u=sweep+.66*Math.sin(env.time*3+i);
      if(Math.abs(u-x)>6.0)continue;
      feather(ctx,u,row,2.2-(i%3)*.37,.46,'234,205,147',.54);
    }
  }
}

const scene=(id,duration,draw,extra={})=>({id,duration,draw,...extra});
export const observationEpisodes = [
  scene('first-drops',11,firstDrops,{condition:'rain'}),
  scene('clear-coast',11,clearCoast,{condition:'afterRain'}),
  scene('window-sun',11,windowSun),scene('reef-refraction',12,reefRefraction),
  scene('moon-path',13,moonPath,{condition:'dusk'}),
  scene('leaf-puddle',11,leafInPuddle,{condition:'afterRain'}),
  scene('dolphins',14,dolphins),scene('running-takeoff',11,runningTakeoff),
  scene('gull-steps',10,gullSteps),scene('eave-swallows',12,eaveSwallows),
  scene('hull-shadow',11,hullShadow),
  scene('focus-ring',7,focusRing),scene('prop-tip-glint',8,propTipGlint),
  scene('tangled-flag',12,tangledFlag),scene('rolling-pail',10,rollingPail),
  scene('dock-wave',12,dockWave),scene('cabin-blind',10,cabinBlind),
  scene('from-pier-shade',13,fromPierShade),scene('signal-mirror',10,signalMirror),scene('fold-workbench',10,foldWorkbench),
  scene('calm-boundary',14,calmBoundary),scene('standing-wave',14,standingWave),
  scene('fence-shadows',14,fenceShadows),scene('roof-mirage',12,roofMirage),
  scene('railing-drip',11,railingDrip,{condition:'afterRain'}),
  scene('wire-perch',11,wirePerch),scene('heron-step',12,heronStep),
  scene('migrating-formation',14,migratingFormation),scene('crabs',11,crabs),scene('jellyfish',13,jellyfish),
  scene('airframe-cloud',11,airframeCloud,{exit:env=>env.airframeNode.style.removeProperty('--episode-airframe-dim')}),
  scene('camera-settle',3.1,settleCamera,{trigger:'arrival',delay:2.77,exit:env=>env.cameraNode.style.removeProperty('--episode-mount-y')}),
  scene('bird-avoidance',11,birdAvoidance),scene('weather-balloon',15,weatherBalloon),
  scene('facade-gondola',14,facadeGondola),scene('behind-breakwater',13,behindBreakwater),
  scene('puddle-headlight',9,puddleHeadlight,{condition:'dusk',ready:env=>Boolean(approachingLamp(env))}),
];
