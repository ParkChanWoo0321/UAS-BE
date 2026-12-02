const MAX_SAMPLE_AGE_MS = 1500;
const MAX_SOURCE_GAP_MS = 900;

function validBox(box) {
  if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite)) return false;
  return box.x >= 0 && box.y >= 0 && box.width > 0 && box.height > 0
    && box.x + box.width <= 1.000001 && box.y + box.height <= 1.000001
    && (box.confidence === null || (Number.isFinite(box.confidence) && box.confidence >= 0 && box.confidence <= 1));
}

export function detectionSample(data) {
  if (!data || !Number.isSafeInteger(data.received_ms) || data.received_ms <= 0
    || !(data.source_ms === null || (Number.isInteger(data.source_ms) && data.source_ms >= 0 && data.source_ms <= 0xffffffff))
    || !Array.isArray(data.boxes)) return null;
  return {
    sourceTime: data.source_ms,
    timestamp: data.received_ms,
    expires: data.received_ms + MAX_SAMPLE_AGE_MS,
    boxes: data.boxes.filter(validBox),
  };
}

export function matchingDetection(samples, frame, now = Date.now()) {
  for (let index = samples.length - 1; index >= 0; index--) {
    const sample = samples[index];
    if (sample.timestamp > now || sample.expires <= now) continue;
    const wallGap = frame.timestamp - sample.timestamp;
    if (Math.abs(wallGap) > MAX_SAMPLE_AGE_MS) continue;
    if (sample.sourceTime !== null && frame.sourceTime !== null) {
      // Unsigned subtraction also handles the 32-bit simulation timestamp rollover.
      if (((frame.sourceTime - sample.sourceTime) >>> 0) > MAX_SOURCE_GAP_MS) continue;
    } else if (wallGap < 0) {
      continue;
    }
    return sample;
  }
  return null;
}

export function createDetectionOverlay(canvas, video) {
  const context = canvas.getContext("2d");
  let visible = null;
  let lastScale = null;

  return {
    paint(sample, cssWidth, cssHeight) {
      if (!sample?.boxes.length) {
        visible = null;
        canvas.hidden = true;
        return 0;
      }
      const { width, height } = video;
      const scale = Math.max(width / (cssWidth || width), height / (cssHeight || height));
      if (canvas.style.transform !== video.style.transform) canvas.style.transform = video.style.transform;
      if (visible === sample && canvas.width === width && canvas.height === height && scale === lastScale) {
        return sample.boxes.length;
      }
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.font = `700 ${11 * scale}px system-ui, sans-serif`;
      context.textBaseline = "middle";
      for (const box of sample.boxes) {
        const x = box.x * width, y = box.y * height;
        const boxWidth = box.width * width, boxHeight = box.height * height;
        const auxiliary = box.confidence === null;
        const accent = auxiliary ? "#ffde8a" : "#88ffd6";
        const label = auxiliary ? "선박 · 보조 감지" : `선박 · ${Math.round(box.confidence * 100)}%`;
        context.lineWidth = 4 * scale;
        context.strokeStyle = "#07121fdb";
        context.strokeRect(x, y, boxWidth, boxHeight);
        context.lineWidth = 2 * scale;
        context.strokeStyle = accent;
        context.strokeRect(x, y, boxWidth, boxHeight);
        const padding = 5 * scale, labelHeight = 19 * scale;
        const labelWidth = context.measureText(label).width + 2 * padding;
        const insetX = width * .06, insetY = height * .06;
        const labelX = Math.max(insetX, Math.min(x, width - insetX - labelWidth));
        const labelY = Math.max(insetY, Math.min(y - labelHeight - 2 * scale, height - insetY - labelHeight));
        context.fillStyle = "#07121fed";
        context.fillRect(labelX, labelY, labelWidth, labelHeight);
        context.fillStyle = accent;
        context.fillText(label, labelX + padding, labelY + labelHeight / 2);
      }
      canvas.hidden = false;
      visible = sample;
      lastScale = scale;
      return sample.boxes.length;
    },
  };
}
