export function createMapControls(canvas, { redraw, selectTarget, allowMotion }) {
  const zoomOut = document.getElementById("map-zoom-out");
  const zoomIn = document.getElementById("map-zoom-in");
  const fit = document.getElementById("map-fit");
  const home = document.getElementById("map-home");
  const follow = document.getElementById("map-follow");
  const pulse = document.getElementById("map-target-pulse");
  const referenceLabel = document.getElementById("map-reference");
  const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
  const zoomStep = 1.25;
  let projection;
  let camera = null;
  let following = false;
  let selectable = true;
  let drag = null;
  let area;

  function areaScale() {
    const [x, y] = projection.center;
    return Math.min(x * 1.6 / (area.east_max - area.east_min),
      y * 1.5 / (area.north_max - area.north_min));
  }

  function bounds() {
    const minimum = projection.baseScale / 3;
    return [area ? Math.min(minimum, areaScale()) : minimum, projection.baseScale * 8];
  }

  function zoom(factor, anchor = projection?.center) {
    if (!projection) return false;
    const [min, max] = bounds();
    const scale = Math.max(min, Math.min(max, projection.scale * factor));
    if (scale === projection.scale) return false;
    const ratio = scale / projection.scale;
    const center = projection.unmap(anchor.map((value, axis) =>
      value + (projection.center[axis] - value) / ratio));
    camera = { center, scale, reference: projection.reference };
    redraw();
    return true;
  }

  function reset() {
    following = false;
    camera = null;
    redraw();
  }

  function pan(frame, x, y) {
    following = false;
    camera = { center: frame.unmap([frame.center[0] - x, frame.center[1] - y]), scale: frame.scale, reference: frame.reference };
    redraw();
  }

  function clientPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function place(point) {
    if (!selectable || !projection) return;
    const previous = camera;
    camera ??= { center: projection.unmap(projection.center), scale: projection.scale, reference: projection.reference };
    const target = selectTarget(projection.unmap(point));
    if (!target) camera = previous;
    if (!target || !projection || !allowMotion.matches) return;
    const [x, y] = projection.map(target);
    pulse.getAnimations().forEach(animation => animation.cancel());
    pulse.style.left = x + "px";
    pulse.style.top = y + "px";
    pulse.animate([
      { opacity: .8, scale: .65 },
      { opacity: 0, scale: 1.45 }
    ], { duration: 390, easing: "ease-out" });
  }

  zoomOut.addEventListener("click", () => zoom(1 / zoomStep));
  zoomIn.addEventListener("click", () => zoom(zoomStep));
  home.addEventListener("click", () => {
    if (!projection) return;
    following = false;
    camera = { center: [0, 0], scale: projection.scale, reference: projection.reference };
    redraw();
  });
  fit.addEventListener("click", reset);
  follow.addEventListener("click", () => {
    if (following) {
      reset();
    } else if (projection) {
      camera = { center: projection.unmap(projection.center), scale: projection.scale, reference: projection.reference };
      following = true;
      redraw();
    }
  });

  canvas.addEventListener("wheel", event => {
    if (event.ctrlKey || event.metaKey || !event.deltaY) return;
    if (zoom(event.deltaY < 0 ? zoomStep : 1 / zoomStep, clientPoint(event))) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener("pointerdown", event => {
    if (!projection || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, start: clientPoint(event), frame: projection, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const [x, y] = clientPoint(event).map((value, axis) => value - drag.start[axis]);
    if (!drag.moved && Math.hypot(x, y) < 5) return;
    drag.moved = true;
    canvas.classList.add("is-panning");
    pan(drag.frame, x, y);
  });
  canvas.addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId || drag.moved) return;
    const [x, y] = clientPoint(event);
    if (x >= 0 && y >= 0 && x < canvas.clientWidth && y < canvas.clientHeight) place([x, y]);
  });
  canvas.addEventListener("lostpointercapture", event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    canvas.classList.remove("is-panning");
  });

  const arrowOffsets = {
    ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48],
  };
  canvas.addEventListener("keydown", event => {
    if (!projection || event.altKey || event.ctrlKey || event.metaKey) return;
    if (Object.hasOwn(arrowOffsets, event.key)) pan(projection, ...arrowOffsets[event.key]);
    else if (event.key === "+" || event.key === "=") zoom(zoomStep);
    else if (event.key === "-") zoom(1 / zoomStep);
    else if (event.key === "Home") reset();
    else if (event.key === "Enter" && selectable) place(projection.center);
    else return;
    event.preventDefault();
  });

  return {
    showArea() {
      if (!area || !projection) return;
      following = false;
      camera = {
        center: [(area.east_min + area.east_max) / 2, (area.north_min + area.north_max) / 2],
        scale: areaScale(), reference: projection.reference,
      };
      redraw();
    },
    camera(position) {
      return following && position ? { ...camera, center: position } : camera;
    },
    update({ active, position, canSelect, targetArea }) {
      area = targetArea;
      if (!active && following) {
        following = false;
        camera = null;
      }
      follow.hidden = !active;
      follow.disabled = !position;
      selectable = canSelect;
      canvas.dataset.selectable = String(selectable);
    },
    setProjection(next) {
      projection = next;
      home.disabled = !projection;
      if (!projection) return;
      const [min, max] = bounds();
      zoomOut.disabled = projection.scale <= min;
      zoomIn.disabled = projection.scale >= max;
      fit.disabled = !camera;
      follow.setAttribute("aria-pressed", String(following));
      const [east, north] = projection.unmap(projection.center).map(value => Math.round(value) || 0);
      const label = camera ? "중심 N " + number.format(north) + " / E " + number.format(east) + " m" : "N / E · m";
      if (referenceLabel.textContent !== label) referenceLabel.textContent = label;
    },
  };
}
