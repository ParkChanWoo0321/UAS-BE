// All footprints lie in the photograph's ground plane. Height always projects up the image,
// including when a vehicle reverses or turns diagonally across the quay.
export const mix = (a, b, f) => a + (b - a) * f;
export function phase(p, from, to) {
  const f = Math.min(1, Math.max(0, (p - from) / (to - from)));
  return f * f * (3 - 2 * f);
}

export function stroke(ctx, points, color, width = .7) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function polygon(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function oval(ctx, x, y, rx, ry, color, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function ground(x, y, heading = 0, scale = 1) {
  const cos = Math.cos(heading), sin = Math.sin(heading);
  return (along, across, height = 0) => [x + scale * (along * cos - across * sin),
    y + scale * ((along * sin + across * cos) * .64 - height * .83)];
}

const metal = ['#667174','#465458','#9a9e96'];
const timber = ['#997c5c','#705e50','#c1a27a'];
const primer = ['#8c6852','#645249','#ad896a'];
const paint = ['#9d9e90','#717b77','#c5c0ac'];
const glass = ['#52646a','#415159','#788589'];

export function box(ctx, pr, a, b, w, base, top, palette = paint, offset = 0) {
  const lo = offset - w / 2, hi = offset + w / 2;
  const points = [[a,lo],[b,lo],[b,hi],[a,hi]];
  const lower = points.map(([x,y]) => pr(x,y,base)), upper = points.map(([x,y]) => pr(x,y,top));
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (lower[j][0] >= lower[i][0]) continue;
    polygon(ctx,[lower[i],lower[j],upper[j],upper[i]],palette[i % 2]);
  }
  polygon(ctx,upper,palette[2]);
}

export function contact(ctx, pr, a, b, halfWidth) {
  const coords = [[a,-halfWidth],[b,-halfWidth],[b,halfWidth],[a,halfWidth]];
  polygon(ctx,coords.map(([x,y]) => {const [u,v] = pr(x,y); return [u+1.5,v+1.1]}),'#28303340');
  polygon(ctx,coords.map(([x,y]) => pr(x,y)),'#30353457');
}

function tires(ctx, pr, a, b, width) {
  for (const axle of [a,b]) for (const side of [-1,1]) {
    const ring = Array.from({length:12}, (_, i) => {
      const t = i * Math.PI / 6;
      return pr(axle + Math.cos(t) * 1.05, side * width / 2, 1 + Math.sin(t));
    });
    polygon(ctx,ring,'#494b47');
    const [x,y] = pr(axle, side * width / 2, 1);
    oval(ctx,x,y,.35,.39,'#898a7e');
  }
}

export function pallet(ctx, pr, along, height, loaded = true) {
  box(ctx,pr,along-2.5,along+2.5,4,height,height+.65,timber);
  if (!loaded) return;
  box(ctx,pr,along-2.3,along+2.3,3.8,height+.65,height+2.8,primer);
  for (const d of [-1.35,1.35]) stroke(ctx,[pr(along+d,-1.88,height+2.8),pr(along+d,1.88,height+2.8)],'#6d6a59',.35);
}

export function vehicle(ctx, x, y, heading, kind, options = {}) {
  const scale = options.scale ?? 1;
  const pr = ground(x,y,heading,scale);
  const bus = kind === 'bus', fork = kind === 'forklift', sweeper = kind === 'sweeper';
  const length = bus ? 20 : fork ? 8 : kind === 'tractor' ? 9 : 13;
  const w = bus ? 5.5 : fork ? 4.6 : 5;
  const low = .65 - (options.compression ?? 0);
  contact(ctx,pr,-length/2,length/2,w/2);
  tires(ctx,pr,-length*.33,length*.33,w+.18);
  box(ctx,pr,-length/2,length/2,w,low,low+1.65,sweeper ? metal : paint);
  if (bus) {
    box(ctx,pr,-length/2+.4,length/2-.35,w-.06,low+1.65,low+4.8,glass);
    for (let pos = -7.8; pos < 9; pos += 3.1) {
      for (const side of [-1,1]) stroke(ctx,[pr(pos,side*w/2,low+2),pr(pos,side*w/2,low+4.6)],'#a3a297',.4 * scale);
    }
    box(ctx,pr,-length/2+.25,length/2-.25,w,low+4.8,low+5.25,paint);
    box(ctx,pr,-3,1.5,w*.47,low+5.25,low+5.8,metal);
  } else if (fork) {
    box(ctx,pr,-3.8,-1.4,w,2.1,3.3,primer);
    for (const z of [-1,1]) for (const l of [-1.8,1.6]) stroke(ctx,[pr(l,z*1.9,2.3),pr(l,z*1.9,5.7)],'#515855',.53*scale);
    box(ctx,pr,-2.2,2.1,w,5.6,5.95,primer);
    for (const d of [-1.3,1.3]) {
      stroke(ctx,[pr(3.2,d,6.1),pr(3.2,d,.7+(options.lift??0)),pr(7.6,d,.7+(options.lift??0))],'#515954',.66*scale);
    }
    if (options.cargo) pallet(ctx,pr,6.1,.75+(options.lift??0));
  } else {
    const back = length*.06, front = length*.47;
    box(ctx,pr,back,front,w*.94,low+1.65,low+3.9,glass);
    box(ctx,pr,back+.15,front-.3,w*.96,low+3.9,low+4.4,paint);
    if (sweeper) {
      box(ctx,pr,-length*.45,back-.35,w*.92,low+1.65,low+4.1,metal);
      for (const side of [-1,1]) {
        const [u,v]=pr(3.4,side*3.2,.4+(options.brush??0));
        oval(ctx,u,v,1.45*scale,.6*scale,'#65665a');
        const turn=options.spin??0;
        for(let s=0;s<3;s++) stroke(ctx,[[u,v],[u+Math.cos(turn+s*2.1)*1.4*scale,v+Math.sin(turn+s*2.1)*.6*scale]],'#9c947a',.33);
      }
    } else if (kind === 'van') {
      box(ctx,pr,-length*.47,back-.3,w*.94,low+1.65,low+4.12,paint);
      stroke(ctx,[pr(-length*.34,-w*.40,low+4.13),pr(back-.65,-w*.40,low+4.13)],'#aba99b',.36*scale);
    } else if (kind !== 'tractor') {
      box(ctx,pr,-length*.49,back-.3,w*.92,low+1.65,low+1.92,metal);
    } else {
      const [u,v]=pr(-2.5,0,low+1.8);
      oval(ctx,u,v,1.7,.9,'#414a47');
    }
  }
  if(!fork) {
    for(const side of [-1,1]) {
      const [x,y]=pr(length*.494,side*w*.37,low+1.15);
      oval(ctx,x,y,.39*scale,.25*scale,'#d0c2a1');
      const [u,v]=pr(-length*.496,side*w*.38,low+1.1);
      oval(ctx,u,v,.4*scale,.24*scale,'#955f52');
    }
  }
  return pr;
}

export function person(ctx,x,y,options={}) {
  const size=options.size??1, face=options.face??1, stride=options.walk??0;
  const coat=options.coat??'#958671', arm=options.arm??0;
  ctx.save(); ctx.translate(x,y); ctx.scale(size,size);
  const shade=ctx.createRadialGradient(.55,.22,0,.55,.22,2.2);
  shade.addColorStop(0,'#343d3e70');
  shade.addColorStop(1,'#343d3e00');
  oval(ctx,.78,.29,2.25,.63,shade,.14);
  ctx.scale(face,1);
  const backFoot=-.7+stride, frontFoot=.7-stride;
  oval(ctx,backFoot,.02,.42,.19,'#38414574');
  oval(ctx,frontFoot,.05,.43,.19,'#38414574');
  stroke(ctx,[[-.55,-2.3],[-.65+stride*.62,-1.05],[backFoot,0]],'#5a6263',.74);
  stroke(ctx,[[.55,-2.35],[.67-stride*.58,-1.06],[frontFoot,.03]],'#4b5557',.78);
  polygon(ctx,[[-1.03,-4.9],[.37,-5.1],[1,-4.65],[.75,-2.35],[-.72,-2.25]],coat);
  stroke(ctx,[[-.86,-4.45],[-1.13,-3.65],[-1.14-stride*.35,-3.15]],'#726f5c',.55);
  stroke(ctx,[[.75,-4.52],[1.05+arm*.76,-3.83-arm*.93],[1.32+arm*1.02,-3.3-arm*2.8]],coat,.62);
  oval(ctx,.03,-5.62,.83,1.04,'#a18c79');
  oval(ctx,.05,-6.12,.89,.45,options.hat??'#a8a596');
  ctx.restore();
}

export function trailer(ctx,x,y,heading,scale=1) {
  const pr=ground(x,y,heading,scale);
  contact(ctx,pr,-8.5,8.5,2.65);
  tires(ctx,pr,-5.5,-3.55,5.2);
  box(ctx,pr,-8.7,8.7,5.15,1.8,2.45,metal);
  for(const a of [-5,0,5]) stroke(ctx,[pr(a,-2,2.45),pr(a,2,2.45)],'#87908b',.37);
  return pr;
}

export function skiff(ctx,x,y,heading,scale=1) {
  const pr=ground(x,y,heading,scale);
  const rim=[[-5.6,-1.5],[-2.6,-2.1],[2.4,-1.7],[5.8,0],[2.4,1.7],[-2.6,2.1],[-5.6,1.5]];
  polygon(ctx,rim.map(([a,b])=>pr(a,b,.35)),'#666c65');
  polygon(ctx,rim.map(([a,b])=>pr(a,b,1.4)),'#d1c5a9');
  polygon(ctx,rim.map(([a,b])=>pr(a*.83,b*.72,1.4)),'#667b7a');
  for(const a of [-2,1.6]) stroke(ctx,[pr(a,-1.45,1.5),pr(a,1.45,1.5)],'#c5b797',.75);
}
