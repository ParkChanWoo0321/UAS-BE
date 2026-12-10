export function createCaptureZoom(frame, photo) {
  const tools = frame.querySelector(".capture-zoom-tools");
  const zoomOut = tools.querySelector("#capture-zoom-out");
  const resetButton = tools.querySelector("#capture-zoom-reset");
  const zoomIn = tools.querySelector("#capture-zoom-in");
  const maximum = 4;
  let scale = 1;
  let x = 0;
  let y = 0;
  let drag = null;

  function render() {
    const ready = photo.complete && photo.naturalWidth > 0 && !frame.hasAttribute("aria-busy");
    tools.hidden = !ready;
    if (!ready || !frame.clientWidth || !frame.clientHeight) return;

    const width = frame.clientWidth;
    const height = frame.clientHeight;
    const fit = Math.min(width / photo.naturalWidth, height / photo.naturalHeight);
    const maxX = Math.max(0, (photo.naturalWidth * fit * scale - width) / 2);
    const maxY = Math.max(0, (photo.naturalHeight * fit * scale - height) / 2);
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    photo.style.transform = "translate(" + x + "px, " + y + "px) scale(" + scale + ")";
    frame.classList.toggle("is-zoomed", scale > 1);
    frame.tabIndex = scale > 1 ? 0 : -1;
    zoomOut.disabled = scale <= 1;
    zoomIn.disabled = scale >= maximum;
    resetButton.disabled = scale === 1;
    resetButton.textContent = Math.round(scale * 100) + "%";
  }

  function setScale(value) {
    const next = Math.max(1, Math.min(maximum, value));
    x *= next / scale;
    y *= next / scale;
    scale = next;
    render();
  }

  function reset() {
    scale = 1;
    x = y = 0;
    drag = null;
    frame.classList.remove("is-zoomed", "is-dragging");
    frame.tabIndex = -1;
    photo.style.transform = "";
    render();
  }

  zoomIn.addEventListener("click", () => setScale(scale + .5));
  zoomOut.addEventListener("click", () => setScale(scale - .5));
  resetButton.addEventListener("click", reset);

  frame.addEventListener("pointerdown", event => {
    if (scale <= 1 || event.button !== 0 || !event.isPrimary || tools.contains(event.target)
      || frame.hasAttribute("aria-busy")) return;
    drag = { id: event.pointerId, startX: event.clientX - x, startY: event.clientY - y };
    frame.classList.add("is-dragging");
    frame.setPointerCapture(event.pointerId);
  });
  frame.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    x = event.clientX - drag.startX;
    y = event.clientY - drag.startY;
    render();
  });
  frame.addEventListener("lostpointercapture", event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    frame.classList.remove("is-dragging");
  });

  const arrows = { ArrowLeft: [35, 0], ArrowRight: [-35, 0], ArrowUp: [0, 35], ArrowDown: [0, -35] };
  frame.addEventListener("keydown", event => {
    if (event.target !== frame || !Object.hasOwn(arrows, event.key)) return;
    const [dx, dy] = arrows[event.key];
    x += dx;
    y += dy;
    render();
    event.preventDefault();
  });

  new ResizeObserver(render).observe(frame);
  return {
    refresh: render,
    setPhoto(next) {
      photo = next;
      reset();
    },
  };
}
