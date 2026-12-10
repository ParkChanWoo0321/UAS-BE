const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const highlights = new WeakMap();

function highlight(element, frames, options) {
  if (document.body.dataset.view !== "home" || document.hidden || !motion.matches) return;
  highlights.get(element)?.cancel();
  highlights.set(element, element.animate(frames, { easing: "ease-out", ...options }));
}

export function pulseHomeAction() {
  const action = document.getElementById("home-primary");
  highlight(action, [
    { borderColor: "#c0def770", boxShadow: "0 5px 14px #07172e5c" },
    { borderColor: "#d9f1ffe8", boxShadow: "0 0 13px #8bbbe062, 0 5px 14px #07172e5c", offset: .29 },
    { borderColor: "#c0def770", boxShadow: "0 5px 14px #07172e5c" },
  ], { duration: 690 });
  highlight(action.querySelector(".home-action-arrow"), [
    { opacity: .84 }, { opacity: 1, filter: "drop-shadow(0 0 3px #d9f2ffc7)" }, { opacity: 1 },
  ], { duration: 630 });
}

export function pulseRecentArrow() {
  highlight(document.querySelector("#home-recent .home-action-arrow"), [
    { translate: "0" }, { translate: "5px", offset: .42 }, { translate: "0" },
  ], { duration: 480 });
}

export function pulseCaptureTab() {
  highlight(document.querySelector("#captures-tab .home-capture-indicator"), [
    { opacity: 0, scale: ".5 1" },
    { opacity: 1, scale: "1 1", offset: .27 },
    { opacity: 0, scale: ".85 1" },
  ], { duration: 630 });
}
