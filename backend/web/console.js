import "./app.js?v=alt-camera-viewer";

const routes = {
  home: ["home", "home-tab", "home-title", "Maritime Surveillance UAS"],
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
let loadTraining;
let training;
let loadCaptures;
let loadRunDetail;
let loadHistory;
let loadTrainingHistory;
let previousRoute;

function navigate() {
  const destination = location.hash;
  const [fragment, query] = destination.slice(1).split("?", 2);
  if (fragment === "workspace" && previousRoute) return;
  const runId = /^run\/([1-9][0-9]{0,19})$/.exec(fragment)?.[1];
  const hash = Object.hasOwn(routeAliases, fragment) ? routeAliases[fragment] : fragment;
  const route = runId ? "run-detail" : Object.hasOwn(routes, hash) && hash !== "run-detail" ? hash : "home";
  if (previousRoute === "training-label" && route !== previousRoute && training?.protectLabelDraft(destination)) return;
  const routeKey = runId ? "run/" + runId : route;
  const [view, currentTab, heading, title] = routes[route];
  for (const id of views) byId(id).hidden = view !== id;
  for (const id of tabs) {
    if (currentTab === id) byId(id).setAttribute("aria-current", "page");
    else byId(id).removeAttribute("aria-current");
  }
  document.body.dataset.view = view;
  document.title = "ALT · " + title;

  if (view === "training") {
    const editor = byId("editor");
    if (route === "training-label" && !editor.dataset.sample) {
      location.replace("#training");
      return;
    }
    editor.hidden = route !== "training-label";
    byId("training-dashboard").hidden = route === "training-label";
    loadTraining ??= import("./training.js?v=alt-capture-checks").then(module => { training = module; }).catch(() => {
      loadTraining = undefined;
      const message = "학습 화면을 불러오지 못했습니다. 페이지를 새로고침해 주세요.";
      byId("dataset-status").textContent = message;
      byId("training-requirement").textContent = message;
      byId("job-results-panel").hidden = false;
      byId("job-status").textContent = message;
    });
  }
  if (view === "captures") {
    loadCaptures ??= import("./captures.js?v=alt-capture-checks").catch(() => {
      loadCaptures = undefined;
      byId("capture-status").textContent = "촬영 기록 화면을 불러오지 못했습니다.";
    });
  }

  if (view === "run-detail") {
    loadRunDetail ??= import("./run-detail.js?v=alt-preflight-gate").catch(() => {
      loadRunDetail = undefined;
      byId("run-detail-status").textContent = "임무 결과 화면을 불러오지 못했습니다.";
    });
    loadRunDetail.then(module => {
      if (module && location.hash === destination) module.openRun(runId, new URLSearchParams(query).get("capture"));
    });
  }
  if (view === "history") {
    loadHistory ??= import("./history.js?v=alt-workflow").catch(() => {
      loadHistory = undefined;
      byId("history-empty").textContent = "실행 이력 화면을 불러오지 못했습니다.";
    });
    loadHistory.then(module => { if (module && location.hash === destination) module.openHistory(); });
  }
  if (view === "training-history") {
    loadTrainingHistory ??= import("./training-history.js?v=alt-capture-checks").catch(() => {
      loadTrainingHistory = undefined;
      byId("training-history-status").textContent = "학습 이력 화면을 불러오지 못했습니다.";
    });
    loadTrainingHistory.then(module => {
      if (module && location.hash === destination) module.openTrainingHistory();
    });
  }

  if (routeKey !== previousRoute) {
    if (previousRoute || route === "history") byId(heading).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  previousRoute = routeKey;
}

window.addEventListener("hashchange", navigate);
navigate();
