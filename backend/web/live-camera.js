export function createFlightCamera(mission) {
  const byId = id => document.getElementById(id);
  const preview = byId("flight-camera-preview");
  const dialog = byId("flight-camera-dialog");
  const centerButton = byId("flight-camera-center");
  const viewer = byId("flight-camera-viewer");
  const screen = byId("flight-camera-screen");
  const image = byId("flight-camera-image");
  const status = byId("flight-camera-status");
  const allowMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
  image.draggable = false;
  let stream = null;
  let activeRun = null;
  let offset = [0, 0];
  let drag = null;
  let centerFrame = null;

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
    if (!dialog.open) return;
    cancelCenter();
    finishDrag();
    placeDialog(...offset);
  });

  function showStatus(text, live = false) {
    if (status.textContent !== text) status.textContent = text;
    screen.dataset.live = String(live);
    image.hidden = !live;
    if (!live) image.removeAttribute("src");
  }

  function sync() {
    preview.hidden = !activeRun;
    if (!activeRun || mission.hidden || document.hidden) {
      stream?.close();
      stream = null;
      showStatus("카메라 연결 중");
      if (dialog.open && (!activeRun || mission.hidden)) dialog.close();
      return;
    }
    if (stream) return;
    const connection = new EventSource(`/api/runs/${activeRun}/camera`);
    stream = connection;
    connection.addEventListener("open", () => {
      if (stream === connection) showStatus("카메라 영상 대기 중");
    });
    connection.addEventListener("frame", (event) => {
      if (stream !== connection) return;
      image.src = "data:image/jpeg;base64," + event.data;
      showStatus("실시간", true);
    });
    connection.addEventListener("stalled", () => {
      if (stream === connection) showStatus("카메라 영상 대기 중");
    });
    connection.addEventListener("ended", () => {
      if (stream !== connection) return;
      connection.close();
      showStatus("카메라 연결 종료");
      if (dialog.open) dialog.close();
    });
    connection.addEventListener("error", () => {
      if (stream === connection) showStatus("카메라 재연결 중");
    });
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
    setRun(id) {
      if (id === activeRun) return;
      stream?.close();
      stream = null;
      activeRun = id;
      showStatus("카메라 연결 중");
      sync();
    },
  };
}
