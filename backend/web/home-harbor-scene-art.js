import { mix, oval, phase, polygon, stroke } from './home-harbor-yard-art.js';

export const clamp = value => Math.max(0, Math.min(1, value));
export const heading = (dx, dy) => Math.atan2(dy / .65, dx);
export const gait = (time, moving) => moving ? Math.sin(time * 8.5) : 0;
export const windowed = (p, start, end, edge = .11) =>
  phase(p, start, start + edge) * (1 - phase(p, end - edge, end));

export function curve(ctx, start, handle, end, color, width = .6) {
  ctx.beginPath();
  ctx.moveTo(...start);
  ctx.quadraticCurveTo(...handle, ...end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function feather(ctx, x, y, rx, ry, color, strength = .6) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, `rgba(${color},${strength})`);
  glow.addColorStop(.48, `rgba(${color},${strength * .4})`);
  glow.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function ripple(ctx, x, y, p, diameter = 17, strength = .6) {
  if (p <= 0 || p >= 1) return;
  const size = 1.7 + diameter * p;
  ctx.lineWidth = .72 - p * .39;
  ctx.strokeStyle = `rgba(188,211,207,${strength * Math.sin(Math.PI * p) * (1 - p)})`;
  for (const [a, b] of [[.04, 1.28], [1.65, 3.04], [3.27, 5.29]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * .28, -.06, a + p * .48, b + p * .23);
    ctx.stroke();
  }
}

export function waterTexture(ctx, photo, x, y, rx, ry, power) {
  if (!photo?.naturalWidth || power <= 0) return;
  ctx.save();
  ctx.globalAlpha *= power;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(photo, 756, 503, 88, 42, x - rx, y - ry, rx * 2, ry * 2);
  ctx.restore();
}

export function wake(ctx, x, y, vx, vy, length, age, strength = .55) {
  const h = Math.hypot(vx, vy) || 1, dx = vx / h, dy = vy / h;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const seed = (i * 53 + 9) % 23 / 23;
      const distance = 2 + length * ((i + seed) / 17);
      const spread = side * (distance * .13 + Math.sin(age * 2.2 + i * 1.55) * distance * .053);
      const point = [x - dx * distance - dy * spread, y - dy * distance + dx * spread];
      const extent = .65 + seed * 2.8;
      const a = strength * (.14 + seed * .64) * (1 - distance / (length + 3));
      curve(ctx, point, [point[0] - dx * extent * .48, point[1] - dy * extent * .44 - .4],
        [point[0] - dx * extent, point[1] - dy * extent + .62], `rgba(202,223,217,${a})`, .42 + seed * .52);
    }
  }
}

export function bird(ctx, x, y, size, wing, facing = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size * facing, size);
  const spread = 2.8 + Math.abs(wing) * 5.4, lift = -5.3 * wing;
  curve(ctx, [0,0], [-spread * .67, lift - 2.2], [-spread, lift + 1.3], '#b1b9b2', 1.22);
  curve(ctx, [.3,.2], [spread * .52, lift - 2.8], [spread, lift + .43], '#dfded0', 1.35);
  stroke(ctx, [[-spread, lift + 1.3], [-spread * .83, lift + .17]], '#596667', .61);
  oval(ctx, .22, .2, 2.2, .7, '#d6d6c9');
  oval(ctx, 1.78, -.44, .71, .61, '#eee8d5');
  stroke(ctx, [[2.17,-.29],[2.73,-.17]], '#ae986c', .38);
  ctx.restore();
}

export function hull(ctx, x, y, direction, scale, kind, pitch = 0) {
  const ferry = kind === 'ferry', fast = kind === 'fast', sail = kind === 'sail';
  const hullLength = ferry ? 24 : sail ? 15 : fast ? 15 : 20;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction * scale, scale);
  ctx.rotate(pitch);
  feather(ctx, 0, 1.2, hullLength * .74, 3.6, '28,59,73', .59);
  const sides = ctx.createLinearGradient(-hullLength*.36,-3.25,hullLength*.30,1.4);
  sides.addColorStop(0,ferry?'#798685':fast?'#978677':'#668080');
  sides.addColorStop(.54,ferry?'#687675':fast?'#827261':'#4f686d');
  sides.addColorStop(1,'#3e565a');
  const deck = ctx.createLinearGradient(-hullLength*.40,-3.7,hullLength*.48,-1.0);
  deck.addColorStop(0,'#8f9c96');deck.addColorStop(.56,'#b8bcaa');deck.addColorStop(1,'#d0ccb4');
  polygon(ctx, [[-hullLength*.52,-1.3],[-hullLength*.39,-3.1],[hullLength*.31,-3.4],[hullLength*.51,-2.5],
    [hullLength*.43,-.2],[hullLength*.23,1.42],[-hullLength*.41,1.23]], sides);
  polygon(ctx, [[-hullLength*.50,-1.65],[-hullLength*.31,-3.46],[hullLength*.35,-3.37],[hullLength*.50,-2.52],
    [hullLength*.3,-1.08],[-hullLength*.39,-.77]], deck);
  stroke(ctx, [[-hullLength*.46,.3],[hullLength*.28,.59],[hullLength*.44,-.85]], '#c6c6ae', .42);
  for (const along of [-.31,-.20,.20,.30]) {
    stroke(ctx,[[hullLength*along,-1.28],[hullLength*(along+.04),-1.21]],'#d4d4bc',.53);
    stroke(ctx,[[hullLength*along,1.05],[hullLength*(along+.053),1.11]],'#3f5959',.33);
  }
  if (sail) {
    stroke(ctx, [[1,-2.3],[1,-19.3]], '#c5c4b2', .55);
    stroke(ctx, [[-.2,-3],[.75,-18],[-6,-3.3]], '#8d9d95', .32);
  } else {
    const start = ferry ? -8 : fast ? -1 : -4, end = ferry ? 7.8 : fast ? 3 : 3.6;
    const top = ferry ? -9.05 : fast ? -5.4 : -8.1;
    polygon(ctx, [[start,-3],[start+.1,top+2],[start+1.7,top],[end-2,top-.16],[end,top+2.2],[end,-3.1]],
      '#d0cec0');
    polygon(ctx, [[start+.45,top+1.55],[end-1.4,top+1.35],[end-.15,top+2.4],
      [end-.1,top+3.2],[start+.5,top+3.3]], '#54686c');
    for (let u = start+1.9; u < end-.5; u += 2.45) {
      stroke(ctx, [[u,top+1.2],[u,top+3.45]], '#b2b7ae', .38);
    }
    stroke(ctx, [[start+.61,top],[end-1.7,top-.3]], '#e0ddca', .52);
    if (ferry) {
      polygon(ctx,[[start+.7,top-.22],[end-2.6,top-.47],[end-2.2,top-.92],[start+2.1,top-1.03]],'#c6c5b1');
      for (const u of [-7,-3.2,.2,3.65,7.1]) oval(ctx,u,-2.2,.30,.22,'#c4c2aa');
    } else if (!fast) {
      stroke(ctx, [[start-1.75,-3.0],[start-1.7,-6.4],[start-.68,-6.71]],'#828e83',.57);
    }
    if (!fast) {
      stroke(ctx, [[.26,top],[.41,top-3.4],[1.9,top-3.21]], '#949f99', .44);
      oval(ctx, start-.73, -4.18, 1.1, .64, '#987b60', -.21);
    }
  }
  ctx.restore();
}

export function rampFabric(ctx, left, right, folds, shade, offset = 0) {
  const points = [left];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    points.push([mix(left[0], right[0], t), mix(left[1], right[1], t) + folds * Math.sin(t * Math.PI * 5 + offset) * Math.sin(t * Math.PI)]);
  }
  polygon(ctx, [...points, [right[0]+1,right[1]-3.2], [left[0]+1,left[1]-3.6]], shade);
  stroke(ctx, points, '#d4cbb088', .45);
}
