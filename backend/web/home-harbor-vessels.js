import { ground, mix, oval, person, phase, polygon, skiff, stroke } from './home-harbor-yard-art.js';
import { bird, clamp, curve, feather, heading, hull, ripple, wake, windowed } from './home-harbor-scene-art.js';

const seaward = (env, inset=0) => Math.min(790-inset,(env.visibleRight??815)-inset);
const bounce = (p, hit, speed=32) => {
  const t = Math.max(0,p-hit);
  return Math.sin(t*speed)*Math.exp(-t*13);
};

function wakeRide(ctx,p,env) {
  const x=mix(376,seaward(env,80),p),y=568+9*p;
  const crest=phase(p,.15,.78);
  ctx.save();
  ctx.translate(mix(423,600,crest),557+crest*28);
  ctx.rotate(-.17);
  for(let i=0;i<13;i++) {
    const t=i/12, alpha=Math.sin(t*Math.PI)*(.34+.27*Math.sin(i*4.3+env.time)**2);
    curve(ctx,[-72+t*122,1.2*Math.sin(t*12)],[ -68+t*122,1.6*Math.sin(t*12)],[-63+t*122,.9*Math.sin(t*12)],
      `rgba(192,219,212,${alpha})`,.59);
  }
  ctx.restore();
  const height=5.7*bounce(p,.44,38)+2.2*bounce(p,.60,34);
  hull(ctx,x,y-height,1,1.61,'work',(-.19*bounce(p,.39,27)+.13*bounce(p,.49,31)));
  wake(ctx,x-16,y,1,.06,38,env.time,.50);
}

function catamaran(ctx,p,env) {
  const x=mix(456,seaward(env,26),p),y=430+21*p;
  ctx.save();ctx.translate(x,y);ctx.scale(1.85,1.85);
  for(const lane of [-1,1]) {
    const side=lane*2.55;
    polygon(ctx,[[-12,side-1.1],[6.9,side-1.25],[12.4,side+.05],[8.2,side+1.35],[-10.1,side+1.18]],
      lane===1?'#a9b2a9':'#c3c8ba');
    stroke(ctx,[[-11,side+1],[7.1,side+1.2],[10.2,side+.75]],'#677e80',.66);
  }
  polygon(ctx,[[-8,-2.9],[6.1,-3.0],[8.9,1.65],[5.4,3.26],[-8.6,2.48]],'#c2c4b3');
  polygon(ctx,[[-4,1.5],[-4,-5.8],[1.7,-7.05],[5.1,-4.85],[5.7,.1]],'#d0cdb9');
  polygon(ctx,[[-3.3,-3.98],[3.96,-4.29],[4.73,-3.11],[4.85,-2.47],[-3.34,-2.26]],'#687b7d');
  stroke(ctx,[[.6,-7],[.7,-10.5],[1.63,-10.38]],'#a9b5aa',.42);
  ctx.restore();
  for(const side of [-1,1])wake(ctx,x-20,y+4.4*side,1,.07,47,env.time,.58);
  for(let i=0;i<10;i++){
    const t=(env.time*.35+i*.106)%1,d=11+t*42;
    feather(ctx,x-14-d,y+Math.sin(i*2.5)*(.7+1.7*t),1.5+2.2*i/10,.55,'200,218,210',.34*(1-t));
  }
}

function yachtBalance(ctx,p,env) {
  const x=mix(411,seaward(env,60),p),y=637-22*p;
  const gust=windowed(p,.19,.86,.23), crew=phase(p,.34,.59)-phase(p,.73,.93);
  ctx.save();ctx.translate(x,y);ctx.rotate(.19*gust-.09*crew);
  hull(ctx,0,0,1,1.48,'sail');
  polygon(ctx,[[1.5,-27],[.6,-4.8],[-18.1+3.8*gust,-4.3],[-13.9,-9.2],[-6.3,-18.45]],'#cbcbb5');
  stroke(ctx,[[1.5,-26.7],[-6,-18.6],[-17.9,-4.45]],'#a6b0a3',.64);
  person(ctx,-3+6.8*crew,-1.45,{size:.64,face:1,arm:.4,walk:Math.sin(p*44)*gust});
  ctx.restore();
  wake(ctx,x-11,y,1,-.07,43,env.time,.48);
}

function raiseAnchor(ctx,p) {
  const x=315,y=516;
  const lift=phase(p,.10,.81), u=22-31*lift;
  hull(ctx,x,y,1,2.1,'work');
  curve(ctx,[x+16,y-5],[x+22,y+u*.46],[x+21,y+u],'#a29d82',.91);
  for(let i=1;i<9;i++){
    const f=(i/9+lift*2.6)%1;
    oval(ctx,x+16+5*f,y-5+(u+5)*f,.65,.94,'#999b88',.18);
  }
  if(lift>.59) {
    stroke(ctx,[[x+21,y+u-1.9],[x+21,y+u+3.4],[x+18.5,y+u+1.73]],'#787f75',1.12);
    curve(ctx,[x+18.5,y+u+1.5],[x+21,y+u+4.9],[x+23.4,y+u+1.3],'#a4ab98',.78);
    const drip=(p*6.8)%1;
    if(lift<.95)oval(ctx,x+21.3,y+u+4+7*drip,.62,.83,'rgba(193,213,207,.51)');
  }
  ripple(ctx,x+22,y+4,(p-.58)*3.2,11,.59);
}

function retrieveBucket(ctx,p,env) {
  const x=234,y=631, move=phase(p,.08,.37), up=phase(p,.42,.82);
  hull(ctx,x-2,y,1,1.68,'work');
  const end=[x+11+9*move-5*up,y+5+1.4*move-13*up];
  person(ctx,x+5,y-3.1,{size:.78,face:1,arm:.58+.3*up});
  stroke(ctx,[[x+7,y-6],end],'#aa9e7f',.83);
  ctx.beginPath();ctx.ellipse(end[0],end[1],3.2,1.72,-.25,0,Math.PI*2);
  ctx.strokeStyle='#a8b4a5';ctx.lineWidth=.61;ctx.stroke();
  curve(ctx,[end[0]-2.3,end[1]],[end[0],end[1]+4],[end[0]+2.8,end[1]-.5],'#8f9e8e99',.65);
  const grabbed=phase(p,.35,.48);
  oval(ctx,mix(x+21.2,end[0],grabbed),mix(y+5,end[1]+.57,grabbed),1.75,1.23,'#8fa5a1');
  ripple(ctx,x+20,y+6,(p-.41)*3,12,.56);
  if(up>0&&up<1)feather(ctx,end[0],end[1]+(env.time*11)%6,1.1,1.0,'170,198,195',.52);
}

function moveFender(ctx,p) {
  const t=phase(p,.12,.72), x=155+10*t, y=661-2*t;
  const lift=2.4*windowed(p,.12,.65);
  const settle=bounce(p,.71,47);
  curve(ctx,[x-1,y-7],[x+2,y-2-lift],[x+2.5+2*settle,y+.75-lift],'#b3ad94',.72);
  oval(ctx,x+2.5+2*settle,y+1.4-lift,1.66,2.88,'#414c4c',.12+settle);
  stroke(ctx,[[x+1.7,y-.22-lift],[x+1.4,y+2.65-lift]],'#6d7774',.76);
  person(ctx,x-2.75,y-3.8,{size:.73,arm:.68,face:1,walk:Math.sin(t*17)});
}

function ferryPassengers(ctx,p,env) {
  const x=mix(479,seaward(env,29),p),y=343+7*p;
  hull(ctx,x,y,1,2.35,'ferry');
  for(let i=0;i<2;i++){
    const walk=phase(p,.13+i*.18,.60+i*.18);
    if(walk>=1)continue;
    ctx.save();ctx.globalAlpha*=1-phase(walk,.83,1);
    person(ctx,x-21+18*walk,y-7-12*walk,{size:.59,arm:.3,coat:i?'#8f9384':'#9b8b74',
      walk:Math.sin(env.time*9+i*1.4)});
    ctx.restore();
  }
  stroke(ctx,[[x-23,y-6],[x-5,y-17]],'#b1bbbb',.68);
  wake(ctx,x-23,y,1,.07,54,env.time,.54);
}

function listBarge(ctx,p,env) {
  const x=350,y=464, down=phase(p,.16,.62), angle=.12*down+.07*bounce(p,.58,45);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.translate(-x,-y);
  polygon(ctx,[[x-26,y-3],[x+25,y-4],[x+26,y+2],[x+19,y+5],[x-22,y+4]],'#657775');
  polygon(ctx,[[x-25,y-3],[x+25,y-4],[x+20,y-8],[x-26,y-6]],'#a29c86');
  const pr=ground(x+12,y-4-12*(1-down),.11);
  polygon(ctx,[pr(-7,-3,2),pr(6,-3,2),pr(6,3,5),pr(-6,3,5)],'#aa8b6e');
  stroke(ctx,[[x+11,y-13-12*(1-down)],[x+11,y-7-12*(1-down)]],'#bbb8a1',.76);
  ctx.restore();
  ripple(ctx,x+23,y+3,(p-.58)*2.4,13,.55);
  wake(ctx,x-14,y-1,1,0,20,env.time,.12);
}

function foldAntenna(ctx,p) {
  const x=160.2,y=634.5, fold=phase(p,.14,.82);
  const angle=fold*1.53-.04;
  stroke(ctx,[[x,y],[x+Math.sin(angle)*10,y-Math.cos(angle)*10]],'#c0c4b1',.8);
  oval(ctx,x,y,.84,.71,'#8c9790');
  person(ctx,x-3.8,y+4.65,{size:.71,arm:.94* Math.sin(fold*Math.PI*.75),face:1});
}

function sideHatch(ctx,p) {
  const x=179,y=511, open=phase(p,.11,.66), lift=5.2*open;
  const shade=ctx.createLinearGradient(x,y,x,y+6.3);
  shade.addColorStop(0,'#3d5761');shade.addColorStop(1,'#243e4b');
  polygon(ctx,[[x-4,y-.1],[x+6,y-.28],[x+6,y+5.6],[x-4,y+5.95]],shade);
  polygon(ctx,[[x-4,y-lift],[x+6,y-.28-lift],[x+6,y+5.7-lift],[x-4,y+5.9-lift]],'#68838c');
  stroke(ctx,[[x-4,y+5.88-lift],[x+6,y+5.7-lift]],'#91a19b',.72);
  stroke(ctx,[[x-4,y-.1],[x-4,y+5.9],[x+6,y+5.6]],'#738c94',.45);
  if(open>.7)feather(ctx,x+1,y+5.45,4.1,1.2,'197,175,128',.48);
}

function crossCurrent(ctx,p,env) {
  const x=mix(413,seaward(env,24),p), y=485+p*37;
  const slide=windowed(p,.10,.91,.20);
  wake(ctx,x-13,y-4,1,.12,55,env.time,.57);
  hull(ctx,x+4*slide,y,1,1.59,'work',-.13*slide);
  for(let i=0;i<7;i++)ripple(ctx,x-8-i*3,y+3+(i%3), (p*1.8+i*.11)%1,9,.27*slide);
}

function circleWake(ctx,p,env) {
  const center=seaward(env,117), centerY=663, rX=58,rY=22;
  const turn=phase(p,.09,.86), angle=-.68+turn*Math.PI*2.11;
  const x=center+rX*Math.cos(angle),y=centerY+rY*Math.sin(angle);
  const direction=Math.sin(angle)>0?-1:1;
  for(let i=2;i<39;i++){
    const old=i/39;
    if(old>=turn)continue;
    const a=-.68+old*Math.PI*2.11, age=turn-old;
    feather(ctx,center+(rX+age*4)*Math.cos(a),centerY+(rY+age*2)*Math.sin(a),
      2.35+age,1.2,'190,219,214',.51*(1-age)*(.43+.54*Math.sin(env.time+i*1.38)**2));
  }
  const tilt=-.11*Math.cos(angle)*direction+.16*bounce(p,.78,53);
  hull(ctx,x,y-2*bounce(p,.78,47),direction,1.62,'fast',tilt);
  wake(ctx,x-direction*10,y,direction,Math.cos(angle)*.42,25,env.time,.48);
}

function spudBarge(ctx,p,env) {
  const first=phase(p,.13,.47),second=phase(p,.34,.70);
  const x=414+19*phase(p,.02,.7),y=556+2.3*second;
  polygon(ctx,[[x-26,y-2],[x+25,y-3],[x+24,y+4],[x-25,y+4]],'#637776');
  polygon(ctx,[[x-26,y-2],[x+25,y-3],[x+19,y-8],[x-23,y-7]],'#ad9e83');
  for(const [dx,t] of [[-16,first],[19,second]]){
    stroke(ctx,[[x+dx,y-22+10*t],[x+dx,y-9+14*t]],'#7d8880',2.4);
    stroke(ctx,[[x+dx-.55,y-22+10*t],[x+dx-.55,y-9+14*t]],'#a4a78f',.68);
    if(t>.64)ripple(ctx,x+dx,y+3,(t-.64)*2.6,8,.42);
  }
  wake(ctx,x-26,y,1,0,30,env.time,.28*(1-second));
}

function inflateDinghy(ctx,p,env) {
  const x=147.1,y=658.7, air=phase(p,.08,.87);
  person(ctx,x-5.1,y+2,{size:.65,arm:.42*Math.sin(env.time*9),face:1});
  curve(ctx,[x-3,y+1],[x-1.5,y+3],[x+2,y],'#6f7771',.57);
  oval(ctx,x+3,y,4.8+.68*air,.55+2.08*air,'#948476',-.19);
  oval(ctx,x+3.1,y-.37,4.25,.25+1.69*air,'#b8a08a',-.20);
  if(air>.40)oval(ctx,x+3.1,y-.30,3.25,1.02*air,'#817e73',-.16);
  stroke(ctx,[[x+1.1,y-.22],[x+4.9,y-.56]],'#c2b299',.42);
}

function unfurlJib(ctx,p,env) {
  const open=phase(p,.11,.75), x=mix(436,seaward(env,60),.3*p+.7*p*p),y=586-6*p;
  hull(ctx,x,y,1,1.76,'sail');
  polygon(ctx,[[x+1.3,y-31],[x+1,y-5],[x-17,y-4.4]],'#bdbfae');
  curve(ctx,[x+1.9,y-27.8],[x+6,y-12],[x+19,y-3.1],'#b8c0b2',.58);
  polygon(ctx,[[x+2,y-27.7],[x+6.2+7.1*open,y-7.1-1.55*Math.sin(env.time*2)*open],
    [x+17.7,y-3.1],[x+12-6*open,y-5.6]],'#d7d4bd');
  wake(ctx,x-13,y,1,-.1,14+29*open,env.time,.66*open);
}

function greenWater(ctx,p,env) {
  const x=381+104*p,y=640-24*p;
  hull(ctx,x,y,1,1.98,'work',-.09*bounce(p,.33,29));
  const hit=windowed(p,.28,.74,.18);
  for(let i=0;i<15;i++) {
    const t=(p-.25-i*.013)*2.5;
    if(t<0||t>=1)continue;
    const u=x+17-t*20+i*.31,v=y-5.2+Math.sin(i)*1.6;
    feather(ctx,u,v,2.1,1.1,'197,217,206',.58*Math.sin(t*Math.PI));
  }
  for(const side of [-1,1])curve(ctx,[x+12,y-5], [x+6,y-5+side*3.4],[x+4,y-4+side*3.9],
    `rgba(199,216,207,${hit*.58})`,.58+1.1*hit);
  wake(ctx,x-19,y,1,-.29,34,env.time,.69);
}

function fishHold(ctx,p) {
  const x=135,y=637.3, span=phase(p,.06,.75);
  polygon(ctx,[[x-6,y-.5],[x+3.2,y-1.6],[x+4.7,y+2],[x-4.7,y+3]],'#445756');
  const shift=7.4*span;
  polygon(ctx,[[x-6-shift,y-.5],[x+3.2-shift,y-1.6],[x+4.7-shift,y+2],[x-4.7-shift,y+3]],'#929282');
  stroke(ctx,[[x-4.7-shift,y+3],[x+4.7-shift,y+2]],'#b6b5a1',.57);
  person(ctx,x-2-shift,y+4,{size:.64,arm:.62,face:1});
}

function standOnBoard(ctx,p,env) {
  const rise=phase(p,.18,.53),x=271+113*p,y=741+11*p, wobble=.19*bounce(p,.27,36)+.14*bounce(p,.39,42);
  ctx.save();ctx.translate(x,y);ctx.rotate(wobble);
  oval(ctx,0,0,11.8,2.1,'#cbc4aa',-.07);
  oval(ctx,-1.4,.03,8.6,.98,'#889996',-.07);
  person(ctx,-1.5,-.37,{size:.66+.49*rise,hat:'#a1987f',coat:'#95917c',face:1,arm:.5});
  const paddle=[4.8,2+1.8*Math.sin(p*32)*rise];
  stroke(ctx,[[1.8,-6.9*rise-2.7],paddle],'#a69374',.73);
  oval(ctx,...paddle,1.05,.49,'#aca180',.59);ctx.restore();
  ripple(ctx,x+4,y+.87,(env.time*1.19)%1,9,.58*rise);
  wake(ctx,x-11,y,1,.08,20,env.time,.31);
}

function unfoldMarker(ctx,p,env) {
  const x=539,y=734+.5*Math.sin(env.time*3.1),open=phase(p,.16,.80);
  oval(ctx,x,y+1.4,6.9,1.66,'#5d7c83');
  oval(ctx,x,y,5.4,1.42,'#a79666');
  const tipY=y-.73-9.7*open,tipX=x-3.6*(1-open);
  stroke(ctx,[[x,y],[tipX,tipY]],'#b5b7a4',.94);
  const angle=(1-open)*1.31;
  ctx.save();ctx.translate(tipX,tipY);ctx.rotate(angle);
  polygon(ctx,[[-2,-1.42],[2.55,-1.34],[2.65,1.41],[-2.08,1.37]],'#bfad75');
  stroke(ctx,[[-1.4,-.75],[2.16,-.65]],'#d7c694',.55);ctx.restore();
  ripple(ctx,x,y,(env.time*.55)%1,9,.51);
}

function tiltMotor(ctx,p,env) {
  const x=277,y=676,up=phase(p,.11,.76);
  skiff(ctx,x+9,y,.20,2.05);
  const shaft=[x-6*up,y+3-8.5*up];
  stroke(ctx,[[x,y-5],shaft],'#929d93',1.65);
  polygon(ctx,[[x-1.9,y-4],[x-1.6,y-7.2],[x+.8,y-7.5],[x+2.1,y-5.7],[x+1.2,y-4.3]],'#859591');
  stroke(ctx,[[shaft[0]-1.3,shaft[1]-.6],[shaft[0]+1.4,shaft[1]+.3]],'#bdc4b3',.68);
  for(let i=0;i<3;i++){
    const q=(p*4.3+i*.21)%1;
    feather(ctx,shaft[0]+i*.43,shaft[1]+2+q*7.0,1.18,.62,'182,205,199',.51*up*(1-q));
  }
  ripple(ctx,shaft[0],y+.5,(env.time*.65)%1,6,.37*up);
}

const scene=(id,duration,draw,extra={})=>({id,duration,draw,...extra});
export const vesselEpisodes = [
  scene('wake-ride',13,wakeRide),scene('catamaran',14,catamaran),
  scene('yacht-balance',13,yachtBalance),scene('raise-anchor',11,raiseAnchor),
  scene('retrieve-bucket',11,retrieveBucket),scene('move-fender',10,moveFender),
  scene('ferry-passengers',15,ferryPassengers),scene('list-barge',13,listBarge),
  scene('fold-antenna',9,foldAntenna),scene('side-hatch',9,sideHatch),
  scene('cross-current',13,crossCurrent),scene('circle-wake',15,circleWake),
  scene('spud-barge',12,spudBarge),scene('inflate-dinghy',12,inflateDinghy),
  scene('unfurl-jib',13,unfurlJib),scene('green-water',12,greenWater),
  scene('fish-hold',10,fishHold),scene('stand-on-board',13,standOnBoard),
  scene('unfold-marker',10,unfoldMarker),scene('tilt-motor',10,tiltMotor),
];
