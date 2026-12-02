const ZOOM = 1.10;
const POSE_MARKER = 0x414c5431; // ALT1, stored immediately after JPEG SOI.

export function readCameraMetadata(data) {
  if (data.length < 22) return { pose: null, sourceTime: null };
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0) !== 0xffd8ffef || view.getUint32(6) !== POSE_MARKER) {
    return { pose: null, sourceTime: null };
  }
  const size = view.getUint16(4);
  if (size < 18 || size + 4 > data.length) return { pose: null, sourceTime: null };
  const roll = view.getFloat32(10), pitch = view.getFloat32(14);
  const pose = Number.isFinite(roll) && Number.isFinite(pitch) ? { roll, pitch } : null;
  return { pose, sourceTime: size >= 22 ? view.getUint32(22) : null };
}

export function createCameraStabilizer(canvas) {
  let lastPoseAt = null;

  function reset() {
    lastPoseAt = null;
    if (canvas.style.transform) canvas.style.transform = "";
  }

  return {
    overscan: ZOOM,
    present(pose, receivedAt) {
      if (!pose) {
        if (lastPoseAt !== null && receivedAt - lastPoseAt > 180) reset();
        return;
      }
      lastPoseAt = receivedAt;
      const aspect = canvas.width / canvas.height;
      const maxRoll = Math.atan((ZOOM - 1) / Math.max(aspect, 1 / aspect));
      // When looking down, a horizon has no stable projection into the view.
      const level = Math.max(0, Math.min(1, (1.45 - Math.abs(pose.pitch)) / 0.22));
      const roll = Math.max(-maxRoll, Math.min(maxRoll, pose.roll * level));
      canvas.style.transform = `scale(${ZOOM}) rotate(${roll}rad)`;
    },
    reset,
  };
}
