// Landmarks are surveyed on the 1536 × 1024 display plane of .patrol-photo.
// The dispatcher supplies literal source-image coordinates; the photograph is enlarged
// differently along each axis by the existing CSS background-size: 188% 118%.
const photoWidthScale = 1.88;
const photoHeightScale = 1.18;
const cropTop = 1024 * (photoHeightScale - 1);
const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = t => Math.min(1, Math.max(0, t));
function phase(t, start, end) {
  const f = clamp((t - start) / (end - start));
  return f * f * (3 - 2 * f);
}

function planePoint(point) {
  return { x: point.x * photoWidthScale, y: point.y * photoHeightScale - cropTop };
}

function polygon(ctx, points, color) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, color, width, x, y, ...points) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function oval(ctx, color, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}

function ring(ctx, x, y, radius, amount, color = '209,221,211') {
  if (amount <= 0 || amount >= 1) return;
  ctx.strokeStyle = `rgba(${color},${.48 * (1 - amount)})`;
  ctx.lineWidth = 1.3 - .65 * amount;
  for (let n = 0; n < 3; n++) {
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + radius * amount, .7 + radius * amount * .26, -.07,
      n * 2.1 + amount * .21, n * 2.1 + 1.46 + .22 * Math.sin(n));
    ctx.stroke();
  }
}

function curve(ctx, color, width, x, y, qx, qy, endX, endY) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(qx, qy, endX, endY);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
// Sample two pieces of the existing photograph once. Their irregular highlights and
// transparent troughs preserve the scale and grain of the real sea under each episode.
let sourcePhoto;
let foamBrush;
let sunBrush;
let mooredHull;
function waterBrush(photo, crop, sunlight) {
  const brush = document.createElement('canvas');
  brush.width = sunlight ? 104 : 147;
  brush.height = sunlight ? 66 : 47;
  const ctx = brush.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(photo, ...crop, 0, 0, brush.width, brush.height);
  const image = ctx.getImageData(0, 0, brush.width, brush.height);
  for (let y = 0; y < brush.height; y++) {
    for (let x = 0; x < brush.width; x++) {
      const offset = (y * brush.width + x) * 4;
      const lum = image.data[offset] * .3 + image.data[offset + 1] * .59 + image.data[offset + 2] * .11;
      const u = (x + .5) / brush.width, v = (y + .5) / brush.height;
      const ridge = sunlight ? .5 : .49 + .16 * Math.sin(4.8 * u + .5);
      const center = (v - ridge) / (sunlight ? .3 : .24);
      const end = (u - .5 - (sunlight ? (v - .5) * .35 : 0)) / (sunlight ? .46 : .5);
      const mask = Math.exp(-center * center * 1.8) * Math.max(0, 1 - end * end);
      const light = clamp((lum - (sunlight ? 103 : 106)) / (sunlight ? 98 : 108));
      image.data[offset] = sunlight ? 229 + 24 * light : 181 + 49 * light;
      image.data[offset + 1] = sunlight ? 209 + 36 * light : 206 + 34 * light;
      image.data[offset + 2] = sunlight ? 177 + 45 * light : 204 + 32 * light;
      image.data[offset + 3] = 255 * Math.pow(light, sunlight ? 1.45 : 1.1) * mask;
    }
  }
  ctx.putImageData(image, 0, 0);
  return brush;
}

function preparePhoto(photo) {
  if (!photo?.naturalWidth || sourcePhoto === photo) return;
  sourcePhoto = photo;
  foamBrush = waterBrush(photo, [1128, 642, 147, 47], false);
  sunBrush = waterBrush(photo, [150, 716, 104, 66], true);
  // This vessel is baked into the quay photo. Keep just its registered hull and mast
  // so the moving end of its boarding ramp and the ship can share one heave.
  mooredHull = document.createElement('canvas');
  mooredHull.width = 88;
  mooredHull.height = 121;
  const hull = mooredHull.getContext('2d');
  const edge = [[3, 88], [4, 63], [8, 54], [17, 49], [28, 47], [34, 48], [36, 11], [37, 5],
    [38, 22], [38, 45], [47, 45], [48, 51], [62, 52], [71, 48], [78, 53], [82, 57],
    [80, 71], [76, 88], [68, 95], [56, 104], [37, 110], [23, 106], [13, 101]];
  hull.beginPath();
  hull.moveTo(...edge[0]);
  for (const [x, y] of edge.slice(1)) hull.lineTo(x, y);
  hull.closePath();
  hull.clip();
  hull.filter = 'saturate(1.18)';
  hull.drawImage(photo, 255 / photoWidthScale, (498 + cropTop) / photoHeightScale,
    88 / photoWidthScale, 121 / photoHeightScale, 0, 0, 88, 121);
}

function crest(ctx, x, y, length, height, tilt, clock, strength) {
  if (strength <= 0) return;
  if (!foamBrush) {
    curve(ctx, `rgba(195,216,209,${strength * .6})`, 1, x, y,
      x + length / 2, y + height * 2, x + length, y + tilt);
    return;
  }
  const segments = 6;
  const surface = u => tilt * u + height * Math.sin(Math.PI * u)
    + 1.1 * Math.sin(11 * u + clock * .49) + .47 * Math.sin(24 * u - clock * .72);
  for (let i = 0; i < segments; i++) {
    const u = i / segments, next = (i + 1) / segments;
    const dx = length / segments, dy = surface(next) - surface(u);
    const thickness = 5 + Math.min(5, length * .033) + 1.7 * Math.sin(8 * u - clock * .44);
    ctx.save();
    ctx.translate(x + length * u, y + surface(u));
    ctx.rotate(Math.atan2(dy, dx));
    ctx.globalAlpha *= clamp(strength * 1.33);
    const sampleY = 2.5 + 2.3 * Math.sin(clock * .67 + u * 5);
    ctx.drawImage(foamBrush, u * foamBrush.width, sampleY, foamBrush.width / segments, 40,
      0, -thickness / 2, Math.hypot(dx, dy) + .13, thickness);
    ctx.restore();
  }
}

function landingGull(ctx, p) {
  const approach = phase(p, .028, .36), depart = phase(p, .65, .99);
  const x = mix(390, 515, approach) + 185 * depart;
  const y = mix(201, 245, approach) - 63 * depart - 10 * Math.sin(approach * Math.PI);
  const flying = 1 - phase(p, .32, .41) + phase(p, .63, .69);
  const flap = Math.sin(p * 102) * (.3 + .7 * (1 - phase(p, .24, .35)) + .8 * phase(p, .64, .73));
  const wing = 2 + 8 * flying;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.12 + .18 * depart);
  oval(ctx, '#25353b66', .4, 1.5, 3, .8);
  if (flying > .02) {
    polygon(ctx, [[-1, 0], [-wing * .47, -2 - flap * 2], [-wing, -2 - flap * 4], [-wing * .56, -.35 - flap], [-.5, 1]], '#cdd1c6');
    polygon(ctx, [[0, 0], [wing * .45, -3.3 - flap], [wing, -4.2 - flap * 3], [wing * .52, -1.6 - flap * .9], [1, .5]], '#f1eee0');
    line(ctx, '#58656a', .75, -wing, -2 - flap * 4, -wing * .79, -2 - flap * 3);
  }
  oval(ctx, '#e6e5da', 0, .25, 3.2, 1.25, -.15);
  oval(ctx, '#ece6d9', 2.1, -.65, 1.15, 1);
  line(ctx, '#b79e6c', .65, 3, -.55, 4.4, -.55);
  if (flying < .7) {
    line(ctx, '#927d64', .7, 0, 1, 0, 2.6, 1.3, 2.7);
    line(ctx, '#858b86', .85, -2.6, .6, -.25, -.45, 1, .15);
  }
  ctx.restore();
}

function gangway(ctx, p, env) {
  // Pier-end hinge remains fixed. The ship-end wheel follows the photographed boat's heave.
  const heave = .92 * Math.sin(env.time * tau / 7.1 - 1.75);
  if (mooredHull) ctx.drawImage(mooredHull, 255, 498 + heave);
  const x1 = 245, y1 = 580, x2 = 268, y2 = 578 + heave;
  polygon(ctx, [[x1, y1], [x2, y2], [x2 - 1.2, y2 + 3], [x1 - 1.2, y1 + 3]], '#686d69');
  for (let i = 1; i < 10; i++) {
    const u = i / 10;
    const x = mix(x1, x2, u), y = mix(y1, y2, u);
    line(ctx, '#b5b3a6', .65, x, y, x - 1.2, y + 2.7);
  }
  for (const u of [0, .33, .68, 1]) {
    const x = mix(x1, x2, u), y = mix(y1, y2, u);
    line(ctx, '#a7aa9e', .7, x, y, x, y - 3.7);
  }
  line(ctx, '#c2c1b1', .85, x1, y1 - 3.7, x2, y2 - 3.7);
}

function breakwaterWave(ctx, p, env) {
  const tipX = 536, tipY = 250;
  // An incoming crest hits the tip, then diffracts into the sheltered southern basin.
  const approach = clamp(p / .52);
  if (p < .64) {
    crest(ctx, tipX + 72 - 76 * approach, tipY - 23 + 18 * approach, 111, 5, -16, env.time * 1.5, .76 * (1 - phase(p, .47, .64)));
  }
  for (let j = 0; j < 3; j++) {
    const u = (p - .35 - j * .055) / .60;
    if (u <= 0 || u >= 1) continue;
    const radius = 9 + 76 * u;
    for (let k = 0; k < 19; k++) {
      const a = k * .133 + .013 * Math.sin(k * 2.87 + env.time * .48);
      const b = a + .081 + .034 * Math.sin(k * 1.83 - env.time * .3);
      const alpha = (1 - u) * (.39 + .27 * Math.sin(k * 1.31 + env.time)) * (1 - .22 * j);
      line(ctx, `rgba(207,222,210,${alpha})`, 1.25, tipX + radius * Math.cos(a), tipY + radius * .43 * Math.sin(a),
        tipX + radius * Math.cos(b), tipY + radius * .43 * Math.sin(b));
    }
  }
}

function trawlNet(ctx, p, env) {
  const center = planePoint(env.coastal);
  const lift = phase(p, .13, .7), stow = phase(p, .68, .95);
  const boomX = center.x + 46, boomY = center.y + 1;
  const mouthY = boomY + 17 - 15 * lift, mouthX = boomX + 12 - 9 * stow;
  const bottomY = mouthY + 10 * (1 - stow), width = 8 * (1 - stow) + 1;
  line(ctx, '#938977', .9, boomX - 6, boomY + 7, boomX, boomY - 4, boomX + 6, boomY - 4);
  line(ctx, '#b4ad98', .75, boomX + 6, boomY - 4, mouthX, mouthY);
  polygon(ctx, [[mouthX - width, mouthY], [mouthX + width, mouthY - 2], [mouthX + width * .44, bottomY],
  [mouthX - width * .36, bottomY + 1]], '#46564ad9');
  for (let n = 0; n < 6; n++) {
    const u = n / 5;
    line(ctx, '#ac9b77b2', .7, mouthX - width + 2 * width * u, mouthY - 2 * u,
      mouthX + width * (.41 - .77 * u), bottomY + .7);
    if (n < 3) line(ctx, '#938c72', .6, mouthX - width * (1 - u * .72), mix(mouthY, bottomY, u),
      mouthX + width * (1 - u * .72), mix(mouthY - 2, bottomY, u));
  }
  for (let i = 0; i < 6; i++) {
    const u = (p * 6.7 + i * .419) % 1;
    if (lift > .12 && stow < .82) line(ctx, `rgba(205,221,213,${.68 * (1 - u) * (1 - stow)})`, .7,
      mouthX + (i - 2.5) * 1.7, bottomY + 1 + u * u * 9, mouthX + (i - 2.5) * 1.7, bottomY + 2.6 + u * u * 9);
  }
  ring(ctx, boomX + 12, boomY + 25, 12, (p * 3.3) % 1);
}
// Small workboats are drawn in local waterline coordinates. Their shaded hull, top deck,
// wheelhouse faces, rails and water contact follow the same foreshortening as the quay.
function workboat(ctx, x, y, scale, heading, type) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(scale, scale);
  oval(ctx, '#142c3e70', .5, 2.4, 15, 2.3, -.03);
  polygon(ctx, [[-16, -1], [-11, 2], [9, 3], [15, .2], [13, 3.1], [8, 4.5], [-10, 3.6]], '#354952');
  polygon(ctx, [[-16, -1], [-7, -5.7], [11, -4.5], [15, .2], [6, 2.3], [-10, 1.3]], type === 'cleaner' ? '#838e76' : '#9c9882');
  line(ctx, '#d0c8af', .7, -14, -1, -8, 1.15, 7, 2.1, 14, .1);
  polygon(ctx, [[-7, -3.9], [-6, -8.3], [1, -7.7], [3, -3.4], [1, -1.3], [-6, -1.8]], '#cccdc0');
  polygon(ctx, [[-7, -3.9], [-6, -8.3], [-4, -7.8], [-4, -2]], '#919990');
  polygon(ctx, [[-6.6, -8.2], [-2.8, -9.7], [2, -8.5], [1, -7.6]], '#d9d6c5');
  line(ctx, '#304a59', 1.15, -4.4, -6.4, -1.4, -6.1, 1, -5.9);
  // Fine window and plating tones sampled from the harbor's existing fishing-boat photograph.
  if (sourcePhoto) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-7.1, -3.7);
    ctx.lineTo(-6.1, -8.4);
    ctx.lineTo(.9, -7.6);
    ctx.lineTo(2.7, -3.2);
    ctx.lineTo(.6, -1.4);
    ctx.lineTo(-6, -1.8);
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha *= .79;
    ctx.drawImage(sourcePhoto, 950, 648, 50, 27, -7.2, -8.45, 10.3, 7.4);
    ctx.restore();
  }
  line(ctx, '#666e69', .72, -.4, -7.8, 0, -12);
  line(ctx, '#d6cab0', .55, -1.7, -11.2, 1.7, -10.7);
  for (const sx of [5, 10]) oval(ctx, '#36474a', sx, 1.6, 1.25, .9);
  for (const sx of [-9, 5, 10]) line(ctx, '#c5c5b17a', .6, sx, -2, sx, -4);
  if (type === 'cleaner') {
    polygon(ctx, [[-14, -2], [-23, -5], [-23, -.5], [-15, 1.6]], '#67776c');
    for (let k = 0; k < 5; k++) line(ctx, '#b2ae92', .55, -22 + k * 1.7, -3 + k * .28, -22 + k * 1.7, .25 + k * .12);
  }
  ctx.restore();
}

function berthingWash(ctx, p, env) {
  const approach = phase(p, 0, .6), slide = phase(p, .46, .87);
  const x = mix(397, 329, approach) - 19 * slide, y = mix(665, 638, approach) - 5 * slide;
  const wash = phase(p, .38, .52) * (1 - phase(p, .79, .94));
  if (wash > 0) {
    for (let j = 0; j < 5; j++) {
      const u = (p * 5.3 + j * .21) % 1;
      crest(ctx, x - 9 + u * 12, y + 4 + u * 11, 7 + u * 23, 2.6 + u, 4.5, env.time + j, .67 * wash * (1 - u));
    }
  }
  workboat(ctx, x, y, 1.06, -.15 + .48 * (1 - approach), 'launch');
}
const shoal = [[-9, 2], [-4, -.5], [-1.2, 4.5], [2.7, 1], [4, -3.5], [8.4, 5.5],
  [8.2, -.2], [12.8, 2.1], [13.9, -4.1], [17.3, -1], [22.1, -2.1]];
function fishFlash(ctx, p, env) {
  for (let i = 0; i < shoal.length; i++) {
    const [ax, ay] = shoal[i];
    const bank = phase(p - i * .010, .31, .65);
    const pulse = Math.sin(Math.PI * bank) ** 7;
    const angle = mix(-.11, 2.52, bank) + .12 * Math.sin(env.time * 2 + i);
    const cruise = phase(p, .07, .96);
    const x = 408 + ax + 43 * cruise - 56 * bank + 1.4 * Math.sin(env.time * .66 + i);
    const y = 718 + ay + 13 * bank + .56 * Math.cos(env.time * .98 + i * .72);
    const length = 1.8 + .9 * Math.sin(i * 2.4 + .7);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    oval(ctx, 'rgba(34,61,63,.35)', 0, .35, length, .44 + pulse * .16);
    polygon(ctx, [[-length, .02], [-.22, -.48], [length, -.06], [.14, .28]],
      `rgba(222,226,204,${.09 + .67 * pulse})`);
    ctx.restore();
  }
}

function crossedWakes(ctx, p, env) {
  const cx = 1098, cy = 803;
  // Two advancing families share a patch of water briefly; crossing highlights build and decay there.
  for (let i = 0; i < 3; i++) {
    crest(ctx, cx - 72, cy - 34 + 64 * p + i * 4.6, 147, 3, -18, env.time * .9 + i, .43 - i * .083);
    crest(ctx, cx - 64, cy + 33 - 63 * p + i * 4.8, 134, -3, 22, env.time * .82 + i + 2, .4 - i * .078);
  }

}

function towingBarge(ctx, p, env) {
  const headTurn = phase(p, .19, .57), towTurn = phase(p, .37, .8);
  const tugX = 1100 - 179 * p, tugY = 273 - 9 * p - 31 * headTurn;
  const trailX = 1157 - 176 * p, trailY = 278 - 8 * p - 31 * towTurn;
  const taut = phase(p, .22, .43), slack = 5 * (1 - taut);
  curve(ctx, '#2b454bbf', 1.1, tugX + 11, tugY + 1, (tugX + trailX) / 2, tugY + 5 + slack, trailX - 24, trailY - .4);
  curve(ctx, '#b1aa8ca8', .55, tugX + 11, tugY, (tugX + trailX) / 2, tugY + 4 + slack, trailX - 24, trailY - 1);
  ctx.save();
  ctx.translate(trailX, trailY);
  ctx.rotate(.04 + .22 * Math.sin(towTurn * Math.PI));
  oval(ctx, '#263e486e', 1, 3.2, 25, 2.9);
  polygon(ctx, [[-23, -2], [-17, -6.3], [23, -3.1], [26, .6], [20, 3.4], [-21, 2.2]], '#747f7c');
  polygon(ctx, [[-23, -2], [-21, 2.2], [20, 3.4], [26, .6], [24, 3.1], [19, 4.2], [-20, 3.5]], '#384b52');
  for (let i = 0; i < 4; i++) {
    polygon(ctx, [[-14 + i * 8, -3], [-11 + i * 8, -4.5], [-5 + i * 8, -3.7], [-7 + i * 8, -.6], [-14 + i * 8, -1.1]], i % 2 ? '#907956' : '#8b6c59');
    line(ctx, '#b2a68e', .6, -13 + i * 8, -2.6, -8 + i * 8, -2);
  }
  ctx.restore();
  crest(ctx, trailX + 20, trailY + 3, 32, 1.3, 4, env.time * .7, .42);
  workboat(ctx, tugX, tugY, .78, .05 + .28 * Math.sin(headTurn * Math.PI), 'tug');
}

function divingCormorant(ctx, p) {
  const dive = phase(p, .22, .33), surface = phase(p, .58, .69);
  const x = 590 + 9 * p + 35 * surface, y = 331 + 4 * p;
  ring(ctx, 592, 332, 19, clamp((p - .22) / .36));
  ring(ctx, 626, 334, 12, clamp((p - .57) / .30));
  const visible = 1 - dive + surface;
  if (visible < .012) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, visible);
  ctx.rotate(.36 * Math.sin(dive * Math.PI) - .18 * Math.sin(surface * Math.PI));
  oval(ctx, '#283b3b', -.6, -.4, 5, 1.52);
  polygon(ctx, [[-3, -.7], [-6.7, -2.1], [-5.2, -.1]], '#36433f');
  curve(ctx, '#344440', 1.55, 1, -.65, 4, -1.3, 3.4, -4);
  oval(ctx, '#394944', 4.1, -4.1, 1.48, .97);
  line(ctx, '#c3af83', .72, 5, -4.15, 6.8, -4.1);
  line(ctx, '#9caa9877', .65, -3, -1.1, -.2, -1.6, 1.1, -1.5);
  ctx.restore();
}

function mooringThrow(ctx, p) {
  const release = phase(p, .12, .44), pull = phase(p, .48, .88);
  const from = { x: 308, y: 568 }, bollard = { x: 268, y: 556 };
  const x = mix(from.x, bollard.x, release), y = mix(from.y, bollard.y, release) - 14 * Math.sin(Math.PI * release);
  curve(ctx, '#463f3688', 1.6, from.x, from.y + 1, mix(from.x, x, .48), mix(from.y, y, .5) + 8 * (1 - pull), x, y + 1);
  curve(ctx, '#c0b18b', .85, from.x, from.y, mix(from.x, x, .48), mix(from.y, y, .5) + 8 * (1 - pull), x, y);
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(x + i * .75, y + .2, 1.8 + (1 - pull) * 2.4, .9 + (1 - pull) * .5, -.36, 0, tau);
    ctx.lineWidth = .67;
    ctx.strokeStyle = '#c6b68e';
    ctx.stroke();
  }
  oval(ctx, '#424a46', bollard.x + .2, bollard.y - .5, 1.55, 1.05);
}

function sunPath(ctx, p, env) {
  if (!sunBrush) return;
  const boat = planePoint(env.boat);
  // Irregular wavelets are sampled from the actual sunlit quay. The hull masks them,
  // and the aft part is displaced separately as the stern wake breaks up the reflection.
  const x = 1055, y = 682;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1536, 1024);
  ctx.ellipse(boat.x, boat.y + 3, 76, 27, -.05, 0, tau);
  ctx.clip('evenodd');
  for (let band = 0; band < 7; band++) {
    const sy = band * sunBrush.height / 7;
    const aft = x + 42 > boat.x + 50;
    const shimmer = Math.sin(env.time * (aft ? 1.82 : .8) + band * 1.2);
    ctx.save();
    ctx.globalAlpha *= .9 + .1 * shimmer;
    ctx.drawImage(sunBrush, 0, sy, sunBrush.width, sunBrush.height / 7,
      x + (aft ? 2.9 : .74) * shimmer + band * 2.2, y + band * 6, 88, 6.15);
    ctx.restore();
  }
  ctx.restore();
}

function tackingYacht(ctx, p, env) {
  const turn = phase(p, .32, .66), x = 1305 - 86 * p, y = 348 - 24 * p + 27 * turn;
  const luff = Math.sin(Math.PI * turn), side = 1 - 2 * turn;
  crest(ctx, x + 12, y + 1, 28, 1.4, 4 + side * 2, env.time, .36);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.11 + .32 * turn);
  oval(ctx, '#25435685', 0, 1.9, 13, 1.8);
  polygon(ctx, [[-13, -.4], [-5, -3.5], [10, -2.2], [13, -.3], [6, 1.5], [-9, 1.6]], '#c1c3b5');
  polygon(ctx, [[-13, -.4], [-9, 1.6], [6, 1.5], [13, -.3], [9, 2.6], [-7, 2.8]], '#5a7079');
  line(ctx, '#b7b7aa', .8, -1, -1, -1.4, -25);
  const tip = -1.1 + side * 8.5 + Math.sin(p * 112) * luff * 1.25;
  polygon(ctx, [[-1.55, -24], [tip, -4.8], [-.8, -5.2]], side > 0 ? '#dbd6bb' : '#abaea4');
  polygon(ctx, [[-2.2, -20], [-10.1, -3.7], [-3.7, -5.6]], '#c3c7b7');
  line(ctx, '#dedcc7aa', .5, -1.55, -24, tip, -4.8);
  line(ctx, '#797c70', .65, -1.1, -4.6, tip, -4.4);
  ctx.restore();
}

function overtakingWake(ctx, p, env) {
  const boat = planePoint(env.boat);
  for (let i = 0; i < 3; i++) {
    const advance = phase(p, i * .07, 1);
    const foam = (1 - phase(p, .65, 1)) * (.78 - i * .14);
    const x = boat.x + 65 - 122 * advance + i * 8;
    crest(ctx, x, boat.y + 21 + 12 * advance + i * 2.8, 43 + 28 * advance, 5, 6 + 6 * advance, env.time + i, foam);
    crest(ctx, x, boat.y + 12 - 6 * advance - i * 2.3, 36 + 21 * advance, -2.2, -9 - 4 * advance, env.time * .8 + i, foam * .8);
  }
}

function oilBoom(ctx, p, env) {
  let prev;
  for (let i = 0; i < 15; i++) {
    const u = i / 14, wave = p * 18 - i * .64;
    const lift = Math.exp(-((p * 18 - i * .65 - 4) ** 2) / 15) * Math.sin(wave);
    const x = 343 + 72 * u, y = 603 + 11 * u + 5 * Math.sin(Math.PI * u) + lift * 2 + .35 * Math.sin(env.time + i * .24);
    if (prev) {
      line(ctx, '#25404980', 2.8, prev.x, prev.y + 1.45, x, y + 1.45);
      line(ctx, '#a26e47', 2.45, prev.x + .5, prev.y, x - .4, y);
      line(ctx, '#dfac72', .72, prev.x + .7, prev.y - .6, x - 1, y - .65);
    }
    oval(ctx, '#5d6962', x, y, .88, 1.1);
    prev = { x, y };
  }
}
// Individual native pixel landmarks on the existing offshore trawler photograph.
const distantHull = [[898, 666], [907, 659], [932, 661], [943, 660], [947, 648], [960, 639], [968, 645],
[974, 634], [982, 635], [985, 607], [988, 607], [987, 638], [995, 641], [1001, 634], [1004, 644],
[1000, 654], [1016, 656], [1025, 660], [1035, 636], [1048, 611], [1050, 611], [1046, 630], [1063, 632],
[1066, 622], [1068, 624], [1068, 635], [1075, 637], [1074, 655], [1086, 671], [1085, 683], [1081, 694],
[1065, 698], [1035, 701], [1010, 702], [961, 702], [938, 698], [915, 692], [903, 683]];
function mistShip(ctx, p) {
  if (!sourcePhoto) return;
  const x = 1003 - 48 * p, y = 178 + p * 6;
  // Reveal mast and wheelhouse before the hull. Each masked strip uses the same unscaled photo crop.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(.245, .245);
  ctx.translate(-990, -680);
  ctx.beginPath();
  ctx.moveTo(...distantHull[0]);
  for (const v of distantHull.slice(1)) ctx.lineTo(...v);
  ctx.closePath();
  ctx.clip();
  const alpha = ctx.globalAlpha;
  for (let top = 601; top < 705; top += 5) {
    const reveal = phase(p, .06 + (top - 601) * .0022, .37 + (top - 601) * .0022);
    ctx.globalAlpha = alpha * (.09 + .70 * reveal);
    ctx.drawImage(sourcePhoto, 895, top, 197, 5, 895, top, 197, 5);
  }
  ctx.restore();
  const fog = 1 - phase(p, .18, .84);
  if (fog > .02) {
    ctx.save();
    ctx.translate(x + 12 - 37 * p, y + 2);
    ctx.scale(1, .19);
    const mist = ctx.createRadialGradient(0, 0, 1, 0, 0, 59);
    mist.addColorStop(0, `rgba(171,183,185,${fog * .34})`);
    mist.addColorStop(1, 'rgba(165,179,184,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(-59, -59, 118, 118);
    ctx.restore();
  }
  if (p > .47) crest(ctx, x + 21, y + 4, 38, 2.1, 2.7, p * 10, (p - .47) * .75);
}

function ropeLadder(ctx, p, env) {
  // Lower moored boat's seaward rail. Each rung appears as the roll passes it.
  const unroll = phase(p, .15, .69), tail = Math.sin((p - .67) * 34) * Math.exp(-Math.max(0, p - .67) * 12) * phase(p, .64, .72);
  const x = 316.2, y = 576.5 + .45 * Math.sin(env.time * .9), span = 14 * unroll;
  for (const dx of [0, 3.3]) curve(ctx, '#a59676', .85, x + dx, y, x + dx - 1.0, y + span * .48, x + dx - 1.4 + tail * 1.6, y + span);
  for (let h = 2; h <= span; h += 2.55) {
    const k = h / 14, rungX = x - 1.4 * k + tail * 1.6 * k * k;
    line(ctx, '#c2ae86', .9, rungX, y + h, rungX + 3.35, y + h + .25);
  }
  if (unroll < .99) oval(ctx, '#807762', x + .8, y + span, 2.6, 1.7 * (1 - unroll) + .28);
}

function cleaningBoat(ctx, p, env) {
  const x = 472 - 115 * p, y = 772 + 27 * p;
  for (let i = 0; i < 12; i++) {
    const catchX = 455 - i * 7.4, catchAt = (472 - catchX - 21) / 115;
    const collect = phase(p, catchAt - .08, catchAt + .035);
    if (collect >= .998) continue;
    const litterY = 772 + 27 * catchAt + 3.1 * Math.sin(i * 7), dy = mix(litterY, y, collect);
    const dx = mix(catchX, x - 20, collect) + .43 * Math.sin(env.time + i);
    line(ctx, i % 2 ? '#988d6c' : '#72765d', 1, dx, dy, dx + 2.6 + 1.5 * Math.sin(i), dy + 1.1 * Math.cos(i));
  }
  crest(ctx, x + 13, y + 3, 31, 2.2, 1.5, env.time * .8, .48);
  workboat(ctx, x, y, 1.02, -.2, 'cleaner');
}

function scene(id, duration, paint, trigger) {
  return {
    id, duration, ...(trigger ? { trigger } : {}),
    draw(ctx, p, env) {
      preparePhoto(env.photo);
      ctx.save();
      ctx.translate(0, cropTop / photoHeightScale);
      ctx.scale(1 / photoWidthScale, 1 / photoHeightScale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      try {
        paint(ctx, p, env);
      } finally {
        ctx.restore();
      }
    },
  };
}
export const seaScenes = [
  scene('landing-gull', 14, landingGull), scene('gangway', 14, gangway),
  scene('breakwater-wave', 9, breakwaterWave), scene('trawl-net', 13, trawlNet),
  scene('berthing-wash', 15, berthingWash), scene('fish-flash', 9, fishFlash),
  scene('crossed-wakes', 10, crossedWakes), scene('towing-barge', 20, towingBarge),
  scene('diving-cormorant', 12, divingCormorant), scene('mooring-throw', 9, mooringThrow),
  scene('sun-path', 6, sunPath, 'arrival'), scene('tacking-yacht', 17, tackingYacht),
  scene('overtaking-wake', 6, overtakingWake, 'arrival'), scene('oil-boom', 11, oilBoom),
  scene('mist-ship', 17, mistShip), scene('rope-ladder', 11, ropeLadder),
  scene('cleaning-boat', 17, cleaningBoat),
];
