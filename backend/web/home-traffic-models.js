const frameSize = 96;
const groundOrigin = [48, 55];
const groundPitch = .62;
const heightPitch = Math.sqrt(1 - groundPitch ** 2);
const units = 15;
const headings = 72;
const cityPaint = [[160, 157, 148], [132, 141, 143], [177, 176, 166]];

const vehicleTypes = {
  car: { length: 4.1, width: 1.72, belt: .83, roof: 1.41, bevel: .29, paint: [111, 137, 148],
    cabin: [-1.23, .8, -.94, .31], glass: [.13, .88] },
  van: { length: 4.65, width: 1.82, belt: 1.08, roof: 1.9, bevel: .14, paint: [194, 189, 173],
    cabin: [-1.91, 1.6, -1.82, .93], glass: [.57, .89] },
  truck: { length: 4.8, width: 1.9, belt: .91, roof: 1.67, bevel: .16, paint: [168, 164, 152],
    cabin: [-.3, 1.66, -.22, 1.09], glass: [.48, .9] },
  tug: { length: 2.7, width: 1.36, belt: .65, roof: 1.22, bevel: .11, paint: [145, 125, 95],
    cabin: [-.19, 1.11, -.13, .7], glass: [.42, .91] },
};

function section(back, front, halfWidth, height, bevel) {
  return [
    [back, -halfWidth + bevel, height], [back + bevel, -halfWidth, height],
    [front - bevel, -halfWidth, height], [front, -halfWidth + bevel, height],
    [front, halfWidth - bevel, height], [front - bevel, halfWidth, height],
    [back + bevel, halfWidth, height], [back, halfWidth - bevel, height],
  ];
}

function hull(faces, bottom, top, sides, roof = sides[0]) {
  for (let index = 0; index < bottom.length; index += 1) {
    const next = (index + 1) % bottom.length;
    faces.push({ points: [bottom[index], bottom[next], top[next], top[index]], color: sides[index % sides.length] });
  }
  if (roof) faces.push({ points: top, color: roof });
}

function wheel(faces, x, y, radius, side, rubber) {
  const firstFace = faces.length;
  const ring = (width, size) => Array.from({ length: 16 }, (_, index) => {
    const angle = index * Math.PI / 8;
    // The short flat at the bottom of the loaded tyre lies on the pavement.
    return [x + Math.cos(angle) * size, width, Math.max(0, .92 * radius + Math.sin(angle) * size)];
  });
  const outer = ring(y, radius);
  const inner = ring(y - .18 * side, radius);
  for (let index = 0; index < outer.length; index += 1) {
    const next = (index + 1) % outer.length;
    const points = [outer[index], inner[index], inner[next], outer[next]];
    faces.push({ points: side > 0 ? points.reverse() : points, color: rubber });
  }
  const hub = ring(y + .012 * side, radius * .47);
  faces.push({ points: side > 0 ? outer.reverse() : outer, color: rubber });
  faces.push({ points: side > 0 ? hub.reverse() : hub, color: [97, 102, 101] });
  if (x > 0) {
    const pivot = [x, y - .09 * side];
    for (let i = firstFace; i < faces.length; i++) faces[i].steeringPivot = pivot;
  }
}

function bodyPanels(faces, base, beltLine, paint, axles, radius, continuousSide) {
  const panels = [];
  hull(panels, base, beltLine, [paint]);
  panels.forEach((face, index) => {
    if (index !== 1 && index !== 5) {
      faces.push(face);
      return;
    }
    const [a, b, upperB, upperA] = face.points;
    // Cut the painted side panel around each tyre, leaving a narrow wheel arch.
    const edge = [[a[0], a[2]], [b[0], b[2]]];
    for (const axle of axles) {
      for (const [dx, height] of [[-1.13, .76], [-1.08, 1.22], [-.72, 1.81], [0, 2.05],
        [.72, 1.81], [1.08, 1.22], [1.13, .76]]) {
        edge.push([axle + dx * radius, height * radius]);
      }
    }
    edge.sort((p, q) => (p[0] - q[0]) * Math.sign(b[0] - a[0]));
    const profile = edge.map(([x, z]) => {
      const along = (x - a[0]) / (b[0] - a[0]);
      const upper = upperA.map((v, axis) => v + (upperB[axis] - v) * along);
      const rise = (z - a[2]) / (upper[2] - a[2]);
      return { lower: [x + (upper[0] - x) * rise, a[1] + (upper[1] - a[1]) * rise, z], upper };
    });
    if (continuousSide) {
      // One painted side around both wheel openings, with no seams when the sun falls across it.
      faces.push({ points: [upperA, ...profile.map(p => p.lower), upperB], color: paint });
      return;
    }
    for (let i = 1; i < profile.length; i++) {
      const left = profile[i - 1], right = profile[i];
      faces.push({ points: [left.lower, right.lower, right.upper, left.upper], color: paint });
    }
  });
}

// Build the windows into the cab panels. The painted pillars and sill then keep
// their width as a working vehicle turns from a front view into a side view.
function quayCab(faces, kind, type, base, shoulder, roof, paint) {
  for (let i = 0; i < base.length; i++) {
    const next = (i + 1) % base.length;
    const wall = { points: [base[i], base[next], shoulder[next], shoulder[i]], color: paint };
    faces.push(wall);
    if (i % 2 === 0) continue;
    const panel = (along, rise) => base[i].map((value, axis) => {
      const lower = value + along * (base[next][axis] - value);
      const upper = shoulder[i][axis] + along * (shoulder[next][axis] - shoulder[i][axis]);
      return lower + (upper - lower) * rise;
    });
    const side = i === 1 || i === 5;
    let [left, right] = side ? type.glass : [.085, .915];
    if (i === 5) [left, right] = [1 - right, 1 - left];
    const sill = side ? .27 : i === 7 && kind === "van" ? .44 : .11;
    const lintel = .90;
    wall.pane = [panel(left, sill), panel(right, sill), panel(right, lintel), panel(left, lintel)];
  }
  hull(faces, shoulder, roof, [paint], paint);
}

function quayBed(faces, back, front, width, deck, paint) {
  const outer = section(back, front, width * .455, deck + .16, .08);
  const inner = section(back + .10, front - .08, width * .402, deck + .16, .05);
  const floor = inner.map(([x, y]) => [x, y, deck + .01]);
  const outerBase = outer.map(([x, y]) => [x, y, deck]);
  hull(faces, outerBase, outer, [paint], null);
  const liner = [99, 100, 90];
  for (let i = 0; i < outer.length; i++) {
    const next = (i + 1) % outer.length;
    faces.push({ points: [outer[i], outer[next], inner[next], inner[i]], color: paint });
    faces.push({ points: [floor[next], floor[i], inner[i], inner[next]], color: liner });
  }
  faces.push({ points: floor, color: liner });
}

function buildModel(kind, widthRatio, finish) {
  const type = vehicleTypes[kind];
  const { length, belt, roof, bevel, cabin } = type;
  const city = finish !== null;
  const paint = city ? cityPaint[finish] : type.paint;
  const rubber = city ? [64, 65, 61] : [53, 55, 53];
  const width = type.width * widthRatio;
  const radius = kind === "tug" ? .24 : .32;
  const half = length / 2;
  const faces = [];
  const contact = [];
  const axles = [-.3 * length, .3 * length];
  for (const x of axles) {
    for (const side of [-1, 1]) {
      const outer = side * (width * .47 + .05);
      contact.push([x, outer - .09 * side, 0]);
      wheel(faces, x, outer, radius, side, rubber);
    }
  }
  hull(faces, section(-half + .30, half - .30, width * .39, radius * .46, bevel),
    section(-half + .17, half - .17, width * .45, radius * .83, bevel), [[66, 69, 66]]);
  for (const face of faces) face.undercarriage = true;
  const base = section(-half + .12, half - .12, width * .47, radius * .76, bevel + .04);
  const beltLine = section(-half, half, width / 2, belt, bevel);
  bodyPanels(faces, base, beltLine, paint, axles, radius, !city);

  const glass = city ? [98, 107, 106] : [87, 102, 106];
  const [back, front, roofBack, roofFront] = cabin;
  const cabinBase = section(back, front, width * .45, belt + .015, .065);
  const cabinTop = section(roofBack, roofFront, width * (city ? .386 : .357), roof, city ? .08 : .14);
  if (city) {
    hull(faces, cabinBase, cabinTop, [glass, paint, glass, glass, glass, paint, glass, glass], paint);
    for (const index of [1, 5]) {
      const next = index + 1;
      const [open, close] = index === 1 ? type.glass : type.glass.map(value => 1 - value).reverse();
      const pane = (fraction, height) => cabinBase[index].map((value, axis) => {
        const lower = value + (cabinBase[next][axis] - value) * fraction;
        const upper = cabinTop[index][axis] + (cabinTop[next][axis] - cabinTop[index][axis]) * fraction;
        return lower + (upper - lower) * height + (axis === 1 ? (index === 1 ? -.015 : .015) : 0);
      });
      faces.push({ points: [pane(open, .46), pane(close, .46), pane(close, .85), pane(open, .85)], color: glass });
    }
  } else {
    const shoulder = section(roofBack - .07, roofFront + .08, width * .40, roof - .115, .105);
    quayCab(faces, kind, type, cabinBase, shoulder, cabinTop, paint);
  }
  if (kind === "truck" || kind === "tug") {
    if (city) {
      const bed = section(-half + .22, cabin[0] - .1, width * .38, belt + .017, .08);
      faces.push({ points: bed, color: [105, 106, 95] });
    } else {
      quayBed(faces, -half + .15, cabin[0] - .05, width, belt + .017, paint);
    }
  }
  for (const end of [-1, 1]) {
    for (const index of [-.35, .35]) {
      const x = (half - .035) * end;
      const y = width * index;
      const points = [[x, y - .115, belt * .73], [x, y + .115, belt * .73],
        [x, y + .115, belt * .91], [x, y - .115, belt * .91]];
      faces.push({ points: end > 0 ? points : points.reverse(), color: end > 0 ? [171, 175, 165] : [121, 83, 76] });
    }
  }
  // A body origin on the wheel plane keeps the vertical axis upright at every road heading.
  return { faces, contact, glass, paint, length, width, radius, silhouette: [...contact, ...base, ...beltLine, ...cabinTop] };
}

const meshes = new Map();
const rendered = new Map();
let heightBuffer;

// Elevation of the visible surface at each pixel, for projecting building shade over a turning cab.
function surfaceHeights(faces, roof) {
  if (!heightBuffer) {
    const buffer = document.createElement("canvas");
    buffer.width = buffer.height = frameSize;
    heightBuffer = buffer.getContext("2d", { willReadFrequently: true });
  }
  const ctx = heightBuffer;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, frameSize, frameSize);
  for (const { layers, normal: [nx, ny, nz], baseHeight } of faces) {
    const polygon = layers[0].points;
    const [x, y] = polygon[0];
    const denominator = units * (nz * groundPitch + ny * heightPitch);
    const dx = -nx * groundPitch / denominator, dy = -ny / denominator;
    const slope = dx * dx + dy * dy;
    if (slope > 1e-8) {
      const x0 = x - dx * baseHeight / slope, y0 = y - dy * baseHeight / slope;
      const gradient = ctx.createLinearGradient(x0, y0, x0 + dx * roof / slope, y0 + dy * roof / slope);
      gradient.addColorStop(0, "#000");
      gradient.addColorStop(1, "#fff");
      ctx.fillStyle = gradient;
    } else {
      const level = Math.round(baseHeight * 255 / roof);
      ctx.fillStyle = `rgb(${level} ${level} ${level})`;
    }
    fillPolygon(ctx, polygon);
  }
  const rgba = ctx.getImageData(0, 0, frameSize, frameSize).data;
  const heights = new Uint8Array(frameSize * frameSize);
  for (let i = 0; i < heights.length; i++) heights[i] = rgba[4 * i];
  return heights;
}

function fillPolygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fill();
}

function pavementLight() {
  const image = new Image();
  image.src = new URL("./alt/patrol-city-port.webp", import.meta.url).href;
  // Sample only the port strip. Half resolution suppresses gravel and single-pixel reflections.
  const columns = 160;
  const rows = 512;
  let sunlight;
  let quayLight;
  let pavement;
  image.decode().then(() => {
    const tile = document.createElement("canvas");
    tile.width = columns;
    tile.height = rows;
    const ctx = tile.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, columns * 2, image.naturalHeight, 0, 0, columns, rows);
    const { data } = ctx.getImageData(0, 0, columns, rows);
    pavement = data;
    sunlight = new Float32Array(columns * rows);
    for (let i = 0; i < sunlight.length; i++) {
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      const luma = .21 * r + .72 * g + .07 * b;
      // This photograph has warm sunlit paving and cool blue-grey open shade.
      sunlight[i] = Math.max(0, Math.min(1, .72 * (luma - 63) / 124 + .28 * (r - b + 9) / 68));
    }
    // Match the two paving materials in the port: warm concrete and blue-grey building shade.
    // A small kernel suppresses gravel while retaining the edge of the shadow from a shed.
    quayLight = new Float32Array(sunlight);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const i = y * columns + x;
        const mean = (4 * sunlight[i] + sunlight[i - columns] + sunlight[i + columns] +
          sunlight[i - 1] + sunlight[i + 1]) / 8;
        const exposure = Math.max(0, Math.min(1, (mean - .14) / .58));
        quayLight[i] = exposure * exposure * (3 - 2 * exposure);
      }
    }
  }).catch(() => {});

  const columnAt = u => Math.max(0, Math.min(columns - 1.001, u * 1536 / (1.88 * 2) - .5));
  const rowAt = v => Math.max(0, Math.min(rows - 1.001, (v + .18) * rows / 1.18 - .5));

  function lightAt(u, v, quay = false) {
    const field = quay ? quayLight : sunlight;
    if (!field) return .65;
    const x = columnAt(u), y = rowAt(v);
    const col = Math.floor(x), row = Math.floor(y);
    const i = row * columns + col;
    const fx = x - col, fy = y - row;
    const upper = field[i] * (1 - fx) + field[i + 1] * fx;
    const lower = field[i + columns] * (1 - fx) + field[i + columns + 1] * fx;
    return upper * (1 - fy) + lower * fy;
  }

  function reflectedColor(u, v) {
    if (!pavement) return [0, 0, 0];
    const x = Math.max(2, Math.min(columns - 3, Math.round(columnAt(u))));
    const y = Math.max(2, Math.min(rows - 3, Math.round(rowAt(v))));
    const center = 4 * (y * columns + x);
    const upper = center - 8 * columns, lower = center + 8 * columns;
    const [r, g, b] = [0, 1, 2].map(channel => (2 * pavement[center + channel] +
      pavement[center - 8 + channel] + pavement[center + 8 + channel] +
      pavement[upper + channel] + pavement[lower + channel]) / 6);
    // Carry the pavement's color into the paint without copying its brightness or texture.
    const neutral = .21 * r + .72 * g + .07 * b;
    return [r, g, b].map(channel => Math.round(Math.max(-9, Math.min(9, (channel - neutral) * .32))));
  }

  return { lightAt, reflectedColor };
}

// Outline of the vehicle after its wheels, body and roof have been projected onto the road.
function shadowOutline(points) {
  const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function boundary(vertices) {
    const chain = [];
    for (const point of vertices) {
      while (chain.length >= 2) {
        const a = chain[chain.length - 2], b = chain[chain.length - 1];
        const turn = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
        if (turn > 0) break;
        chain.pop();
      }
      chain.push(point);
    }
    return chain.slice(0, -1);
  }
  return [...boundary(sorted), ...boundary(sorted.reverse())];
}

function renderHeading(kind, heading, widthRatio, finish, steering = 0) {
  const city = finish !== null;
  const meshKey = [kind, widthRatio, finish].join(":");
  const cacheKey = meshKey + ":" + heading + ":" + steering;
  if (rendered.has(cacheKey)) return rendered.get(cacheKey);
  if (!meshes.has(meshKey)) meshes.set(meshKey, buildModel(kind, widthRatio, finish));
  const model = meshes.get(meshKey);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = frameSize;
  const ctx = canvas.getContext("2d");
  const yaw = heading * 2 * Math.PI / headings;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const world = ([x, y, z]) => [x * cos - y * sin, x * sin + y * cos, z];
  const wheelCos = Math.cos(steering * Math.PI / 180), wheelSin = Math.sin(steering * Math.PI / 180);
  const camera = ([x, y, z]) => [groundOrigin[0] + x * units,
    groundOrigin[1] + (y * groundPitch - z * heightPitch) * units];

  // Paint ambient occlusion on the wheel plane using vehicle dimensions in metres.
  function groundShade([x, y], rx, ry, opacity) {
    ctx.save();
    ctx.transform(units * cos, units * groundPitch * sin, -units * sin, units * groundPitch * cos, ...groundOrigin);
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, `rgba(39, 44, 48, ${opacity})`);
    shade.addColorStop(.48, `rgba(39, 44, 48, ${opacity * .56})`);
    shade.addColorStop(1, "rgba(39, 44, 48, 0)");
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  groundShade([0, 0], model.length * .53, model.width * .63, .38);
  for (const point of model.contact) groundShade(point, model.radius * .82, .19, .66);

  // A single joined shadow extends from the tyre contacts towards the right of the photo.
  // The higher points on the vehicle project further from the wheels.
  const cast = document.createElement("canvas");
  cast.width = cast.height = frameSize;
  const shade = cast.getContext("2d");
  const outline = shadowOutline(model.silhouette.map(vertex => {
    const [x, y, z] = world(vertex);
    // Match the throw of the parked lorries' shadows in the loading yard.
    return camera([x + z * (city ? .58 : .86), y + z * (city ? .22 : .38), 0]);
  }));
  const outerX = Math.max(...outline.map(p => p[0]));
  const falloff = shade.createLinearGradient(outerX - units * .72, 0, outerX + 1, 0);
  falloff.addColorStop(0, "rgba(40, 47, 51, .76)");
  falloff.addColorStop(1, "rgba(40, 47, 51, .32)");
  shade.filter = "blur(1.8px)";
  shade.fillStyle = falloff;
  shade.beginPath();
  shade.moveTo(...outline[0]);
  for (const point of outline.slice(1)) shade.lineTo(...point);
  shade.closePath();
  shade.fill();

  const visible = model.faces.flatMap(({ points, color, pane, undercarriage = false, steeringPivot }) => {
    const coordinates = steering && steeringPivot ? points.map(([x, y, z]) => {
      const [px, py] = steeringPivot;
      return world([px + (x - px) * wheelCos - (y - py) * wheelSin,
        py + (x - px) * wheelSin + (y - py) * wheelCos, z]);
    }) : points.map(world);
    const [a, b, c] = coordinates;
    const [u, v] = [b, c].map(p => p.map((component, axis) => component - a[axis]));
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (normal[1] * heightPitch + normal[2] * groundPitch <= .0001) return [];
    const scale = Math.hypot(...normal);
    const sunlight = city ? (-.49 * normal[0] - .19 * normal[1] + .85 * normal[2]) / scale :
      (-.63 * normal[0] - .28 * normal[1] + .73 * normal[2]) / scale;
    const luminance = city ? .81 + .17 * Math.max(0, sunlight) : .76 + .25 * Math.max(0, sunlight);
    const depth = coordinates.reduce((sum, [, y, z]) => sum + y * heightPitch + z * groundPitch, 0) / coordinates.length;
    const projected = coordinates.map(camera);
    const surface = (base, polygon) => {
      const tint = (gain, bias = 0) => `rgb(${base.map(value => Math.round(value * luminance * gain + bias)).join(" ")})`;
      const glass = base === model.glass;
      if (!glass && (base !== model.paint || (city && normal[2] / scale <= .95))) return tint(1);
      const ys = polygon.map(point => point[1]);
      const fill = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys) + .1);
      // Sky reflected in the glass, warm diffuse paint, and a shaded lower sill.
      fill.addColorStop(0, tint(glass ? 1.09 : 1.015, glass ? 3 : 0));
      fill.addColorStop(1, tint(glass ? .94 : normal[2] / scale > .95 ? .98 : .94));
      return fill;
    };
    const layers = [{ points: projected, color: surface(color, projected) }];
    if (pane) {
      const glass = pane.map(world).map(camera);
      layers.push({ points: glass, color: surface(model.glass, glass) });
    }
    return [{ layers, normal, baseHeight: a[2], depth, undercarriage }];
  // Wheels may show through an arch, but can never pass through the painted hood.
  }).sort((a, b) => b.undercarriage - a.undercarriage || a.depth - b.depth);

  for (const face of visible) {
    for (const layer of face.layers) {
      ctx.fillStyle = layer.color;
      fillPolygon(ctx, layer.points);
    }
  }
  const sprite = { body: canvas, cast, heights: city ? null : surfaceHeights(visible, vehicleTypes[kind].roof) };
  // Keep the shared sprite cache bounded even if vehicles use every heading and finish.
  if (rendered.size >= 384) rendered.delete(rendered.keys().next().value);
  rendered.set(cacheKey, sprite);
  return sprite;
}

function axleStation(route, tangent, name) {
  const element = tangent.cloneNode(false);
  element.dataset.axleStation = name;
  element.append(document.createElement("i"));
  route.append(element);
  return element;
}

function quayPose(actor, groundX, groundY, vertical, sceneScale, tangentYaw) {
  const a = actor.previousPoint, b = actor.nextPoint;
  if (!a || !b || !actor.frontTip) return tangentYaw;
  const dx = b.left - a.left, dy = b.top - a.top;
  const chord = Math.hypot(dx, dy);
  if (chord < .15) return tangentYaw;

  const pitch = groundPitch * vertical;
  const yaw = Math.atan2(dy / pitch, dx) + (actor.reverse ? Math.PI : 0);
  const halfBase = vehicleTypes[actor.kind].length * .3 * units * actor.canvasBox.width / frameSize;
  const projected = halfBase * Math.hypot(Math.cos(yaw), Math.sin(yaw) * pitch) / sceneScale;
  const toA = Math.hypot(a.left - groundX, a.top - groundY), toB = Math.hypot(b.left - groundX, b.top - groundY);
  const symmetry = Math.min(toA, toB) / Math.max(toA, toB, .01);
  let span = projected;
  if (actor.axleSpan && symmetry > .8) {
    // A curved arc is longer than the chord between two rigid axles.
    const fitted = actor.axleSpan * 2 * halfBase / Math.hypot(dx, dy / pitch);
    span = Math.max(projected * .96, Math.min(projected * 1.35, fitted));
  }
  span = Math.round(span * 16) / 16;
  if (actor.axleSpan !== span) {
    actor.axleSpan = span;
    actor.route.style.setProperty("--axle-span", span + "px");
  }

  // At a covered end one station is clamped. Keep the centre at the doorway.
  const midX = (a.left + b.left) / 2 - groundX, midY = (a.top + b.top) / 2 - groundY;
  const clipped = 1 - Math.min(1, symmetry / .82);
  const along = (midX * dx + midY * dy) * clipped / (chord * chord);
  const shiftX = Math.round((midX - along * dx) / sceneScale * 32) / 32;
  const shiftY = Math.round((midY - along * dy) / sceneScale * 32) / 32;
  if (actor.shiftX !== shiftX || actor.shiftY !== shiftY) {
    actor.shiftX = shiftX;
    actor.shiftY = shiftY;
    actor.canvas.style.setProperty("--axle-mid-x", shiftX + "px");
    actor.canvas.style.setProperty("--axle-mid-y", shiftY + "px");
  }
  const front = actor.reverse ? a : b;
  const frontYaw = Math.atan2((actor.frontTip.top - front.top) / pitch, actor.frontTip.left - front.left) +
    (actor.reverse ? Math.PI : 0);
  const turn = Math.atan2(Math.sin(frontYaw - yaw), Math.cos(frontYaw - yaw));
  actor.steering = Math.round(Math.max(-32, Math.min(32, turn * 180 / Math.PI)) / 2) * 2;
  return yaw;
}

export function createTrafficModels(photo) {
  const actors = new Map();
  const { lightAt, reflectedColor } = pavementLight();
  let frame = 0;
  let lastFrame = 0;
  let cityCars = 0;

  function register(route, kind, widthRatio = 1) {
    const carrier = route.querySelector(".patrol-quay-vehicle, .patrol-dock-truck");
    const canvas = document.createElement("canvas");
    canvas.className = "patrol-traffic-model";
    canvas.width = canvas.height = frameSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const finish = route.classList.contains("patrol-city-car") ? cityCars++ % cityPaint.length : null;
    const tangent = route.querySelector(".patrol-quay-vehicle-shadow, .patrol-dock-tangent");
    if (!tangent) return;
    canvas.style.visibility = "hidden";
    carrier.append(canvas);
    route.dataset.uprightTraffic = kind;
    // Source row at which each vehicle was sized against its photographed lane or loading bay.
    const referenceRow = finish !== null ? 418 : { van: 510, truck: 835, tug: 361 }[kind];
    const previous = finish === null ? axleStation(route, tangent, "previous") : null;
    const next = finish === null ? axleStation(route, tangent, "next") : null;
    actors.set(route, { route, carrier, tangent, canvas, kind, finish, widthRatio, referenceRow, ctx, previous, next });
  }

  function shadeTint(light, [r, g, b]) {
    const sun = Math.max(0, Math.min(1, light));
    // Open shade picks up cool skylight; sunlit paint catches a little warm reflected light.
    const cool = 1 - sun;
    return `rgba(${Math.round(152 - 91 * cool + 3 * r)}, ${Math.round(142 - 71 * cool + 3 * g)}, ${Math.round(126 - 41 * cool + 3 * b)}, ${.14 + .39 * cool * cool})`;
  }

  const quayPixels = new WeakMap();

  function paintQuayVehicle(actor, x, y, bounds, heading) {
    // Anchor the light field to the same photo coordinates as the wheels. Reuse the frame at a stop.
    x = Math.round(x * 4096) / 4096;
    y = Math.round(y * 4096) / 4096;
    const spanX = Math.round(actor.canvasBox.width / bounds.width * 65536) / 65536;
    const spanY = Math.round(actor.canvasBox.height / bounds.height * 65536) / 65536;
    const exposure = lightAt(x, y, true);
    const [r, g, b] = reflectedColor(x, y);
    const tint = `${r}/${g}/${b}`;
    if (actor.heading === heading && actor.drawnSteering === actor.steering && actor.lightX === x &&
        actor.lightY === y && actor.spanX === spanX && actor.spanY === spanY && actor.exposure === exposure && actor.tint === tint) return;
    Object.assign(actor, { heading, drawnSteering: actor.steering, lightX: x, lightY: y, spanX, spanY, exposure, tint });

    const sprite = renderHeading(actor.kind, heading, actor.widthRatio, actor.finish, actor.steering);
    let pixels = quayPixels.get(sprite);
    if (!pixels) {
      const rgba = layer => layer.getContext("2d").getImageData(0, 0, frameSize, frameSize).data;
      pixels = { body: rgba(sprite.body), cast: rgba(sprite.cast), heights: sprite.heights };
      quayPixels.set(sprite, pixels);
    }
    const frame = actor.litFrame ??= actor.ctx.createImageData(frameSize, frameSize);
    const { body, cast, heights } = pixels;
    const roof = vehicleTypes[actor.kind].roof;
    const stepX = spanX / frameSize, stepY = spanY / frameSize;
    for (let row = 0, i = 0; row < frameSize; row++) {
      const groundY = y + (row + .5 - groundOrigin[1]) * stepY;
      for (let col = 0; col < frameSize; col++, i += 4) {
        if (!body[i + 3] && !cast[i + 3]) {
          frame.data[i + 3] = 0;
          continue;
        }
        const groundX = x + (col + .5 - groundOrigin[0]) * stepX;
        // Follow the sun ray from each visible surface down to its patch of pavement.
        const height = heights[i >> 2] * roof / 255;
        const sun = lightAt(groundX + height * units * .86 * stepX,
          groundY + height * units * (heightPitch + .38 * groundPitch) * stepY, true);
        const cover = body[i + 3] / 255;
        // Only sunlit pavement receives a cast shadow. Contact shading is already in the body layer.
        const shadow = cast[i + 3] / 255 * .48 * lightAt(groundX, groundY, true) * (1 - cover);
        const alpha = cover + shadow;
        if (alpha > 0) {
          // Keep the contrasts of tyres, glass and body panels within the cool ambient light.
          frame.data[i] = ((body[i] * (.66 + .31 * sun) + r) * cover + cast[i] * shadow) / alpha;
          frame.data[i + 1] = ((body[i + 1] * (.71 + .27 * sun) + g) * cover + cast[i + 1] * shadow) / alpha;
          frame.data[i + 2] = ((body[i + 2] * (.78 + .19 * sun) + b) * cover + cast[i + 2] * shadow) / alpha;
        }
        frame.data[i + 3] = 255 * alpha;
      }
    }
    actor.ctx.putImageData(frame, 0, 0);
  }

  function paintVehicle(actor, x, y, bounds, heading) {
    if (actor.finish === null) {
      paintQuayVehicle(actor, x, y, bounds, heading);
      return;
    }
    // Road shadows pass over the bonnet, cabin and tail at the positions seen in the photo.
    const u = actor.canvasBox.width * .25 / bounds.width;
    const v = actor.canvasBox.height * .25 / bounds.height;
    const left = lightAt(x - u, y), right = lightAt(x + u, y);
    const top = lightAt(x, y - v), bottom = lightAt(x, y + v);
    const sun = Math.round((left + right + top + bottom + 2 * lightAt(x, y)) / 6 * 48) / 48;
    const dx = Math.round((right - left) * 24) / 24;
    const dy = Math.round((bottom - top) * 24) / 24;
    const color = reflectedColor(x, y);
    const tint = color.join("/");
    if (heading === actor.heading && sun === actor.sun && dx === actor.dx && dy === actor.dy && tint === actor.tint) return;
    Object.assign(actor, { heading, sun, dx, dy, tint });
    const { ctx } = actor;
    const sprite = renderHeading(actor.kind, heading, actor.widthRatio, actor.finish);
    ctx.clearRect(0, 0, frameSize, frameSize);
    ctx.drawImage(sprite.body, 0, 0);

    ctx.globalCompositeOperation = "source-atop";
    const span = Math.hypot(dx, dy);
    if (span > .04) {
      const radius = frameSize * .25 / span;
      const [cx, cy] = groundOrigin;
      const gradient = ctx.createLinearGradient(cx - dx * radius, cy - dy * radius,
        cx + dx * radius, cy + dy * radius);
      gradient.addColorStop(0, shadeTint(sun - span / 2, color));
      gradient.addColorStop(1, shadeTint(sun + span / 2, color));
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = shadeTint(sun, color);
    }
    ctx.fillRect(0, 0, frameSize, frameSize);
    ctx.globalCompositeOperation = "destination-over";
    ctx.globalAlpha = .11 + .37 * sun;
    ctx.drawImage(sprite.cast, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function paint(time) {
    frame = requestAnimationFrame(paint);
    if (time - lastFrame < 32) return;
    lastFrame = time;
    render();
  }

  function render() {
    const bounds = photo.getBoundingClientRect();
    const sceneScale = bounds.width / photo.clientWidth;
    // Read all road positions together before applying any new perspective transforms.
    for (const actor of actors.values()) {
      actor.box = actor.carrier.getBoundingClientRect();
      actor.ahead = actor.tangent.getClientRects()[0];
      actor.canvasBox = actor.canvas.getBoundingClientRect();
      actor.reverse = actor.route.dataset.direction === "south" || actor.route.dataset.quayDirection === "return";
      if (actor.previous) {
        actor.previousPoint = actor.previous.getClientRects()[0];
        actor.nextPoint = actor.next.getClientRects()[0];
        const front = actor.reverse ? actor.previous : actor.next;
        actor.frontTip = front.firstElementChild.getClientRects()[0];
      }
    }
    for (const actor of actors.values()) {
      const { box, ahead } = actor;
      if (!box.width || !ahead || box.right < -20 || box.left > innerWidth + 20 ||
          box.bottom < -20 || box.top > innerHeight + 20) continue;
      const groundX = box.left + box.width / 2;
      const groundY = box.top + box.height * .56;
      const x = (groundX - bounds.left) / bounds.width;
      const y = (groundY - bounds.top) / bounds.height;
      const sourceRow = (y + .18) * 1024 / 1.18;
      // The coastal photo is stretched horizontally. Match its foreshortening at the wheels.
      const vertical = Math.round(Math.max(.77, Math.min(.98, .74 + (sourceRow - 168) / 3600)) * 100) / 100;
      if (vertical !== actor.vertical) {
        actor.vertical = vertical;
        actor.canvas.style.setProperty("--traffic-vertical-scale", vertical);
      }
      const perspective = (sourceRow - 168) / (actor.referenceRow - 168);
      const depth = Math.round(Math.max(.11, Math.min(1.32, perspective)) * 100) / 100;
      if (depth !== actor.depth) {
        actor.depth = depth;
        actor.canvas.style.setProperty("--traffic-depth", depth);
      }
      const tangentYaw = Math.atan2((ahead.top - groundY) / (groundPitch * vertical), ahead.left - groundX) +
        (actor.reverse ? Math.PI : 0);
      const yaw = actor.previous ? quayPose(actor, groundX, groundY, vertical, sceneScale, tangentYaw) : tangentYaw;
      const steps = actor.previous ? 360 : headings;
      const step = (Math.round(yaw * steps / (2 * Math.PI)) + steps) % steps;
      const heading = step * headings / steps;
      paintVehicle(actor, x + (actor.shiftX || 0) * sceneScale / bounds.width,
        y + (actor.shiftY || 0) * sceneScale / bounds.height, bounds, heading);
      if (actor.canvas.style.visibility) actor.canvas.style.removeProperty("visibility");
    }
  }

  return {
    register,
    render,
    remove: route => actors.delete(route),
    setActive(active) {
      if (active && !frame) frame = requestAnimationFrame(paint);
      if (!active && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
  };
}
