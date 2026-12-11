const motion = matchMedia("(prefers-reduced-motion: no-preference)");

export function pulseConnected(card) {
  if (!motion.matches || document.hidden || document.body.dataset.view !== "home") return;
  card.querySelector(".connection-dot")?.animate([
    { scale: "1" }, { scale: "1.44", offset: .31 }, { scale: "1" },
  ], { id: "home-connection-confirmed", duration: 540, easing: "ease-out" });
}

let ctaFeedback;

export function markHomeCta(event) {
  if (!motion.matches || event.defaultPrevented || (event.button !== 0) ||
      event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  clearHomeCta();
  const rect = event.currentTarget.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const echo = document.createElement("span");
  echo.setAttribute("aria-hidden", "true");
  echo.className = "home-cta-echo";
  const x = event.detail ? event.clientX - rect.left : rect.width / 2;
  const y = event.detail ? event.clientY - rect.top : rect.height / 2;
  Object.assign(echo.style,{left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`});
  echo.style.setProperty("--press-x", `${x}px`);
  echo.style.setProperty("--press-y", `${y}px`);
  document.body.append(echo);
  const pulse = echo.animate([
    { clipPath: `circle(0 at ${x}px ${y}px)`, opacity: .94 },
    { clipPath: `circle(${Math.hypot(rect.width, rect.height)}px at ${x}px ${y}px)`, opacity: 0 },
  ], { id: "home-cta-ripple", duration: 290, easing: "ease-out" });
  ctaFeedback = { echo, pulse, rect };
  pulse.finished.then(() => echo.remove(), () => echo.remove());
}

export function clearHomeCta(keepRipple = false) {
  const current = ctaFeedback;
  if (!current) return;
  ctaFeedback = undefined;
  clearTimeout(current.timer);
  clearTimeout(current.deadline);
  current.observer?.disconnect();
  if (!keepRipple) {
    current.pulse.cancel();
    current.echo.remove();
  }
  current.progress?.remove();
}

export function observeHomeCtaLoading(status) {
  const current = ctaFeedback;
  if (!current || !motion.matches) return;
  const update = () => {
    if (status.dataset.imageryLoading !== "true") clearHomeCta(true);
  };
  current.observer = new MutationObserver(update);
  current.observer.observe(status,{attributes:true,attributeFilter:["data-imagery-loading"]});
  current.timer = setTimeout(() => {
    if (status.dataset.imageryLoading !== "true") {
      clearHomeCta(true);
      return;
    }
    const progress = document.createElement("span");
    const {rect} = current;
    progress.className = "home-cta-progress";
    progress.setAttribute("aria-hidden","true");
    Object.assign(progress.style,{left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`});
    document.body.append(progress);
    current.progress = progress;
    current.deadline = setTimeout(() => clearHomeCta(), 9000);
  }, 220);
}

const timeFormat = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
let openConnection;
let closeAnimation;

function connectionPanel(button) {
  return document.getElementById(button.getAttribute("aria-controls"));
}

export function recordConnectionCheck(button, now) {
  const panel = connectionPanel(button);
  panel.querySelector(".connection-last-state").textContent = button.querySelector(".connection-state").textContent;
  const timestamp = panel.querySelector("time");
  timestamp.dateTime = now.toISOString();
  timestamp.textContent = timeFormat.format(now);
}

function closeConnection(returnFocus = false) {
  if (!openConnection) return;
  const button = openConnection;
  openConnection = undefined;
  const panel = connectionPanel(button);
  button.setAttribute("aria-expanded", "false");
  closeAnimation?.cancel();
  if (!motion.matches) panel.hidden = true;
  else {
    closeAnimation = panel.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-5px)" }], {
      id: "home-connection-details-close", duration: 140, easing: "ease-in",
    });
    closeAnimation.finished.then(() => {
      if (openConnection !== button) panel.hidden = true;
    }, () => {
      if (openConnection !== button) panel.hidden = true;
    });
  }
  if (returnFocus) button.focus({ preventScroll: true });
}

export function installConnectionDetails() {
  for (const button of document.querySelectorAll(".connection-card[aria-controls]")) {
    button.addEventListener("click", () => {
      if (openConnection === button) return closeConnection();
      closeConnection();
      openConnection = button;
      const panel = connectionPanel(button);
      panel.getAnimations().forEach(animation => animation.cancel());
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      if (motion.matches) panel.animate([
        { opacity: 0, transform: "translateY(-5px) scaleY(.91)" },
        { opacity: 1, transform: "none" },
      ], { id: "home-connection-details-open", duration: 185, easing: "ease-out" });
    });
  }
  document.addEventListener("pointerdown", event => {
    if (openConnection && !openConnection.closest(".connection-slot").contains(event.target)) closeConnection();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && openConnection) {
      closeConnection(true);
      event.preventDefault();
    }
  });
}
