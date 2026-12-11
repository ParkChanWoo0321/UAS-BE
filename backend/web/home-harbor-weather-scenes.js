import { mix, oval, person, phase, polygon, stroke } from './home-harbor-yard-art.js';
import { clamp, curve, feather, gait, rampFabric, ripple, windowed } from './home-harbor-scene-art.js';

function tideSteps(ctx,p,env) {
  const level = .16 + .69*(phase(p,.07,.65)-.76*phase(p,.65,.99))+.11*Math.sin(p*Math.PI*8);
  const limits=[[138,749],[136.8,753.6],[135.9,758.7],[134.5,763.2],[133.3,768.5]];
  for(let i=0;i<4;i++) {
    const [x,y]=limits[i], [nextX,nextY]=limits[i+1];
    const covered = phase(level,i*.22+.13,i*.22+.43);
    ctx.save();
    ctx.globalAlpha *= 1-.89*covered;
    const wetness = mix(149,93,covered);
    polygon(ctx,[[x-4.2,y],[x+4.35,y+1.1],[nextX+4.1,nextY],[nextX-3.9,nextY-.8]],
      `rgba(${wetness},${wetness+5},${wetness-1},.85)`);
    stroke(ctx,[[nextX-3.8,nextY-.8],[nextX+4.1,nextY]],'#697477',.73);
    ctx.restore();
    if(covered>.01) ripple(ctx,x+3,y+1,(env.time*.61+i*.19)%1,5.3,.20+.33*covered);
  }
}

function roofLouvers(ctx,p,env) {
  const close=phase(p,.03,.34), reopen=phase(p,.62,.94)*(1-phase(env.rain,.06,.21));
  const open=1-close+reopen;
  const x=39,y=655;
  polygon(ctx,[[x-5,y],[x+14,y-2.15],[x+14.6,y+.6],[x-4.4,y+2.68]],'#767f7c');
  for(let i=0;i<4;i++) {
    const a=x-5+i*4.9,b=y-i*.57, gap=.88+2.4*open;
    polygon(ctx,[[a-.44,b+1],[a+4.49,b+.75],[a+4.55,b+1.3+open*1.3],[a-.39,b+2+open*.75]],'#56686a73');
    polygon(ctx,[[a,b],[a+4.85,b-.49],[a+4.61,b-gap],[a-.2,b-gap+.44]],'#a3a69a');
    stroke(ctx,[[a,b],[a+4.86,b-.46]],'#c1bfb0',.49);
  }
}

function rainbow(ctx,p,env) {
  const strength=Math.sin(p*Math.PI)**2 * (1-env.rain*.62);
  const x=672+18*p,y=337-3*p;
  ctx.save();
  ctx.globalAlpha*=strength;
  ctx.beginPath();ctx.rect(489,184,326,170);ctx.clip();
  const colors=['181,125,120','184,152,114','186,175,126','147,170,140','133,157,167','141,151,173'];
  for(let i=0;i<colors.length;i++) {
    const r=109+i*1.82;
    ctx.beginPath();ctx.ellipse(x,y,r,r*.82,0,-Math.PI*.92,-Math.PI*.11);
    ctx.strokeStyle=`rgba(${colors[i]},.20)`;ctx.lineWidth=2.6;
    ctx.stroke();
  }
  feather(ctx,x+97,y-43,13,22,'170,179,178',.22);
  ctx.restore();
}

const crowns = [
  [39,338,5.9,8.5], [54,363,5.7,8], [78,368,6.1,8.3],
  [31,561,13.8,15], [50,550,12.1,13.5], [80,566,10.6,13.0],
];
function windTrees(ctx,p,env) {
  for(let i=0;i<crowns.length;i++) {
    const [x,y,rx,ry]=crowns[i];
    const gust=windowed(p,.11+i*.037,.82+i*.02,.22)*(.55+.45*env.wind);
    ctx.save();ctx.translate(x,y);
    feather(ctx,0,0,rx,ry,'169,176,128',.11*gust);
    for(let j=0;j<17;j++) {
      const u=(j*57%19)/19, v=(j*13%23)/23;
      const t=env.time*2.1+j*.8;
      const dx=(u-.5)*rx*1.78, dy=(v-.5)*ry*1.44;
      if(Math.hypot(dx/rx,dy/ry)>.96) continue;
      oval(ctx,dx+.59*gust*Math.sin(t),dy,1.35+.62*gust,.52,
        `rgba(163,169,118,${gust*(.30+.27*Math.sin(t)**2)})`,-.4+.58*Math.sin(t)*gust);
    }
    ctx.restore();
  }
}

function reeferVapor(ctx,p,env) {
  const x=102.8,y=808.6, open=phase(p,.03,.31)-phase(p,.77,.96);
  polygon(ctx,[[x-3.2,y-.2],[x+3.4,y-.9],[x+3.3,y-7.2],[x-3.1,y-6.43]],'#606c65');
  polygon(ctx,[[x-3.2,y-.2],[x-3.1,y-6.43],[x+3.4-15.6*open,y-7.2+2.2*open],
    [x+3.3-15.4*open,y-.9+2.0*open]],'#a29d87');
  stroke(ctx,[[x-3.1,y-6.43],[x-3.2,y-.2]],'#b0aa93',.70);
  for(let i=0;i<10;i++) {
    const travel=(env.time*.27+i*.181)%1, drift=travel*(2.8+10.1*env.wind);
    const strength=open*(1-travel)*Math.sin(Math.PI*travel);
    feather(ctx,x+1.3+drift,y+2.1+.93*Math.sin(i*8+travel*4)+travel*2.1,
      1.55+8*travel,1.36+1.35*travel,'208,221,211',.61*strength);
  }
}

function workersUmbrellas(ctx,p,env) {
  for(let i=0;i<2;i++) {
    const t=clamp((p-i*.16)/.82), go=phase(t,.025,.98);
    const open=phase(t,.24,.42), x=82+12.5*go+i*1.2,y=752-27.5*go-i*1.85;
    const step=gait(env.time+i*.63,t>.045&&t<.98);
    person(ctx,x,y,{size:.93,arm:.63,face:1,walk:step,coat:i?'#909283':'#928171'});
    const tip=[x+1.0,y-6.2-2*open], reach=.45+3.8*open;
    stroke(ctx,[[x+1.4,y-3.8],tip],'#7c867c',.55);
    polygon(ctx,[[tip[0]-reach,tip[1]+1.46],[tip[0]-reach*.62,tip[1]+.2],[tip[0]-.4,tip[1]-.75],
      [tip[0]+reach*.62,tip[1]+.05],[tip[0]+reach,tip[1]+1.04],[tip[0]+.31,tip[1]+.78]],
      i?'#7b898b':'#85856d');
    const beads=env.rain*open;
    feather(ctx,tip[0]+reach*.65,tip[1]+1.9,.75,.9,'187,202,192',.40*beads);
  }
}

const street = [[26,405],[36,382],[57,358],[77,333],[92,313],[101,289]];
function streetLights(ctx,p,env) {
  const order=[.18,.39,.29,.68,.55,.73];
  for(let i=0;i<street.length;i++) {
    const [x,y]=street[i],pole=8.1-i*.45;
    const on=phase(p,order[i],order[i]+.105);
    stroke(ctx,[[x,y],[x,y-pole],[x+2,y-pole-.4]],'#8e9485',.57);
    feather(ctx,x+2,y-pole+.1,3.2,2.2,'233,207,150',.66*on);
    feather(ctx,x+3,y+.53,4.9,2.22,'222,195,133',.38*on*(.5+.5*env.dusk));
    oval(ctx,x+2,y-pole+.1,.72,.40,on>.52?'#e4cc9b':'#a4a196');
  }
}

function distantLightning(ctx,p,env) {
  // A single diffused illumination lower than the page header. No bright strobe.
  const flash=windowed(p,.27,.72,.19)*(.65+.35*env.rain);
  const x=Math.min(730,(env.visibleRight??710)-97);
  feather(ctx,x,245,79,20,'171,194,208',.34*flash);
  feather(ctx,x+29,257,63,19,'169,190,207',.18*flash);
  feather(ctx,x-4,278,42,5.7,'157,179,195',.11*flash);
}

function rainCanopy(ctx,p,env) {
  const x=53,y=730;
  const gather=phase(p,.04,.57), drain=phase(p,.57,.88), pressure=gather*(1-drain);
  stroke(ctx,[[x-3,y+3],[x-3,y-8.55],[x+15.5,y-9.35],[x+15.5,y+2]],'#737f76',.76);
  polygon(ctx,[[x-3,y-8.55],[x+15.5,y-9.35],[x+20,y-6.5+pressure*2],[x+1,y-6.08]],'#8f9889');
  rampFabric(ctx,[x+1,y-6.08],[x+20,y-6.5+2.1*pressure],1.55*pressure,'#8b9386',env.time*1.21);
  feather(ctx,x+15.1,y-7.02+pressure,3.7,1.21,'149,168,155',pressure*.66);
  const sheet=windowed(p,.53,.94,.14);
  curve(ctx,[x+20,y-6.6+2.1*pressure],[x+21.2,y-2.6],[x+21.9,y+2.95],
    `rgba(188,210,199,${.63*sheet})`,.55+1.9*sheet);
  for(let i=0;i<5;i++) {
    const t=(p-.58-i*.033)*3.1;
    ripple(ctx,x+21.7+i*.32,y+3.0,t,4.5,.49);
  }
}

const scene = (id,duration,draw,options={}) => ({id,duration,draw,...options});
export const weatherScenes = [
  scene('tide-steps',21,tideSteps),
  scene('roof-louvers',13,roofLouvers,{condition:'rain',holdAt:.49,hold:env=>env.rain>.16}),
  scene('rainbow',14,rainbow,{condition:'afterRain'}),
  scene('wind-trees',15,windTrees),
  scene('reefer-vapor',12,reeferVapor),
  scene('workers-umbrellas',12,workersUmbrellas,{condition:'rain'}),
  scene('street-lights',12,streetLights,{condition:'dusk'}),
  scene('distant-lightning',10,distantLightning,{condition:'rain'}),
  scene('rain-canopy',13,rainCanopy,{condition:'rain'}),
];
