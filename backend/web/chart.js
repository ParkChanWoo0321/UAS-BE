import { boundMapCenter, drawGeographicMap } from "./geographic-map.js?v=alt-live-motion";
const ui = '"Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", sans-serif';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const tracks = new WeakMap();
const liveViews = new WeakMap();
const flightMargin = 150;

function screenAxes([east, north]) {
  return [east, -north];
}

function trackGeometry(track) {
  const last = track.at(-1);
  const cached = tracks.get(track);
  if (cached?.length === track.length && cached.last === last) return cached;

  const path = new Path2D();
  let left = 0, right = 0, top = 0, bottom = 0;
  for (let index = 0; index < track.length; index++) {
    const [east, north] = track[index];
    const x = east, y = -north;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    if (index === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  const geometry = { path, last, length: track.length, left, right, top, bottom };
  tracks.set(track, geometry);
  return geometry;
}

function projection(width, height, target, track, camera, frame, capture) {
  let { left, right, top, bottom } = track;
  for (const point of [target, capture]) {
    if (!point) continue;
    const [x, y] = screenAxes(point);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const edge = width < 450 ? 22 : 36;
  const topMargin = Math.min(145, height / 3);
  const bottomMargin = Math.min(68, height / 5);
  const view = frame ?? { left: edge, right: width - edge, top: topMargin, bottom: height - bottomMargin };
  const fitScale = Math.min(
    width * .58 / 1218,
    (view.right - view.left) / Math.max(1, right - left),
    (view.bottom - view.top) / Math.max(1, bottom - top),
  );
  const fitX = frame ? (view.left + view.right - (left + right) * fitScale) / 2
    : clamp(width * .182, view.left - left * fitScale, view.right - right * fitScale);
  const fitY = clamp(height * .76, view.top - top * fitScale, view.bottom - bottom * fitScale);
  const center = [width / 2, height / 2];
  const scale = camera?.scale ?? fitScale;
  let originX = fitX;
  let originY = fitY;
  if (camera) {
    const [x, y] = screenAxes(boundMapCenter(camera.center, center[1], scale));
    originX = center[0] - x * scale;
    originY = center[1] - y * scale;
  }
  const reference = camera?.reference ?? { scale: fitScale / width, x: fitX / width, y: fitY / height };
  const baseScale = reference.scale * width;
  const gridZoom = clamp(scale / baseScale, 1 / 3, 8);
  const gridX = originX - center[0] - (reference.x * width - center[0]) * gridZoom;
  const gridY = originY - center[1] - (reference.y * height - center[1]) * gridZoom;
  return {
    center, scale, baseScale, reference, gridZoom, gridX, gridY,
    map(point) {
      const [x, y] = screenAxes(point);
      return [originX + x * scale, originY + y * scale];
    },
    unmap([x, y]) {
      return screenAxes([(x - originX) / scale, (y - originY) / scale]);
    },
  };
}

function plotProjection(canvas, width, height, target, route, { camera, capture, current, layout, liveRun }) {
  if (liveRun == null) {
    liveViews.delete(canvas);
    return projection(width, height, target, route, camera, layout?.frame, capture);
  }

  let saved = liveViews.get(canvas);
  const runChanged = saved?.run !== liveRun;
  const resized = saved?.width !== width || saved?.height !== height;
  const location = current && saved?.plot.map(current);
  const outside = !camera && location && (location[0] < 14 || location[0] > width - 14
    || location[1] < 14 || location[1] > height - 14);
  if (runChanged || resized || outside) {
    const [goalX, goalY] = screenAxes(target ?? [0, 0]);
    const [aircraftX, aircraftY] = screenAxes(current ?? [0, 0]);
    const previous = runChanged ? null : saved.bounds;
    const bounds = {
      left: Math.min(previous?.left ?? 0, Math.min(route.left, goalX, aircraftX) - flightMargin),
      right: Math.max(previous?.right ?? 0, Math.max(route.right, goalX, aircraftX) + flightMargin),
      top: Math.min(previous?.top ?? 0, Math.min(route.top, goalY, aircraftY) - flightMargin),
      bottom: Math.max(previous?.bottom ?? 0, Math.max(route.bottom, goalY, aircraftY) + flightMargin),
    };
    // A fixed fit keeps the map still as flight-status panels and route bounds change.
    const frame = runChanged || resized ? layout?.frame : saved.frame;
    saved = { run: liveRun, width, height, bounds, frame, plot: projection(width, height, target, bounds, null, frame) };
    liveViews.set(canvas, saved);
  }
  return camera ? projection(width, height, target, saved.bounds, camera, saved.frame) : saved.plot;
}

function line(ctx, points, color, width, dash = []) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash(dash);
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
  ctx.setLineDash([]);
}

function strokeTrack(ctx, path, home, scale) {
  ctx.save();
  ctx.translate(...home);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 5 / scale;
  ctx.strokeStyle = "#0f2339";
  ctx.stroke(path);
  ctx.lineWidth = 2.5 / scale;
  ctx.strokeStyle = "#83dfed";
  ctx.stroke(path);
  ctx.restore();
}

function grid(ctx, width, height, plot) {
  const stepX = clamp(58 * plot.gridZoom, 24, 175);
  const stepY = clamp(56 * plot.gridZoom, 24, 175);
  const offsetX = (2 * plot.gridZoom + (1 - plot.gridZoom) * plot.center[0] + plot.gridX) % stepX;
  const offsetY = (2 * plot.gridZoom + (1 - plot.gridZoom) * plot.center[1] + plot.gridY) % stepY;
  ctx.beginPath();
  for (let x = offsetX; x < width; x += stepX) {
    ctx.moveTo(x + .5, 0);
    ctx.lineTo(x + .5, height);
  }
  for (let y = offsetY; y < height; y += stepY) {
    ctx.moveTo(0, y + .5);
    ctx.lineTo(width, y + .5);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#c8dff333";
  ctx.stroke();
}

function marker(ctx, [x, y], radius, color, kind) {
  ctx.beginPath();
  if (kind === "target") {
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x, y + radius);
    ctx.lineTo(x - radius, y);
    ctx.closePath();
  } else if (kind === "home") {
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = "#101f31";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  if (kind === "home") {
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
  } else if (kind === "target") {
    ctx.moveTo(0, -5);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 5);
    ctx.lineTo(-5, 0);
  } else {
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5.5, 5);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function tag(ctx, width, height, occupied, point, name) {
  ctx.font = "500 11px " + ui;
  const size = Math.max(74, ctx.measureText(name).width + 18);
  const tagHeight = 25;
  const [px, py] = point;
  const gap = 4;
  const placements = [[16, 3], [16, -33], [-size - 16, 3], [-size - 16, -33]].map(([dx, dy]) => ({
    x: clamp(px + dx, 5, width - size - 5),
    y: clamp(py + dy, 5, height - tagHeight - 5),
    width: size, height: tagHeight,
  }));
  const box = placements.find(({ x, y }) => occupied.every((other) =>
    x + size + gap <= other.x || x >= other.x + other.width + gap
    || y + tagHeight + gap <= other.y || y >= other.y + other.height + gap)) ?? placements[0];
  occupied.push(box);
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, size, tagHeight, 5);
  ctx.fillStyle = "#101f31e6";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#c8ddf73b";
  ctx.stroke();
  ctx.fillStyle = "#e6edff";
  ctx.fillText(name, box.x + 9, box.y + 16);
}

export function drawFlightPlot(canvas, target, track, options = {}) {
  const { current, returning, stale, camera, segments, capture, area, imageryStatus, layout, redraw } = options;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (width < 100 || height < 80) return;
  const ratio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const route = trackGeometry(track);
  const plot = plotProjection(canvas, width, height, target, route, options);
  const { map } = plot;
  const home = map([0, 0]), goal = target ? map(target) : null;
  drawGeographicMap(ctx, canvas, plot, {
    width, height, ratio, home, imageryStatus,
    redraw: redraw ?? (() => drawFlightPlot(canvas, target, track, options)),
  });
  const position = current ? map(current) : null;
  const visible = point => point && point[0] >= 0 && point[0] <= width && point[1] >= 0 && point[1] <= height;
  const photoPoint = capture ? map(capture) : null;
  const occupied = [home, goal, position, photoPoint].filter(visible)
    .map(([x, y]) => ({ x: x - 15, y: y - 15, width: 30, height: 30 }));
  if (layout?.panels) occupied.push(...layout.panels);
  grid(ctx, width, height, plot);
  if (area) {
    const boundary = [
      [area.east_min, area.north_min], [area.east_max, area.north_min],
      [area.east_max, area.north_max], [area.east_min, area.north_max], [area.east_min, area.north_min],
    ];
    line(ctx, boundary.map(map), "#172f39", 4);
    line(ctx, boundary.map(map), "#b0eee0", 2, [7, 6]);
  }
  if (goal) {
    line(ctx, [home, goal], "#c3d8fb", 2, [5, 6]);
  }
  for (const segment of segments || [track]) {
    const geometry = segment === track ? route : trackGeometry(segment);
    if (geometry.length >= 2) strokeTrack(ctx, geometry.path, home, plot.scale);
    else if (segments && geometry.last) {
      const point = map(geometry.last);
      if (visible(point)) marker(ctx, point, 5, "#83dfed", "home");
    }
  }
  if (position && returning) {
    const route = [position, home];
    line(ctx, route, "#1f2b3e", 6);
    line(ctx, route, "#ffc18e", 3, [7, 6]);
  }

  if (visible(home)) {
    marker(ctx, home, 11, "#a5cffe", "home");
    tag(ctx, width, height, occupied, home, "출발점");
  }
  if (visible(goal)) {
    marker(ctx, goal, 13, "#ffc18e", "target");
    tag(ctx, width, height, occupied, goal, "목표점");
  }
  if (visible(position)) {
    marker(ctx, position, 14, stale ? "#ffc18e" : "#7ce5ed", stale ? "home" : "current");
    tag(ctx, width, height, occupied, position, stale ? "마지막 확인 위치" : "기체 위치");
  }
  if (visible(photoPoint)) {
    marker(ctx, photoPoint, 12, "#abe9b5", "home");
    tag(ctx, width, height, occupied, photoPoint, "촬영 위치");
  }
  return plot;
}
