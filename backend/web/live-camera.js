import { createCameraStabilizer, readCameraMetadata } from "./camera-stabilization.js?v=alt-patrol-detections";
import { createDetectionOverlay, detectionSample, matchingDetection } from "./camera-detections.js?v=alt-patrol-detections";

const MAX_FRAME_AGE_MS = 2500;
const FRAME_HEADER_SIZE = 12;
const RAW_FRAME_HEADER_SIZE = 20;
const RAW_FRAME_MAGIC = 0x414c5432;
const PRESENT_INTERVAL_MS = 1000 / 30;
const PLAYBACK_DELAY_MS = 120;
const MIN_PLAYBACK_AGE_MS = 75;
const MAX_PLAYBACK_AGE_MS = 240;
const CADENCE_WINDOW_MS = 900;
const MAX_PENDING_FRAMES = 4;
const MAX_READY_FRAMES = 6;
const MAX_CONCURRENT_DECODES = 2;
const MAX_CAMERA_WIDTH = 3840;
const DISPLAY_CAMERA_WIDTH = 1024;
const RELAY_PORT_OFFSET = 1000;
const MAX_DETECTION_SAMPLES = 20;

async function requestCameraStream(id, key, variant, signal) {
  const options = { signal, cache: "no-store" };
  const relay = new URL(window.location.origin);
  const port = Number(relay.port || 80) + RELAY_PORT_OFFSET;
  if (key && relay.protocol === "http:" && ["127.0.0.1", "localhost"].includes(relay.hostname) && port <= 65535) {
    relay.port = String(port);
    relay.pathname = "/camera/" + encodeURIComponent(key);
    for (const source of variant === "display" ? ["display", "full"] : ["full"]) {
      relay.search = source === "display" ? "?variant=display" : "";
      try {
        const response = await fetch(relay, options);
        if (response.ok) return response;
        await response.body?.cancel();
      } catch (error) {
        if (signal.aborted) throw error;
      }
    }
  }
  return fetch(`/api/runs/${id}/camera/stream`, options);
}

async function* readCameraFrames(body) {
  const reader = body.getReader();
  let chunk = new Uint8Array();
  let offset = 0;

  async function take(length) {
    const result = new Uint8Array(length);
    let written = 0;
    while (written < length) {
      if (offset === chunk.length) {
        const incoming = await reader.read();
        if (incoming.done) return null;
        chunk = incoming.value;
        offset = 0;
      }
      const count = Math.min(length - written, chunk.length - offset);
      result.set(chunk.subarray(offset, offset + count), written);
      offset += count;
      written += count;
    }
    return result;
  }

  try {
    for (let header; (header = await take(FRAME_HEADER_SIZE));) {
      const fields = new DataView(header.buffer);
      const size = fields.getUint32(8);
      if (size > 32 * 1024 * 1024) throw new Error("Camera frame exceeds maximum size");
      if (!size) continue;
      const data = await take(size);
      if (!data) return;
      yield { timestamp: Number(fields.getBigUint64(0)), data };
    }
  } finally {
    reader.releaseLock();
  }
}

function readRawFrame(data) {
  const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (header.byteLength < 4 || header.getUint32(0) !== RAW_FRAME_MAGIC) return undefined;
  if (header.byteLength < RAW_FRAME_HEADER_SIZE) return null;
  const width = header.getUint16(4), height = header.getUint16(6);
  const length = data.byteLength - RAW_FRAME_HEADER_SIZE;
  if (!width || !height || width > DISPLAY_CAMERA_WIDTH || height > DISPLAY_CAMERA_WIDTH
    || length !== width * height * 4) return null;
  const bytes = new Uint8ClampedArray(data.buffer, data.byteOffset + RAW_FRAME_HEADER_SIZE, length);
  const roll = header.getFloat32(8), pitch = header.getFloat32(12);
  return { pixels: new ImageData(bytes, width, height),
           pose: Number.isFinite(roll) && Number.isFinite(pitch) ? { roll, pitch } : null,
           sourceTime: header.getUint32(16) };
}

export function createFlightCamera(mission) {
  const byId = id => document.getElementById(id);
  const preview = byId("flight-camera-preview");
  const dialog = byId("flight-camera-dialog");
  const centerButton = byId("flight-camera-center");
  const viewer = byId("flight-camera-viewer");
  const screen = byId("flight-camera-screen");
  const image = byId("flight-camera-image");
  const stabilizer = createCameraStabilizer(image);
  const canvasContext = image.getContext("2d", { alpha: false });
  const status = byId("flight-camera-status");
  const overlay = createDetectionOverlay(byId("flight-camera-detections"), image);
  const allowMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
  let stream = null;
  let streamVariant = null;
  let activeRun = null;
  let cameraKey = null;
  let liveLabel = "실시간 · 임무 방향";
  let offset = [0, 0];
  let drag = null;
  let centerFrame = null;
  const pendingFrames = [];
  const sourceTimes = [];
  let decodesInFlight = 0;
  let lastPresented = 0;
  const readyFrames = [];
  let presentationFrame = null;
  let nextPresentation = null;
  let lastPresentationTime = -Infinity;
  let frameExpiry = null;
  let viewWidth = 0;
  let viewHeight = 0;
  let detectionStream = null;
  let visibleFrame = null;
  let visibleDetection = null;
  let detectionCount = 0;
  let detectionExpiry = null;
  const detectionSamples = [];
  new ResizeObserver(([entry]) => {
    viewWidth = entry.contentRect.width;
    viewHeight = entry.contentRect.height;
    paintDetections();
    sync();
  }).observe(screen);

  function displayPixels() {
    return Math.ceil((viewWidth || screen.clientWidth) * (window.devicePixelRatio || 1) * stabilizer.overscan);
  }

  function placeDialog(x, y) {
    const viewport = document.documentElement;
    const maxX = Math.max(0, (viewport.clientWidth - dialog.offsetWidth) / 2 - 12);
    const maxY = Math.max(0, (viewport.clientHeight - dialog.offsetHeight) / 2 - 12);
    offset = [Math.max(-maxX, Math.min(x, maxX)), Math.max(-maxY, Math.min(y, maxY))];
    dialog.style.setProperty("--flight-camera-x", offset[0] + "px");
    dialog.style.setProperty("--flight-camera-y", offset[1] + "px");
    const centered = String(offset[0] === 0 && offset[1] === 0);
    if (centerButton.getAttribute("aria-disabled") !== centered) centerButton.setAttribute("aria-disabled", centered);
  }

  function cancelCenter() {
    if (centerFrame !== null) cancelAnimationFrame(centerFrame);
    centerFrame = null;
  }

  centerButton.addEventListener("click", () => {
    if (centerButton.getAttribute("aria-disabled") === "true" || centerFrame !== null || !dialog.open) return;
    finishDrag();
    if (!allowMotion.matches) {
      placeDialog(0, 0);
      return;
    }

    const [x, y] = offset;
    const start = performance.now();
    function recenter(now) {
      const fraction = allowMotion.matches ? Math.max(0, Math.min(1, (now - start) / 180)) : 1;
      const remaining = (1 - fraction) ** 3;
      placeDialog(x * remaining, y * remaining);
      centerFrame = fraction < 1 ? requestAnimationFrame(recenter) : null;
    }
    centerFrame = requestAnimationFrame(recenter);
  });

  function finishDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    dialog.classList.remove("is-dragging");
    if (dialog.hasPointerCapture(id)) dialog.releasePointerCapture(id);
  }

  dialog.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" || !event.isPrimary || event.button !== 0
      || !event.target.closest(".flight-camera-toolbar, .flight-camera-viewer")
      || event.target.closest("button, a, input, select, textarea, [contenteditable]")) return;
    cancelCenter();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: offset, started: false };
    dialog.setPointerCapture(event.pointerId);
  });
  dialog.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (!drag.started && Math.hypot(x, y) < 4) return;
    drag.started = true;
    dialog.classList.add("is-dragging");
    placeDialog(drag.origin[0] + x, drag.origin[1] + y);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    dialog.addEventListener(type, event => { if (drag?.id === event.pointerId) finishDrag(); });
  }
  window.addEventListener("resize", () => {
    sync();
    if (!dialog.open) return;
    cancelCenter();
    finishDrag();
    placeDialog(...offset);
  });

  function clearFrameQueue() {
    pendingFrames.length = 0;
    sourceTimes.length = 0;
    if (presentationFrame !== null) cancelAnimationFrame(presentationFrame);
    presentationFrame = nextPresentation = null;
    lastPresentationTime = -Infinity;
    for (const frame of readyFrames) frame.bitmap?.close();
    readyFrames.length = 0;
  }

  function paintDetections() {
    const sample = visibleFrame ? matchingDetection(detectionSamples, visibleFrame) : null;
    detectionCount = overlay.paint(sample, viewWidth, viewHeight);
    if (sample !== visibleDetection) {
      visibleDetection = sample;
      clearTimeout(detectionExpiry);
      detectionExpiry = detectionCount ? setTimeout(() => {
        paintDetections();
        if (screen.dataset.live === "true") showStatus(liveLabel, true);
      }, Math.max(0, sample.expires - Date.now())) : null;
    }
  }

  function stopDetections() {
    detectionStream?.close();
    detectionStream = null;
    detectionSamples.length = 0;
    paintDetections();
  }

  function listenForDetections() {
    if (detectionStream) return;
    const connection = new EventSource(`/api/runs/${activeRun}/camera/detections`);
    detectionStream = connection;
    connection.addEventListener("message", event => {
      if (connection !== detectionStream) return;
      try {
        const sample = detectionSample(JSON.parse(event.data));
        if (!sample || sample.timestamp <= (detectionSamples.at(-1)?.timestamp ?? 0)) return;
        detectionSamples.push(sample);
        while (detectionSamples.length > 1 && (detectionSamples.length > MAX_DETECTION_SAMPLES
          || detectionSamples[0].expires <= Date.now())) detectionSamples.shift();
        paintDetections();
        if (screen.dataset.live === "true") showStatus(liveLabel, true);
      } catch {
        // Invalid observations should not interrupt the camera stream.
      }
    });
    connection.addEventListener("ended", () => {
      if (connection !== detectionStream) return;
      connection.close();
      detectionSamples.length = 0;
      paintDetections();
      if (screen.dataset.live === "true") showStatus(liveLabel, true);
    });
  }

  function showStatus(text, live = false) {
    const detecting = live && detectionCount > 0;
    if (detecting) text = `실시간 · 선박 ${detectionCount}척 감지`;
    if (screen.dataset.detecting !== String(detecting)) screen.dataset.detecting = String(detecting);
    if (status.textContent !== text) status.textContent = text;
    if (screen.dataset.live !== String(live)) screen.dataset.live = String(live);
    if (image.hidden === live) image.hidden = !live;
    if (!live) {
      clearTimeout(frameExpiry);
      frameExpiry = null;
      lastPresented = 0;
      visibleFrame = null;
      paintDetections();
      clearFrameQueue();
      delete image.dataset.frameTimestamp;
      stabilizer.reset();
    }
  }

  function frameIsFresh(timestamp) {
    const age = Date.now() - timestamp;
    return age >= 0 && age < MAX_FRAME_AGE_MS;
  }

  function schedulePresentation() {
    if (presentationFrame === null && readyFrames.length) {
      presentationFrame = requestAnimationFrame(presentFrames);
    }
  }

  function noteSourceTime(timestamp) {
    if (sourceTimes.length && timestamp - sourceTimes.at(-1) > MAX_PLAYBACK_AGE_MS) sourceTimes.length = 0;
    sourceTimes.push(timestamp);
    while (sourceTimes.length > 1 && timestamp - sourceTimes[0] > CADENCE_WINDOW_MS) sourceTimes.shift();
  }

  function presentFrames(now) {
    presentationFrame = null;
    if (!readyFrames.length) return;
    const wallTime = performance.timeOrigin + now;
    nextPresentation ??= now + Math.max(0, readyFrames[0].timestamp + PLAYBACK_DELAY_MS - wallTime);
    const average = sourceTimes.length >= 8
      ? (sourceTimes.at(-1) - sourceTimes[0]) / (sourceTimes.length - 1) : PRESENT_INTERVAL_MS;
    const period = Math.min(65, Math.max(PRESENT_INTERVAL_MS, average));
    if (now + 1 >= nextPresentation && now + 1 - lastPresentationTime >= period * .75
      && wallTime - readyFrames[0].timestamp >= MIN_PLAYBACK_AGE_MS) {
      // Trim one overdue picture at a time to avoid a large jump in the scene.
      if (readyFrames.length > 1 && wallTime - readyFrames[0].timestamp > MAX_PLAYBACK_AGE_MS) {
        readyFrames.shift().bitmap?.close();
      }
      if (renderFrame(readyFrames.shift())) {
        // A late paint does not move the ideal clock unless a whole slot was missed.
        nextPresentation += (Math.floor((now + 1 - nextPresentation) / period) + 1) * period;
        lastPresentationTime = now;
      }
    }
    schedulePresentation();
  }

  function renderFrame(frame) {
    const { bitmap, pixels } = frame;
    try {
      if (stream !== frame.connection || frame.timestamp <= lastPresented || !frameIsFresh(frame.timestamp)) return;
      const { width, height } = pixels ?? bitmap;
      if (image.width !== width || image.height !== height) {
        image.width = width;
        image.height = height;
      }
      if (pixels) canvasContext.putImageData(pixels, 0, 0);
      else canvasContext.drawImage(bitmap, 0, 0);
      stabilizer.present(frame.pose, frame.timestamp);
      lastPresented = frame.timestamp;
      visibleFrame = { timestamp: frame.timestamp, sourceTime: frame.sourceTime };
      paintDetections();
      image.dataset.frameTimestamp = String(frame.timestamp);
      showStatus(liveLabel, true);
      clearTimeout(frameExpiry);
      frameExpiry = setTimeout(() => showStatus("새 카메라 영상 대기 중"),
        frame.timestamp + MAX_FRAME_AGE_MS - Date.now());
      return true;
    } catch {
      // Keep the last frame if the new image could not be presented.
      return false;
    } finally {
      bitmap?.close();
    }
  }

  function queueReadyFrame(frame) {
    // JPEG decodes can finish after a newer frame. Keep the presentation queue ordered.
    const next = readyFrames.findIndex(ready => ready.timestamp > frame.timestamp);
    if (next < 0) readyFrames.push(frame);
    else readyFrames.splice(next, 0, frame);
    if (readyFrames.length > MAX_READY_FRAMES) readyFrames.shift().bitmap?.close();
    schedulePresentation();
  }

  async function decodeNextFrame() {
    if (decodesInFlight >= MAX_CONCURRENT_DECODES) return;
    while (pendingFrames.length && !frameIsFresh(pendingFrames[0].timestamp)) pendingFrames.shift();
    if (!pendingFrames.length) return;
    const frame = pendingFrames.shift();
    if (stream !== frame.connection) return;
    decodesInFlight++;
    let bitmap;
    try {
      // Decode for the visible pixel grid, with room for the stabilizer's edge crop.
      // The JPEG received from Gazebo stays at its source resolution.
      const pixels = displayPixels();
      const options = pixels > 0 ? { resizeWidth: Math.min(MAX_CAMERA_WIDTH, pixels), resizeQuality: "high" } : undefined;
      bitmap = await createImageBitmap(new Blob([frame.data], { type: "image/jpeg" }), options);
      if (stream !== frame.connection || frame.timestamp <= lastPresented || !frameIsFresh(frame.timestamp)
        || sourceTimes.at(-1) - frame.timestamp > MAX_PLAYBACK_AGE_MS) return;
      queueReadyFrame({ bitmap, timestamp: frame.timestamp, connection: frame.connection,
                        ...readCameraMetadata(frame.data) });
      bitmap = null;
    } catch {
      // The camera was closed or the frame could not be decoded.
    } finally {
      bitmap?.close();
      if (stream === frame.connection) {
        decodesInFlight--;
        void decodeNextFrame();
      }
    }
  }

  async function openStream(id, key, variant, connection) {
    try {
      const response = await requestCameraStream(id, key, variant, connection.signal);
      if (!response.ok) throw new Error("Camera request failed");
      if (stream !== connection) return;
      if (screen.dataset.live !== "true") showStatus("카메라 영상 대기 중");
      for await (const frame of readCameraFrames(response.body)) {
        if (stream !== connection) return;
        if (!frameIsFresh(frame.timestamp)) continue;
        noteSourceTime(frame.timestamp);
        const raw = readRawFrame(frame.data);
        if (raw !== undefined) {
          if (raw && frame.timestamp > lastPresented) queueReadyFrame({ ...raw, timestamp: frame.timestamp, connection });
          continue;
        }
        if (pendingFrames.length === MAX_PENDING_FRAMES) pendingFrames.shift();
        pendingFrames.push({ ...frame, connection });
        void decodeNextFrame();
      }
      if (stream === connection) {
        showStatus("카메라 연결 종료");
        if (dialog.open) dialog.close();
      }
    } catch {
      if (stream !== connection) return;
      showStatus("카메라 재연결 중");
      window.setTimeout(() => {
        if (stream !== connection) return;
        stream = null;
        sync();
      }, 500);
    }
  }

  function sync() {
    preview.hidden = !activeRun;
    if (!activeRun || mission.hidden || document.hidden) {
      stream?.abort();
      stream = null;
      stopDetections();
      showStatus("카메라 연결 중");
      if (dialog.open && (!activeRun || mission.hidden)) dialog.close();
      return;
    }
    listenForDetections();
    const pixels = displayPixels();
    const variant = pixels > 0 && pixels <= DISPLAY_CAMERA_WIDTH ? "display" : "full";
    if (stream && streamVariant === variant) return;
    stream?.abort();
    clearFrameQueue();
    decodesInFlight = 0;
    const connection = new AbortController();
    stream = connection;
    streamVariant = variant;
    void openStream(activeRun, cameraKey, variant, connection);
  }

  preview.addEventListener("click", () => {
    if (dialog.open) return;
    cancelCenter();
    finishDrag();
    placeDialog(0, 0);
    dialog.showModal();
    viewer.append(screen);
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    cancelCenter();
    finishDrag();
    preview.append(screen);
    if (!preview.hidden && !mission.hidden) preview.focus({ preventScroll: true });
  });
  new MutationObserver(sync).observe(mission, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", sync);

  return {
    setRun(id, phase, logDirectory) {
      liveLabel = phase === "returning" || phase === "landed" ? "실시간 · 착륙 방향" : "실시간 · 임무 방향";
      const key = id && logDirectory ? logDirectory.split("/").at(-1) : null;
      if (id === activeRun && key === cameraKey) {
        if (screen.dataset.live === "true") showStatus(liveLabel, true);
        return;
      }
      stream?.abort();
      stream = null;
      stopDetections();
      activeRun = id;
      cameraKey = key;
      showStatus("카메라 연결 중");
      sync();
    },
  };
}
