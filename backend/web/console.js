import { clearHomeCta, installConnectionDetails, markHomeCta, observeHomeCtaLoading } from "./home-episode-ui.js?v=recent-text";
import { loadTargetFromRun, revealHomeMapOrigin } from "./app.js?v=recent-text";
import { setHomeOverviewVisible } from "./home-overview.js?v=recent-card";
import { setHomePatrolVisible } from "./home-patrol.js?v=quay-observations-2";
import { pulseRecentArrow } from "./home-feedback.js?v=harbor-finish";

const projectName = "Maritime Surveillance UAS";

const routes = {
  home: ["home", "home-tab", "home-title", projectName],
  mission: ["mission", "mission-tab", "mission-title", "임무 관제"],
  "saved-missions": ["saved-missions", "mission-tab", "mission-library-title", "저장된 임무"],
  history: ["history", "mission-tab", "history-title", "실행 이력"],
  "run-detail": ["run-detail", "mission-tab", "run-detail-title", "임무 결과"],
  captures: ["captures", "captures-tab", "capture-title", "촬영 기록"],
  training: ["training", "training-tab", "training-title", "모델 학습"],
  "training-label": ["training", "training-tab", "editor-title", "선박 라벨링"],
  "training-history": ["training-history", "training-tab", "training-history-title", "학습 이력"],
};
const routeAliases = { operations: "mission", "training-model": "training" };
const views = [...new Set(Object.values(routes).map(([view]) => view))];
const tabs = [...new Set(Object.values(routes).map(([, tab]) => tab))];
const byId = (id) => document.getElementById(id);
const missionNavigation = byId("mission-navigation");
const homeRecent = byId("home-recent");
const homeScene = document.querySelector(".patrol-photo");
const homeBackdrop = homeScene.parentElement;
const allowMotion = matchMedia("(prefers-reduced-motion: no-preference)");
const finePointer = matchMedia("(pointer: fine)");
let loadTraining;
let training;
let loadCaptures;
let loadRunDetail;
let loadHistory;
let loadTrainingHistory;
let previousRoute;
let recentDestination;
let routePendingTimer;
let pendingRouteTab;
let pendingRouteLoad;
let resizeAnimation;
let sceneWidth = homeBackdrop.clientWidth;
let sceneHeight = homeBackdrop.clientHeight;

function clearRouteProgress() {
  clearTimeout(routePendingTimer);
  pendingRouteTab?.removeAttribute("data-route-pending");
  pendingRouteTab = undefined;
  pendingRouteLoad = undefined;
}

function observeRouteProgress(tab, load) {
  pendingRouteTab = tab;
  pendingRouteLoad = load;
  routePendingTimer = setTimeout(() => tab.setAttribute("data-route-pending", ""), 220);
  const settled = () => {
    if (pendingRouteLoad === load) clearRouteProgress();
  };
  load.then(settled, settled);
}

function easeSceneResize() {
  const width = homeBackdrop.clientWidth;
  const height = homeBackdrop.clientHeight;
  const change = Math.max(Math.abs(width - sceneWidth), Math.abs(height - sceneHeight));
  sceneWidth = width;
  sceneHeight = height;
  if (document.body.dataset.view !== "home" || !allowMotion.matches || change < 3) return;
  resizeAnimation?.cancel();
  const extra = Math.min(.034, change / Math.max(width, height));
  resizeAnimation = homeScene.animate([
    { transform: `scale(${1 + extra})` }, { transform: "scale(1)" },
  ], { duration: 230, easing: "ease-out", composite: "add" });
}

function resetParallax() {
  homeScene.style.removeProperty("--home-pointer-x");
  homeScene.style.removeProperty("--home-pointer-y");
}

async function afterRouteDispatch(loader, ready) {
  const module = await loader;
  // Already-open panels start their existing data load in later hashchange listeners.
  await new Promise(resolve => setTimeout(resolve, 0));
  await module?.[ready];
}

function navigate() {
  const destination = location.hash;
  const [fragment, query] = destination.slice(1).split("?", 2);
  if (fragment === "workspace" && previousRoute) return;
  const runId = /^run\/([1-9][0-9]{0,19})$/.exec(fragment)?.[1];
  const hash = Object.hasOwn(routeAliases, fragment) ? routeAliases[fragment] : fragment;
  const route = runId ? "run-detail" : Object.hasOwn(routes, hash) && hash !== "run-detail" ? hash : "home";
  if (previousRoute === "training-label" && route !== previousRoute && training?.protectLabelDraft(destination)) return;
  const routeKey = runId ? "run/" + runId : route;
  const routeChanged = routeKey !== previousRoute;
  const fromHome = routeChanged && previousRoute === "home";
  const restoreRecent = route === "home" && routeChanged && previousRoute === recentDestination
    && !homeRecent.hidden && homeRecent.hash === "#" + recentDestination;
  if (routeChanged) {
    if (!(fromHome && route === "mission")) clearHomeCta();
    clearRouteProgress();
    document.body.toggleAttribute("data-mission-from-home", fromHome && route === "mission");
    document.body.toggleAttribute("data-route-from-home", fromHome && ["mission", "captures", "training"].includes(route));
    if (routeKey !== recentDestination) recentDestination = undefined;
  }
  const [view, currentTab, heading, title] = routes[route];
  for (const id of views) byId(id).hidden = view !== id;
  for (const id of tabs) {
    const tab = byId(id);
    const currentPage = currentTab === id && ["home", "mission", "captures", "training"].includes(route);
    tab.classList.toggle("is-section-current", currentTab === id && !currentPage);
    if (currentPage) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  missionNavigation.hidden = currentTab !== "mission-tab";
  for (const link of missionNavigation.querySelectorAll("a")) {
    if (link.hash === "#" + (runId ? "history" : route)) {
      link.setAttribute("aria-current", runId ? "location" : "page");
    } else link.removeAttribute("aria-current");
  }
  document.body.dataset.view = view;
  setHomeOverviewVisible(view === "home");
  document.title = route === "home" ? projectName : `${title} · ${projectName}`;
  setHomePatrolVisible(view === "home");
  if (view !== "home") resetParallax();
  if (fromHome && route === "mission") {
    revealHomeMapOrigin();
    observeHomeCtaLoading(byId("map-imagery-status"));
  }

  if (view === "training") {
    const editor = byId("editor");
    if (route === "training-label" && !editor.dataset.sample) {
      location.replace("#training");
      return;
    }
    editor.hidden = route !== "training-label";
    byId("training-dashboard").hidden = route === "training-label";
    loadTraining ??= import("./training.js?v=recent-card").then(module => {
      training = module;
      return module;
    }).catch(() => {
      loadTraining = undefined;
      const message = "학습 화면을 불러오지 못했습니다. 페이지를 새로고침해 주세요.";
      byId("dataset-status").textContent = message;
      byId("training-requirement").textContent = message;
      byId("job-results-panel").hidden = false;
      byId("job-status").textContent = message;
    });
    if (fromHome && route === "training") {
      observeRouteProgress(byId(currentTab), afterRouteDispatch(loadTraining, "trainingRouteReady"));
    }
  }
  if (view === "captures") {
    loadCaptures ??= import("./captures.js?v=home-route-flow").catch(() => {
      loadCaptures = undefined;
      byId("capture-status").textContent = "촬영 기록 화면을 불러오지 못했습니다.";
    });
    if (fromHome) observeRouteProgress(byId(currentTab), afterRouteDispatch(loadCaptures, "captureRouteReady"));
  }

  if (view === "run-detail") {
    const params = new URLSearchParams(query);
    if (routeChanged || params.has("back")) {
      const back = new URLSearchParams(params.get("back") ?? "");
      byId("run-back-history").href = back.size ? "#history?" + back : "#history";
    }
    loadRunDetail ??= import("./run-detail.js?v=port-activity").catch(() => {
      loadRunDetail = undefined;
      byId("run-detail-status").textContent = "임무 결과 화면을 불러오지 못했습니다.";
    });
    loadRunDetail.then(module => {
      if (module && location.hash === destination) {
        module.openRun(runId, params.get("capture"), { sameRun: !routeChanged, reuseTarget: loadTargetFromRun });
      }
    });
  }
  if (view === "history") {
    loadHistory ??= import("./history.js?v=alt-productivity").catch(() => {
      loadHistory = undefined;
      byId("history-empty").textContent = "실행 이력 화면을 불러오지 못했습니다.";
    });
    loadHistory.then(module => { if (module && location.hash === destination) module.openHistory(); });
  }
  if (view === "training-history") {
    loadTrainingHistory ??= import("./training-history.js?v=alt-report").catch(() => {
      loadTrainingHistory = undefined;
      byId("training-history-status").textContent = "학습 이력 화면을 불러오지 못했습니다.";
    });
    loadTrainingHistory.then(module => {
      if (module && location.hash === destination) module.openTrainingHistory();
    });
  }

  if (routeChanged) {
    if (restoreRecent) {
      homeRecent.focus({ preventScroll: true });
      pulseRecentArrow();
    } else if (previousRoute || route === "history") byId(heading).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  previousRoute = routeKey;
}

homeRecent.addEventListener("click", event => {
  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    recentDestination = homeRecent.hash.slice(1);
  }
});
byId("home-primary").addEventListener("click", markHomeCta);
installConnectionDetails();
byId("home-primary").addEventListener("keydown", event => {
  if (event.key !== "Enter" || !allowMotion.matches) return;
  event.currentTarget.querySelector(".home-action-arrow").animate([
    { translate: "4px" }, { translate: "7px" },
  ], { duration: 140, easing: "ease-out" });
});
byId("home").addEventListener("pointermove", event => {
  if (!allowMotion.matches || !finePointer.matches || event.pointerType !== "mouse") return;
  const x = event.clientX / innerWidth * 2 - 1;
  const y = event.clientY / innerHeight * 2 - 1;
  homeScene.style.setProperty("--home-pointer-x", `${(x * 3.5).toFixed(2)}px`);
  homeScene.style.setProperty("--home-pointer-y", `${(y * 2.5).toFixed(2)}px`);
});
byId("home").addEventListener("pointerleave", resetParallax);
allowMotion.addEventListener("change", () => {
  resetParallax();
  if (!allowMotion.matches) {
    resizeAnimation?.cancel();
    clearHomeCta();
  }
});
finePointer.addEventListener("change", resetParallax);
new ResizeObserver(easeSceneResize).observe(homeBackdrop);
window.addEventListener("hashchange", navigate);
navigate();
