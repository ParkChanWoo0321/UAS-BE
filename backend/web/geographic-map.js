// Spherical coordinates from worlds/sea_mission.sdf. Match PX4's reference
// radius when converting local metres into a north-up Web Mercator basemap.
const originLatitude = 37.412173071650805 * Math.PI / 180;
const originLongitude = -121.998878727967;
const origin = [(originLongitude + 180) / 360, (1 - Math.asinh(Math.tan(originLatitude)) / Math.PI) / 2];
const metresPerWorld = 2 * Math.PI * 6_371_000 * Math.cos(originLatitude);
const base = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile";
const assetFolder = new URL("./basemap/", import.meta.url);
const frameDelay = 110;
const tileLimit = 192;

const local = [];
const tiles = new Map();
const views = new Map();
let loadingAtlas = false;
let atlasManifestPending = true;
let repaintFrame = 0;
let imageryRevision = 0;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const formatMapPoint = ([east, north]) => [origin[0] + east / metresPerWorld, origin[1] - north / metresPerWorld];

export function boundMapCenter([east, north], halfHeight, scale) {
  const margin = halfHeight / scale;
  const south = (origin[1] - 1) * metresPerWorld + margin;
  const top = origin[1] * metresPerWorld - margin;
  return [east, south <= top ? clamp(north, south, top) : (south + top) / 2];
}

function repaintVisible() {
  imageryRevision++;
  if (repaintFrame) return;
  repaintFrame = requestAnimationFrame(() => {
    repaintFrame = 0;
    for (const [canvas, view] of views) {
      if (canvas.clientWidth && canvas.clientHeight) view.redraw();
    }
  });
}

function picture(url, ready, failed, external = false) {
  const image = new Image();
  image.decoding = "async";
  if (external) {
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
  }
  image.onload = ready;
  image.onerror = failed;
  image.src = url;
  return image;
}

function loadLocalAtlas() {
  if (loadingAtlas) return;
  loadingAtlas = true;
  fetch(new URL("coverage.json", assetFolder))
    .then(response => {
      if (!response.ok) throw new Error("Local basemap unavailable");
      return response.json();
    })
    .then(entries => {
      for (const entry of entries) {
        const fraction = 1 / 2 ** entry.zoom;
        const layer = {
          x: entry.x * fraction, y: entry.y * fraction,
          width: entry.columns * fraction, height: entry.rows * fraction, ready: false, failed: false,
        };
        layer.image = picture(new URL(entry.asset, assetFolder), () => {
          layer.ready = true;
          repaintVisible();
        }, () => {
          layer.failed = true;
          repaintVisible();
        });
        local.push(layer);
      }
    })
    .catch(() => {}) // The public tile service can still load if a local asset is missing.
    .finally(() => {
      atlasManifestPending = false;
      repaintVisible();
    });
}

function getTiles(plot, bounds) {
  const target = Math.log2(metresPerWorld * plot.scale / 256);
  const z = clamp(Math.round(target), 0, 16);
  if (!Number.isFinite(target) || bounds.east - bounds.west > 4
    || bounds.north >= 1 || bounds.south <= 0) return [];
  const count = 2 ** z;
  const startX = Math.floor(bounds.west * count);
  const endX = Math.ceil(bounds.east * count);
  const startY = clamp(Math.floor(bounds.north * count), 0, count);
  const endY = clamp(Math.ceil(bounds.south * count), 0, count);
  const result = [];
  for (let x = startX; x < endX; x++) {
    const wrappedX = ((x % count) + count) % count;
    for (let y = startY; y < endY; y++) {
      result.push({ key: z + "/" + y + "/" + wrappedX, x: x / count, y: y / count, size: 1 / count });
    }
  }
  return result;
}

function queueTiles(view, visible) {
  const key = visible.map(tile => tile.key).join(",");
  if (key === view.key) return;
  view.key = key;
  clearTimeout(view.timer);
  view.timer = setTimeout(() => {
    for (const tile of visible) {
      if (tiles.has(tile.key)) continue;
      if (tiles.size >= tileLimit) tiles.delete(tiles.keys().next().value);
      const record = { ready: false, failed: false };
      record.image = picture(base + "/" + tile.key + "?blankTile=false", () => {
        record.ready = true;
        repaintVisible();
      }, () => {
        record.failed = true;
        repaintVisible();
      }, true);
      tiles.set(tile.key, record);
    }
  }, frameDelay);
}

function visibleWraps(layer, bounds) {
  if (layer.y >= bounds.south || layer.y + layer.height <= bounds.north) return null;
  const first = Math.floor(bounds.west - layer.x - layer.width) + 1;
  const end = Math.ceil(bounds.east - layer.x);
  return end > first && end - first <= 6 ? [first, end] : null;
}

function drawLayer(ctx, layer, [first, end]) {
  for (let wrap = first; wrap < end; wrap++) {
    ctx.drawImage(layer.image, layer.x + wrap, layer.y, layer.width, layer.height);
  }
}

function showImageryStatus(element, available, waiting) {
  if (!element) return;
  const loading = String(!available && waiting);
  if (element.dataset.imageryLoading !== loading) element.dataset.imageryLoading = loading;
  const message = available ? "" : waiting ? "항공 사진을 불러오는 중" : "항공 사진을 불러오지 못했습니다 · 좌표 격자 표시 중";
  if (element.textContent !== message) element.textContent = message;
}

function paintImagery(ctx, view, plot, width, height, [homeX, homeY]) {
  const [west, north] = formatMapPoint(plot.unmap([0, 0]));
  const [east, south] = formatMapPoint(plot.unmap([width, height]));
  const bounds = { west, north, east, south };
  if (![west, north, east, south].every(Number.isFinite) || Math.abs(west) > 1e6 || Math.abs(east) > 1e6) {
    queueTiles(view, []);
    return { available: false, waiting: false };
  }
  const visible = getTiles(plot, bounds);
  queueTiles(view, visible);

  const scale = metresPerWorld * plot.scale;
  ctx.save();
  ctx.transform(scale, 0, 0, scale, homeX - origin[0] * scale, homeY - origin[1] * scale);
  let available = false;
  let waiting = atlasManifestPending;
  for (const layer of local) {
    const wraps = visibleWraps(layer, bounds);
    if (!wraps) continue;
    if (layer.ready) {
      available = true;
      drawLayer(ctx, layer, wraps);
    } else if (!layer.failed) waiting = true;
  }
  for (const tile of visible) {
    const loaded = tiles.get(tile.key);
    if (loaded?.ready) {
      available = true;
      const size = tile.size + .25 / scale;
      ctx.drawImage(loaded.image, tile.x, tile.y, size, size);
    } else if (!loaded?.failed) waiting = true;
  }
  ctx.restore();
  ctx.fillStyle = "#12283b46";
  ctx.fillRect(0, 0, width, height);
  return { available, waiting };
}

export function drawGeographicMap(ctx, canvas, plot, { width, height, ratio, home, redraw, imageryStatus }) {
  loadLocalAtlas();
  let view = views.get(canvas);
  if (!view) {
    view = { key: null, timer: 0 };
    views.set(canvas, view);
  }
  view.redraw = redraw;

  const key = [width, height, canvas.width, canvas.height, ratio, plot.scale, ...home, imageryRevision].join(",");
  let status;
  if (view.previousFrame === key) {
    // Rasterize only when the map has stopped moving. Pans and follow mode draw directly.
    if (view.rasterFrame !== key) {
      view.raster ??= document.createElement("canvas");
      if (view.raster.width !== canvas.width) view.raster.width = canvas.width;
      if (view.raster.height !== canvas.height) view.raster.height = canvas.height;
      const raster = view.raster.getContext("2d");
      raster.setTransform(ratio, 0, 0, ratio, 0, 0);
      raster.clearRect(0, 0, width, height);
      view.rasterStatus = paintImagery(raster, view, plot, width, height, home);
      view.rasterFrame = key;
    }
    ctx.drawImage(view.raster, 0, 0, canvas.width / ratio, canvas.height / ratio);
    status = view.rasterStatus;
  } else {
    status = paintImagery(ctx, view, plot, width, height, home);
    view.previousFrame = key;
  }
  showImageryStatus(imageryStatus, status.available, status.waiting);
}
