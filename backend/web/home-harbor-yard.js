import { mix, phase, stroke, polygon, oval, ground, box, contact, pallet, vehicle, person, trailer, skiff } from './home-harbor-yard-art.js';

const heading = (dx,dy) => Math.atan2(dy / .64, dx);
const stride = (t, walking) => walking ? Math.sin(t * 8) : 0;
const slate = ['#616c6b','#495451','#878e84'];
const wood = ['#987c5c','#735f4e','#baa081'];
const rust = ['#916751','#705348','#a98265'];
const silver = ['#acaba0','#818780','#c8c7b4'];

function forklift(ctx,p) {
  const forward = phase(p,.035,.43), back = phase(p,.59,.98);
  const f=forward-back, yaw=heading(28,-32), x=56+28*f, y=851-32*f;
  const lift=phase(p,.44,.57)*1.1, picked=p>=.44;
  if(!picked) pallet(ctx,ground(84,819,yaw,1.13),6.1,.75);
  vehicle(ctx,x,y,yaw,'forklift',{scale:1.13,lift,cargo:picked});
}

function gate(ctx,p) {
  // The gate crosses the service lane; the roadside cabinet stays on the concrete shoulder.
  const yaw=heading(13,-44), open=phase(p,.23,.38)-phase(p,.79,.95);
  const x=67+7*phase(p,.02,.21)+12*phase(p,.4,.97);
  const y=851-18*phase(p,.02,.21)-30*phase(p,.4,.97);
  const pr=ground(68,831,yaw);
  box(ctx,pr,-1.4,1.4,2.5,0,4.7,slate);
  const angle=open*1.41;
  const end=d=>pr(0,d*Math.cos(angle),3.8+d*Math.sin(angle));
  vehicle(ctx,x,y,yaw,'van');
  stroke(ctx,[end(0),end(13.5)],'#d1c5ac',1.05);
  for(let d=2;d<13;d+=3.8) stroke(ctx,[end(d),end(d+1.4)],'#a05c4d',1.12);
}

function guide(ctx,p,env) {
  const travel=phase(p,.08,.72), stop=phase(p,.69,.77);
  const x=84+9*travel, y=753-26*travel, yaw=heading(-9,26);
  vehicle(ctx,x,y,yaw,'truck',{scale:1.15});
  person(ctx,100,723,{size:1.18,face:-1,arm:stop+.60*(1-stop)*(.5+.5*Math.sin(env.time*4.1))});
}

function hitch(ctx,p) {
  const yaw=heading(-12,27), pr=ground(60,859,yaw,1.1);
  const connect=phase(p,.02,.37), leave=phase(p,.53,.99);
  const leading=24-16*connect+26*leave;
  const cab=pr(leading,0), bed=pr(-5+26*leave,0);
  const deck=trailer(ctx,...bed,yaw,1.1);
  for(const side of [-1,1]) {
    const foot=phase(p,.39,.50)*1.5;
    stroke(ctx,[deck(4.6,side*2.2,2),deck(4.6,side*2.2,foot)],'#626760',.75);
  }
  vehicle(ctx,...cab,yaw,'tractor',{scale:1.12});
}

function sweeper(ctx,p,env) {
  const sweep=phase(p,.14,.88), raised=1-phase(p,.06,.14)+phase(p,.89,.97);
  const x=65-31*sweep,y=831+76*sweep, yaw=heading(-31,76);
  // Sunlit concrete shows through the dust behind the pair of rotary brushes.
  if(sweep>0) {
    polygon(ctx,[[62,831],[69,832],[x+3.8,y+.8],[x-2.8,y-.5]],'rgba(169,146,116,.17)');
    stroke(ctx,[[65,831],[x,y]],'rgba(145,130,111,.24)',.7);
  }
  vehicle(ctx,x,y,yaw,'sweeper',{scale:1.12,brush:raised,spin:env.time*6});
}

function containerDoors(ctx,p,env) {
  // A small freight box in the loading pocket, with hinges projecting in the same ground plane as the truck beds.
  const pr=ground(72,816,1.04,1.04), doorA=phase(p,.23,.43), doorB=phase(p,.53,.82);
  contact(ctx,pr,-6,6,2.5);
  box(ctx,pr,-5.8,5.8,5.2,0,5.1,rust);
  for(let a=-5;a<5.2;a+=1.15) stroke(ctx,[pr(a,2.61,.2),pr(a,2.61,4.95)],'#705c4e',.35);
  const front=5.85;
  polygon(ctx,[pr(front,-2.56,.12),pr(front,2.56,.12),pr(front,2.56,5),pr(front,-2.56,5)],'#3c403a');
  for(const [sign,amount] of [[-1,doorA],[1,doorB]]) {
    const angle=amount*1.56, hinge=sign*2.6;
    const edge=(s,h)=>pr(front+2.6*s*Math.sin(angle),hinge-sign*2.6*s*Math.cos(angle),h);
    polygon(ctx,[edge(0,.1),edge(1,.1),edge(1,5),edge(0,5)],sign===1?'#9c7761':'#8b6b55');
    stroke(ctx,[edge(.68,.55),edge(.68,4.6)],'#b09d84',.46);
  }
  const walk=phase(p,.02,.20), reach=phase(p,.23,.32)-phase(p,.74,.88);
  person(ctx,85-9*walk,829-7*walk,{face:-1,arm:reach,walk:stride(env.time,p>.03&&p<.2),size:.95});
}

function launch(ctx,p,env) {
  // The outer edge of the crane apron ends at x≈283. The submerged end extends beyond it.
  const pr=ground(272,364,.035,.79);
  polygon(ctx,[pr(-6,-4.8),pr(25,-4.8),pr(25,4.8),pr(-6,4.8)],'#76827e');
  polygon(ctx,[pr(14,-4.8),pr(25,-4.8),pr(25,4.8),pr(14,4.8)],'rgba(63,109,123,.63)');
  for(let i=-5;i<25;i+=2.7) stroke(ctx,[pr(i,-4.8),pr(i,4.8)],'rgba(177,167,142,.52)',.42);
  const reverse=phase(p,.02,.46), pullOut=phase(p,.61,.98), dist=-15+29*(reverse-pullOut);
  const car=pr(dist-12,0), bed=pr(dist,0), floating=phase(p,.44,.63);
  trailer(ctx,...bed,Math.PI,.7);
  vehicle(ctx,...car,Math.PI,'tractor',{scale:.75});
  const drift=phase(p,.54,.99), boat=pr(-15+29*reverse+14*drift,.25+1.1*drift);
  skiff(ctx,boat[0],boat[1]-1.25*(1-floating)+Math.sin(env.time*1.4)*.36*floating,.09+drift*.16,.86);
  if(floating>.01) stroke(ctx,[[boat[0]-5.5,boat[1]+.35],[boat[0]-7.1-drift*1.9,boat[1]+1.1]],'rgba(184,194,182,.52)',.42);
}

function truckLoad(ctx,p) {
  const settled=phase(p,.36,.51), letGo=phase(p,.50,.64), departure=phase(p,.72,.99);
  const x=213+22*departure, y=366-2*departure, yaw=heading(20,-2), scale=.89;
  const compressed=.56*settled+.24*Math.sin(phase(p,.45,.60)*Math.PI)*settled;
  const pr=vehicle(ctx,x,y,yaw,'truck',{scale,compression:compressed});
  const lift=11*(1-phase(p,.045,.48));
  pallet(ctx,pr,-2.4,2.57-compressed+lift);
  // The second jib is part of the source photograph. Keep its lifting line on the jib tip as the truck departs.
  const strapBase=ground(213,366,yaw,scale), hook=strapBase(-2.4,0,8.4+lift-1.8*settled+9.5*letGo);
  stroke(ctx,[[210,265],hook],'rgba(62,73,72,.72)',.51);
  for(const side of [-1,1]) {
    const foot=strapBase(-2.4,side*1.8,5.4+lift-compressed+10*letGo);
    stroke(ctx,[hook,foot],'#6b6e61',.4);
  }
}

function stairs(ctx,p,env) {
  // Service stair against the lower storey of the waterfront office, with the near railing drawn over the legs.
  const x=76,y=545,pr=ground(x,y,heading(-12,-7),.92);
  for(let i=0;i<11;i++) box(ctx,pr,i, i+1.05,2.35,0,.46*(i+1),slate);
  stroke(ctx,[pr(0,-1.45,2.9),pr(11,-1.45,8)],'#797d73',.5);
  const climb=phase(p,.12,.77), approach=phase(p,.02,.12), into=phase(p,.79,.95);
  const pos=pr(-4+4*approach+11*climb+2.8*into,0,5.06*climb);
  ctx.save();ctx.globalAlpha*=1-into;
  person(ctx,...pos,{size:.78,face:-1,walk:stride(env.time,true)});ctx.restore();
  for(const a of [.25,5.4,10.7]) stroke(ctx,[pr(a,1.45,.46*a),pr(a,1.45,2.85+.46*a)],'#777c74',.53);
  stroke(ctx,[pr(0,1.45,2.9),pr(11,1.45,8)],'#a2a499',.61);
}

function hose(ctx,p,env) {
  const release=phase(p,.17,.3), rewind=phase(p,.29,.91), remain=1-rewind;
  const ax=129, ay=656, endX=mix(151,ax+2,rewind), endY=mix(648,ay+1,rewind)+release*(1-rewind)*1.5;
  const pts=[];
  for(let i=0;i<=46;i++) {
    const f=i/46, cx=mix(ax,endX,f), cy=mix(ay,endY,f);
    // Extra hose is taken off the pavement first; the loosened coupling comes back last.
    const angle=f*Math.PI*4, bow=Math.sin(f*Math.PI)*remain;
    pts.push([cx+3.2*Math.sin(angle)*bow,cy+3.7*(1-Math.cos(angle))*bow]);
  }
  stroke(ctx,pts,'#494d45',1.12);
  stroke(ctx,pts,'#7c7967',.52);
  oval(ctx,ax,ay-1.8,2.5,2.75,'#686f66');
  stroke(ctx,[[ax-1.8,ay-1.9],[ax+Math.cos(rewind*17)*1.9,ay-1.9+Math.sin(rewind*17)*1.4]],'#a09b87',.54);
  person(ctx,mix(144,131,rewind),mix(651,658,rewind),{size:.91,arm:1-release*.75,walk:stride(env.time,p>.31&&p<.9)});
}

function shiftBus(ctx,p,env) {
  // The seaward lane passes through (23,450), (31,435) and (41.5,420); pull into the paved side bay to board.
  const arrival=phase(p,.015,.32), depart=phase(p,.7,.985);
  const y=480-31*arrival-68*depart;
  const lane=[[480,1.6],[475,5],[450,23],[435,31],[420,41.5],[400,52],[380,67.8]];
  let i=1;
  while (i<lane.length-1 && y<lane[i][0]) i++;
  const [ya,xa]=lane[i-1], [yb,xb]=lane[i];
  const turnout=4*arrival*(1-phase(depart,0,.3));
  const x=mix(xa,xb,(y-ya)/(yb-ya))+turnout, yaw=heading(xb-xa,yb-ya);
  const scale=.76, bus=ground(x,y,yaw,scale), door=bus(4.6,2.8);
  const parked=ground(27.54,449,heading(8,-15),scale), entrance=parked(4.6,2.8);
  for(let i=0;i<3;i++) {
    const f=phase(p,.34+i*.085,.46+i*.085);
    if(f>=1) continue;
    person(ctx,mix(entrance[0]+3+i*1.45,entrance[0],f),mix(entrance[1]+2+i*.8,entrance[1],f),
      {size:.68,coat:i===1?'#727e80':'#a18967',walk:stride(env.time,f>0&&f<1),face:-1});
  }
  vehicle(ctx,x,y,yaw,'bus',{scale});
  const open=phase(p,.30,.36)-phase(p,.61,.69);
  if(open>0) {
    stroke(ctx,[[door[0],door[1]],[door[0],door[1]-2.8*open]],'#484d49',1.05);
  }
}

function bicycle(ctx,p,env) {
  const ride=phase(p,.015,.43), dismount=phase(p,.43,.54), push=phase(p,.55,.83), leave=phase(p,.86,.98);
  const x=90+8*ride+push, y=737-22*ride-6*push;
  const yaw=heading(12,-26)-.65*push, pr=ground(x,y,yaw), wheel=t=>pr(t,0,1.35);
  for(const t of [-2,2]) {
    const [u,v]=wheel(t);
    ctx.beginPath();ctx.ellipse(u,v,.92,1.36,-.3,0,Math.PI*2);ctx.strokeStyle='#646960';ctx.lineWidth=.55;ctx.stroke();
    stroke(ctx,[[u-.4,v-.48],[u+.35,v+.46]],'#a2a498',.32);
  }
  stroke(ctx,[wheel(-2),pr(-.65,0,3.25),wheel(2),pr(.35,0,1.2),wheel(-2)],'#79867b',.58);
  stroke(ctx,[wheel(2),pr(1.5,0,3.6),pr(.9,0,3.7)],'#60685e',.55);
  const walk=stride(env.time,p>.55&&p<.84 || p>.87);
  person(ctx,x+1.75*dismount+4.5*leave,y-1.05+1.65*dismount-3*leave,
    {size:.84,arm:1-.72*leave,face:-1,coat:'#7d8b88',walk:ride<.999?.45*Math.sin(env.time*6):walk});
}

function conveyor(ctx,p,env) {
  const pr=ground(108,582,heading(13,-4),1), run=phase(p,.03,.80);
  for(const x of [-7,7]) for(const side of [-1,1]) stroke(ctx,[pr(x,side*1.3,0),pr(x,side*1.3,2.6)],'#6a716a',.65);
  box(ctx,pr,-8.2,8.2,3,2.25,2.85,slate);
  for(let i=0;i<13;i++) {
    const a=-7.9+((i*1.3+run*19)%16);
    stroke(ctx,[pr(a,-1.35,2.85),pr(a,1.35,2.85)],'#ada99a',.4);
  }
  const cart=ground(121,583,.06,1), take=phase(p,.72,.91);
  box(ctx,cart,-3,3,3.8,1.1,1.5,wood);
  for(const side of [-1,1]) {const [u,v]=cart(1.55,side*1.7,.8);oval(ctx,u,v,.63,.8,'#575f5a');}
  for(let i=0;i<3;i++) {
    const f=phase(p,.025+i*.16,.31+i*.16), lift=phase(p,.31+i*.16,.43+i*.16);
    const on=pr(mix(-7.2,8,f),0,2.9);
    const rest=cart(-1.5+i*1.4,.13,1.5);
    const crate=ground(mix(on[0],rest[0],lift),mix(on[1],rest[1],lift)-Math.sin(lift*Math.PI)*3,.03,.81);
    box(ctx,crate,-1.55,1.55,2.6,0,1.2,i===1?wood:silver);
    stroke(ctx,[crate(-1.1,.95,1.2),crate(1.1,.95,1.2)],'#858c82',.39);
  }
  person(ctx,119,584,{size:.78,face:-1,arm:.25+.64*Math.abs(Math.sin(run*5.8*Math.PI))*(1-take),walk:0});
}

function pipeTeam(ctx,p,env) {
  const walk=phase(p,.015,.98), path=walk*54;
  // Each worker walks the same corner at a different station. The rigid pipe fixes their separation.
  function corner(s) {
    const before=Math.min(Math.max(s,0),22), curve=Math.max(0,Math.min(1,(s-22)/15));
    const a=curve*Math.PI/2, after=Math.max(0,s-37);
    return [112-before*.2-2.1*Math.sin(a)-7.6*(1-Math.cos(a))-after*.82,
      743+before*.8+6.2*Math.sin(a)+1.3*(1-Math.cos(a))+after*.11];
  }
  const front=corner(path+10), previous=corner(path), dx=front[0]-previous[0],dy=front[1]-previous[1];
  const len=Math.hypot(dx,dy/.68)||1, rear=[front[0]-10*dx/len,front[1]-10*dy/len];
  person(ctx,...front,{size:.92,coat:'#898e78',walk:stride(env.time,true),arm:.4,face:-1});
  person(ctx,...rear,{size:.93,walk:stride(env.time+.2,true),arm:.4,face:-1});
  const a=[rear[0]-1.8*dx/len,rear[1]-3.45-1.8*dy/len], b=[front[0]+1.8*dx/len,front[1]-3.45+1.8*dy/len];
  stroke(ctx,[a,b],'#59665f',1.5);
  stroke(ctx,[[a[0],a[1]-.32],[b[0],b[1]-.32]],'#c0bba5',.57);
}

function shelter(ctx,p,env) {
  const rush=phase(p,.03,.25);
  const clearing=1-phase(env.rain,.08,.25);
  const resume=phase(p,.63,.97)*clearing;
  const x=128+9*rush-6*resume, y=498-32*rush+18*resume;
  const waiting=rush===1&&resume===0;
  person(ctx,x,y,{size:.86,face:resume>0?1:-1,walk:stride(env.time*(resume>0?1:1.35),!waiting),coat:waiting?'#7e785e':'#a18b67'});
}

function shipCrane(ctx,p) {
  // Existing moored workboat at the large blue warehouse. The knuckle boom folds back onto its pedestal.
  const px=153, py=646, deposit=phase(p,.03,.26), hookUp=phase(p,.33,.52), fold=phase(p,.55,.94);
  const boomAngle=mix(-1.90,-.20,fold), jibAngle=mix(-.50,2.90,fold);
  const elbow=[px+Math.cos(boomAngle)*9,py+Math.sin(boomAngle)*9];
  const tip=[elbow[0]+Math.cos(jibAngle)*7,elbow[1]+Math.sin(jibAngle)*7];
  const loadY=tip[1]+3.4+6.5*deposit, cable=3.4+6.5*deposit-8.2*hookUp;
  const fixedTip=[px+Math.cos(-1.9)*9+Math.cos(-.5)*7,py+Math.sin(-1.9)*9+Math.sin(-.5)*7];
  const cargo=ground(fixedTip[0],p<.26?loadY+1.6:fixedTip[1]+11.5,0,.58);
  box(ctx,cargo,-2.5,2.5,3.7,0,2.2,wood);
  oval(ctx,px,py+.18,2,1.12,'#747a6e');
  stroke(ctx,[[px,py],elbow,tip],'#65716c',2.05);
  stroke(ctx,[[px-.24,py-.16],[elbow[0]-.12,elbow[1]-.46],[tip[0],tip[1]-.50]],'#b1ad90',.67);
  stroke(ctx,[tip,[tip[0],tip[1]+cable],[tip[0]+.45,tip[1]+cable+.55]],'#5a655f',.54);
}

function ramp(ctx,p,env) {
  const yaw=heading(1,-.1), pr=ground(57,863,yaw,1.16);
  vehicle(ctx,57,863,yaw,'truck',{scale:1.16});
  const open=phase(p,.045,.27)-phase(p,.78,.96), boarding=phase(p,.31,.73);
  const back=-6.45, angle=open*Math.PI/2, horizontal=5.5*Math.sin(angle), high=2.45+4.75*Math.cos(angle)-2.45*open;
  polygon(ctx,[pr(back,-2.05,2.45),pr(back,2.05,2.45),pr(back-horizontal,2.05,high),pr(back-horizontal,-2.05,high)],'#979c90');
  for(let i=1;i<=4;i++) {
    const t=i/5;
    stroke(ctx,[pr(back-horizontal*t,-1.94,mix(2.45,high,t)),pr(back-horizontal*t,1.94,mix(2.45,high,t))],'#757d74',.42);
  }
  const along=-16+13*boarding, bedLevel=Math.max(0,Math.min(1,(along+11.95)/5.5))*2.45;
  const a=pr(along,0,bedLevel), cart=ground(...a,yaw,.9);
  box(ctx,cart,-2,2,2.65,.65,1,slate);
  box(ctx,cart,-1.6,1.65,2.3,1,3.2,wood);
  for(const side of [-1,1]) {const [u,v]=cart(-.65,side*1.22,.5);oval(ctx,u,v,.54,.57,'#62675c');}
  const operator=pr(along-3.25,0,Math.max(0,bedLevel-1));
  person(ctx,...operator,{size:.97,face:1,arm:.48,walk:stride(env.time,boarding>0&&boarding<1)});
}

export const yardScenes = [
  {id:'forklift',duration:15,draw:forklift},
  {id:'gate',duration:13,draw:gate},
  {id:'reverse-guide',duration:11,draw:guide},
  {id:'tractor-hitch',duration:16,draw:hitch},
  {id:'road-sweeper',duration:17,draw:sweeper},
  {id:'container-doors',duration:13,draw:containerDoors},
  {id:'boat-launch',duration:17,draw:launch},
  {id:'truck-load',duration:14,draw:truckLoad},
  {id:'stairs-worker',duration:12,draw:stairs},
  {id:'hose-reel',duration:14,draw:hose},
  {id:'shift-bus',duration:18,draw:shiftBus},
  {id:'bicycle-worker',duration:15,draw:bicycle},
  {id:'fish-conveyor',duration:15,draw:conveyor},
  {id:'pipe-team',duration:16,draw:pipeTeam},
  {id:'shelter-worker',duration:20,condition:'rain',draw:shelter},
  {id:'stowing-crane',duration:14,draw:shipCrane},
  {id:'folding-ramp',duration:13,draw:ramp},
];
