import { pulseConnected, recordConnectionCheck } from "./home-episode-ui.js?v=recent-text";
import { renderHomeRequestError, updateHomeAltitude } from "./home-overview.js?v=recent-card";
import { drawFlightPlot } from "./chart.js?v=port-activity";
import { createMapControls } from "./map-controls.js?v=alt-live-motion";
import { createMissionControls } from "./missions.js?v=alt-productivity";
import { renderCaptureStatus } from "./capture-status.js?v=alt-desktop-review";
import { phases, goodPhases, badPhases } from "./run-status.js?v=alt-run-records";
import { createFlightCamera } from "./live-camera.js?v=alt-patrol-detections";
import { pulseCaptureTab, pulseHomeAction, pulseRecentArrow } from "./home-feedback.js?v=harbor-finish";

const byId = (id) => document.getElementById(id);
const mission = byId("mission");
const form = byId("mission-form");
const inputs = ["north", "east", "altitude"].map(byId);
const canvas = byId("track");
const mapHomePulse = byId("map-home-pulse");
const cameraDialog = byId("flight-camera-dialog");
const mapPanels = {
  summary: document.querySelector(".flight-map .run-overview"),
  progress: byId("flight-progress"),
  preview: byId("flight-camera-preview"),
  controls: document.querySelector(".flight-map .map-control-dock"),
  legend: document.querySelector(".flight-map .legend"),
};
const allowMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const positionTransitionMs = 130;
// A little more than one 100 ms position sample covers the local SSE delivery jitter.
const positionPlaybackDelayMs = 165;
const positionTimeoutMs = 900;
const coordinateLimit = 3.402823466e38;
const stopDialog = byId("stop-dialog");
const px4Connection = byId("connection");
const databaseConnection = byId("db-status");
const operationNotice = byId("message");
const connectionHighlights = new WeakMap();
const flightCamera = createFlightCamera(mission);
let stopRunId;
const track = [];
const emptyTrack = [];
const steps = Array.from(document.querySelectorAll("[data-step]"));
const startupSteps = Array.from(document.querySelectorAll("[data-startup]"));
const observed = new Set();
const modes = { 0: "수동", 1: "고도 제어", 2: "위치 제어", 3: "자동 임무", 4: "대기 비행",
  5: "귀환 (RTL)", 14: "Offboard", 17: "이륙", 18: "착륙", 22: "VTOL 이륙" };
const format = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
let state = null;
let trackedId = null;
let lastPosition = null;
let lastPositionAt = null;
let markerPosition = null;
let positionStale = false;
let positionAnimation = null;
const positionSamples = [];
let positionStream = null;
let positionRunId = null;
let livePosition = null;
let positionExpiry = null;
let mapLayout;
let mapLayoutDirty = true;
let mapFrame = 0;
let homeOriginPending = false;
let pendingMapControls = false;
let busy = false;
let statusRevision = -1;
let networkError = false;
let actionError = "";
let noticeExit;
let noticeIsConnection = false;
let captureTotals = { photos: 0, videos: 0 };
let previousHomeRunActive;

function targetInput() {
  const [north, east, altitude] = inputs.map(input => input.valueAsNumber);
  const area = state?.target_area;
  const outside = (value, axis) => Boolean(area && (value < area[axis + "_min"] || value > area[axis + "_max"]));
  const missing = !Number.isFinite(north) || !Number.isFinite(east);
  const invalid = [!Number.isFinite(north) || outside(north, "north"),
    !Number.isFinite(east) || outside(east, "east"), !Number.isFinite(altitude) || altitude <= 0.1 || altitude > coordinateLimit];
  const issue = missing ? "북쪽과 동쪽 좌표를 모두 입력해 주세요."
    : invalid[0] || invalid[1] ? "목표점을 지도에 표시된 임무 설정 범위 안에 지정해 주세요."
    : altitude > coordinateLimit ? "목표 고도가 너무 높습니다. 더 작은 값을 입력해 주세요."
    : invalid[2] ? "고도는 0.1 m보다 큰 값으로 입력해 주세요." : "";
  return { target: { north, east, altitude }, invalid, issue, ready: Boolean(area && !issue) };
}

function readTarget() {
  const { target, issue, ready } = targetInput();
  if (!ready) throw new Error(issue || "임무 설정 범위를 확인하는 중입니다.");
  return target;
}

const missionControls = createMissionControls({
  readTarget,
  applyTarget(mission) {
    inputs.forEach((input) => { input.value = mission[input.name]; });
    draw();
  },
  resetTarget() {
    inputs.forEach((input) => { input.value = input.defaultValue; });
    draw();
  },
});

const mapControls = createMapControls(canvas, {
  redraw: () => draw({ updateControls: false }),
  selectTarget(position) {
    const [east, north] = position.map(Math.round);
    if (![east, north].every(value => Math.abs(value) <= coordinateLimit)) return null;
    inputs[0].value = north;
    inputs[1].value = east;
    draw();
    missionControls.storeDraft();
    return [east, north];
  },
  allowMotion,
});
byId("map-area").addEventListener("click", () => mapControls.showArea());

function meters(value) {
  return Number.isFinite(value) ? `${format.format(value)} m` : "—";
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function badge(element, text, tone) {
  if (element.dataset.value === text && element.dataset.tone === tone) return;
  const changed = element.dataset.value && element.dataset.value !== text;
  element.dataset.value = text;
  element.dataset.tone = tone;
  element.classList.toggle("good", tone === "good");
  element.classList.toggle("bad", tone === "bad");
  element.replaceChildren(document.createElement("span"), document.createTextNode(text));
  if (changed && allowMotion.matches && document.body.dataset.view === "mission") {
    element.animate([{ opacity: .7 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
  }
}

function setConnection(element, text, tone) {
  const label = element.querySelector(".connection-state");
  const previousTone = element.dataset.tone;
  if (label.textContent === text && previousTone === tone) return;
  if (label.textContent !== text) label.textContent = text;
  if (previousTone !== tone) {
    element.dataset.tone = tone;
    if (tone === "good") pulseConnected(element);
  }
  if (!previousTone || !allowMotion.matches || document.hidden) return;

  connectionHighlights.get(element)?.cancel();
  const highlight = element.animate([
    { backgroundColor: "color-mix(in srgb, var(--state-color) 25%, transparent)" },
    { backgroundColor: "transparent" },
  ], { duration: 520, easing: "ease-out" });
  connectionHighlights.set(element, highlight);
}

function renderConnections(run) {
  if (networkError) {
    setConnection(px4Connection, "확인 불가", "warning");
    setConnection(databaseConnection, "확인 불가", "warning");
    return;
  }
  if (!state) return;

  if (state.database) setConnection(databaseConnection, "연결됨", "good");
  else setConnection(databaseConnection, "연결 안 됨", "bad");

  if (run?.active && run.phase === "signal_lost") setConnection(px4Connection, "신호 끊김", "bad");
  else if (run?.active && run.phase === "status_delayed") setConnection(px4Connection, "응답 지연", "warning");
  else if (run?.active && run.connected) setConnection(px4Connection, "연결됨", "good");
  else if (run?.active) setConnection(px4Connection, "응답 대기", "warning");
  else if (state.external_run) setConnection(px4Connection, "확인 불가", "warning");
  else setConnection(px4Connection, "임무 시작 시 연결", "idle");
}

function currentPosition(telemetry) {
  if (!telemetry || telemetry.position_valid === false) return null;
  const point = [telemetry.east, telemetry.north];
  return point.every(Number.isFinite) ? point : null;
}

function samePoint(point, other) {
  return point && other && point[0] === other[0] && point[1] === other[1];
}

function updateMapPosition(point, active, sampledAt = null) {
  if (sampledAt === null && !positionStale && samePoint(point, lastPosition)) return;
  const from = markerPosition;
  const animate = point && from && !positionStale && allowMotion.matches && !mission.hidden && !document.hidden;
  positionStale = Boolean(active && !point && lastPosition);
  if (point) lastPosition = point;

  positionAnimation = null;
  if (animate && sampledAt !== null) {
    if (!positionSamples.length) {
      positionSamples.push({ point: from, time: sampledAt - positionTransitionMs });
    }
    positionSamples.push({ point, time: sampledAt });
    if (positionSamples.length > 12) positionSamples.shift();
  } else {
    positionSamples.length = 0;
    if (animate) positionAnimation = { from, point, start: performance.now() };
    else {
      markerPosition = positionStale ? lastPosition : point;
      if (point && sampledAt !== null) positionSamples.push({ point, time: sampledAt });
    }
  }
  requestMapDraw();
}

function requestMapDraw(updateControls = false) {
  pendingMapControls ||= updateControls;
  if (!mapFrame && !cameraDialog.open) mapFrame = window.requestAnimationFrame(paintMap);
}

export function revealHomeMapOrigin() {
  if (!mapHomePulse || !allowMotion.matches) return;
  homeOriginPending = true;
  requestMapDraw();
}

function paintMap(now) {
  mapFrame = 0;
  if (cameraDialog.open) return;
  let moving = false;
  if (positionSamples.length) {
    const time = allowMotion.matches && !mission.hidden ? now - positionPlaybackDelayMs : Infinity;
    while (positionSamples.length > 1 && positionSamples[1].time <= time) positionSamples.shift();
    const [start, end] = positionSamples;
    if (end) {
      const progress = Math.max(0, (time - start.time) / (end.time - start.time));
      markerPosition = start.point.map((value, index) => value + (end.point[index] - value) * progress);
      moving = positionSamples.length > 2 || !samePoint(start.point, end.point);
    } else markerPosition = start.point;
  }
  if (positionAnimation) {
    const { from, point, start } = positionAnimation;
    const progress = allowMotion.matches && !mission.hidden
      ? Math.min(1, Math.max(0, (now - start) / positionTransitionMs)) : 1;
    markerPosition = progress === 1 ? point : from.map((value, index) =>
      value + (point[index] - value) * progress);
    if (progress === 1) positionAnimation = null;
  }
  const updateControls = pendingMapControls;
  pendingMapControls = false;
  draw({ updateControls });
  if (moving || positionAnimation) requestMapDraw();
}

cameraDialog.addEventListener("close", () => requestMapDraw(true));

function addTrackPoint(point) {
  const last = track.at(-1);
  if (!last || Math.hypot(last[0] - point[0], last[1] - point[1]) >= 0.8) {
    track.push(point);
    if (track.length > 1600) track.splice(1, 1);
  }
}

function renderPosition(telemetry, point, returning) {
  const position = positionStale ? lastPosition : point;
  setText(byId("position-title"), positionStale ? "마지막 확인 위치" : "현재 위치");
  setText(byId("position"), position ? "N " + format.format(position[1]) + " / E " + format.format(position[0]) : "—");
  const seconds = lastPositionAt === null ? null : Math.max(0, Math.floor((Date.now() - lastPositionAt) / 1000));
  setText(byId("position-note"), positionStale && seconds !== null ? "마지막 수신 " + seconds + "초 전" : "출발점 기준 · m");
  setText(byId("height"), meters(telemetry?.altitude));
  updateHomeAltitude(state?.run?.id, state?.run?.active && state.run.connected && point && !positionStale &&
    !networkError && state.run.phase !== "signal_lost" ? telemetry?.altitude : null);
  setText(byId("distance-title"), returning ? "출발점까지" : "목표점까지");
  setText(byId("distance"), meters(returning ? telemetry?.home_distance : telemetry?.target_distance));
}

function observePositions(id) {
  if (id === positionRunId) return;
  positionStream?.close();
  clearTimeout(positionExpiry);
  positionRunId = id;
  positionStream = livePosition = null;
  if (!id) return;
  const connection = new EventSource(`/api/runs/${id}/position`);
  positionStream = connection;
  connection.addEventListener("ended", () => connection.close());
  connection.onmessage = event => {
    if (positionStream !== connection) return;
    const position = JSON.parse(event.data);
    const age = Date.now() - position.time;
    const point = currentPosition(position);
    if (!point || !Number.isFinite(age) || age < 0 || age >= positionTimeoutMs) return;
    if (livePosition && position.time <= livePosition.time) return;
    const restored = positionStale;
    livePosition = position;
    lastPositionAt = position.time;
    addTrackPoint(point);
    updateMapPosition(point, true, performance.now() - age);
    if (restored) render();
    else renderPosition(position, point, state?.run?.phase === "returning");
    clearTimeout(positionExpiry);
    positionExpiry = window.setTimeout(() => {
      if (positionStream === connection) render();
    }, positionTimeoutMs - age);
  };
}

function renderRecent() {
  const recent = state?.history?.find(item => !item.active);
  const link = byId("home-recent");
  const href = recent ? "#run/" + recent.id : null;
  if (href && !link.hidden && link.getAttribute("href") !== href) pulseRecentArrow();
  if (href && link.getAttribute("href") !== href) link.href = href;
  link.hidden = !recent;
}

function renderLiveCapture(run, runChanged) {
  const panel = byId("live-capture-status");
  const link = byId("live-capture-link");
  panel.hidden = !run?.active;
  const diagnostics = run?.active ? run.telemetry?.capture : null;
  if (run?.active) renderCaptureStatus(panel, diagnostics, { enabled: state?.capture_enabled });
  const photos = diagnostics?.photos ?? 0;
  const videos = diagnostics?.videos ?? 0;
  const count = Math.max(photos, videos);
  const saved = !runChanged && (photos > captureTotals.photos || videos > captureTotals.videos);
  link.hidden = !count;
  if (count) {
    link.href = "#captures?" + new URLSearchParams({ run_id: run.id });
    if (saved && allowMotion.matches && document.body.dataset.view === "mission") {
      link.animate([{ backgroundColor: "#427e9bba" }, { backgroundColor: "transparent" }], {
        duration: 380, easing: "ease-out",
      });
    }
  }
  if (saved) pulseCaptureTab();
  captureTotals = runChanged ? { photos, videos } : {
    photos: Math.max(photos, captureTotals.photos), videos: Math.max(videos, captureTotals.videos),
  };
}

function renderStartup(run) {
  const checklist = byId("startup-details");
  const preflight = run?.telemetry?.preflight;
  const failed = preflight?.stage === "failed";
  const preparing = Boolean(run?.active && (preflight?.stage === "checking" || ["launching", "waiting", "arming"].includes(run.phase)));
  checklist.hidden = !preparing && !failed;
  if (checklist.hidden) {
    checklist.open = false;
    return { failed: false, current: "", done: 0, total: 0 };
  }
  const milestones = run.telemetry?.milestones || {};
  for (const step of startupSteps) {
    step.hidden = (Object.hasOwn(step.dataset, "preflight") && !preflight)
      || (Object.hasOwn(step.dataset, "desktopCheck") && !preflight?.desktop_required)
      || (Object.hasOwn(step.dataset, "cameraCheck") && !preflight?.capture_required);
  }
  const activeSteps = startupSteps.filter(step => !step.hidden);
  const current = preflight
    ? preflight.stage !== "approved" && activeSteps.find(step => step.dataset.startup === preflight.step)
    : activeSteps.find(step => !milestones[step.dataset.startup]);
  const statuses = { done: "완료", current: "진행 중", pending: "대기", failed: "실패" };
  for (const step of activeSteps) {
    const state = step === current ? (failed ? "failed" : "current") : milestones[step.dataset.startup] ? "done" : "pending";
    step.dataset.state = state;
    step.setAttribute("aria-label", step.textContent + " " + statuses[state]);
    if (state === "current") step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  }
  return { failed, current: current?.textContent || "", done: activeSteps.filter(step => step.dataset.state === "done").length,
    total: activeSteps.length };
}

function renderSteps(run) {
  const phase = run?.phase;
  run?.telemetry?.observed_phases?.forEach((phase) => observed.add(phase));
  const current = steps.findIndex((step) => step.dataset.step === phase);
  if (current !== -1 && phase !== "transition") observed.add(phase);
  if (run?.connected && run.telemetry?.fixed_wing && !run.telemetry.transitioning) {
    observed.add("transition");
  }
  steps.forEach((step, index) => {
    const isCurrent = current === index;
    const done = !isCurrent && observed.has(step.dataset.step);
    const label = isCurrent ? (phase === "landed" ? "완료" : "진행 중")
      : done ? "완료" : index < current ? "기록 없음" : "대기";
    const icon = done || isCurrent ? "step-done" : "step-wait";
    step.classList.toggle("current", isCurrent);
    if (isCurrent) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
    const image = step.querySelector("img");
    const source = "/static/alt/" + icon + ".svg";
    if (image.getAttribute("src") !== source) image.src = source;
    setText(step.querySelector(".step-status"), label);
  });
}

function renderOperationNotice(message, { error, pastRun, connection }) {
  const notice = operationNotice;
  const animate = allowMotion.matches && !document.hidden && document.body.dataset.view === "home";
  if (!message && noticeExit) return;
  const entering = notice.hidden || Boolean(noticeExit);
  noticeExit?.cancel();
  noticeExit = undefined;
  const finish = () => {
    notice.hidden = true;
    notice.textContent = "";
    noticeIsConnection = false;
  };
  if (!message) {
    if (!notice.hidden && noticeIsConnection && animate) {
      notice.setAttribute("aria-hidden", "true");
      const leaving = notice.animate([{ opacity: 1 }, { opacity: 0, translate: "0 4px" }], {
        duration: 150, easing: "ease-out",
      });
      noticeExit = leaving;
      leaving.finished.then(() => {
        if (noticeExit !== leaving) return;
        noticeExit = undefined;
        finish();
      }, () => {});
    } else finish();
    return;
  }
  notice.removeAttribute("aria-hidden");
  setText(notice, message);
  notice.classList.toggle("error", error);
  notice.classList.toggle("past-run", pastRun);
  notice.hidden = false;
  noticeIsConnection = connection;
  if (connection && entering && animate) {
    notice.animate([{ opacity: 0, translate: "0 4px" }, { opacity: 1, translate: "0 0" }], {
      duration: 180, easing: "ease-out",
    });
  }
}

function render({ received = false } = {}) {
  const run = state?.run;
  const active = Boolean(run?.active);
  const phase = run?.phase;
  const landed = active && phase === "landed";
  const telemetry = active && run.connected && !networkError && phase !== "signal_lost" ? run.telemetry : null;
  const runId = run?.id ?? null;
  const runChanged = runId !== trackedId;
  flightCamera.setRun(active ? runId : null, phase, run?.log_dir);
  if (runChanged) {
    trackedId = runId;
    track.length = 0;
    lastPosition = markerPosition = null;
    positionAnimation = null;
    positionSamples.length = 0;
    lastPositionAt = null;
    positionStale = false;
    observed.clear();
    mapLayoutDirty = true;
  }
  observePositions(active ? runId : null);
  const positionData = livePosition ? (Date.now() - livePosition.time < positionTimeoutMs ? livePosition : null) : telemetry;
  const point = currentPosition(positionData);
  if (point && !livePosition) {
    if (received) lastPositionAt = Date.now();
    addTrackPoint(point);
  }

  updateMapPosition(point, active);
  renderConnections(run);
  if (received) {
    const now = new Date();
    recordConnectionCheck(px4Connection, now);
    recordConnectionCheck(databaseConnection, now);
  }

  const returning = active && phase === "returning";
  const pendingReturn = active && !returning && phase !== "landed"
    && Boolean(run?.return_pending || telemetry?.rtl_requested);
  const startup = renderStartup(run);
  const label = startup.failed ? "준비 점검 실패" : startup.current ? "준비 점검 중"
    : active || badPhases.has(phase) ? phases[phase] || phase : "비행 대기";
  badge(byId("phase"), label, goodPhases.has(phase) && !returning && active ? "good" : badPhases.has(phase) ? "bad" : "");
  const intro = byId("operation-intro");
  intro.hidden = !active && !startup.failed;
  intro.classList.toggle("error", startup.failed);
  let introText = "PX4 비행 정보를 기다리는 중입니다.";
  if (point) introText = phase === "patrol" ? "귀환 버튼을 누를 때까지 목표점 주변을 순찰합니다."
    : returning ? "지도에 출발점까지 직선을 표시합니다." : "기체 위치와 비행 단계를 갱신하고 있습니다.";
  if (positionStale) introText = "위치 갱신이 멈춰 마지막 확인 위치를 표시합니다.";
  else if (networkError || phase === "signal_lost") introText = "연결이 복구되면 비행 정보를 다시 표시합니다.";
  else if (startup.current) introText = startup.done + "/" + startup.total + " 완료 · " + startup.current + " 중";
  if (startup.failed) introText = run.message || "준비 점검에 실패해 이륙을 승인하지 않았어요.";
  else if (landed) introText = "착륙했습니다. 임무 결과에서 비행 경로와 촬영 기록을 확인할 수 있습니다.";
  if (intro.textContent !== introText) intro.textContent = introText;
  const startupMeter = byId("startup-meter");
  startupMeter.hidden = !startup.total;
  if (startup.total) {
    if (startupMeter.max !== startup.total) startupMeter.max = startup.total;
    if (startupMeter.value !== startup.done) startupMeter.value = startup.done;
    startupMeter.classList.toggle("failed", startup.failed);
  }
  byId("planned-summary").hidden = active;
  byId("map-help").hidden = active;
  form.hidden = active;
  byId("flight-dock").hidden = !active;
  byId("mission-run").hidden = !active;
  byId("flight-progress").hidden = !active || Boolean(startup.current);
  const homeLabel = active ? "현재 비행 보기" : "임무 관제";
  setText(byId("home-primary-label"), homeLabel);
  if (active && previousHomeRunActive === false) pulseHomeAction();
  if (state) previousHomeRunActive = active;
  if (active) {
    setText(byId("run-id"), "#" + run.id);
    setText(byId("active-target"), "N " + meters(run.north) + " / E " + meters(run.east));
    setText(byId("active-altitude"), meters(run.altitude));
  }
  renderSteps(run);

  inputs.forEach(input => {
    const disabled = active || busy;
    if (input.disabled !== disabled) input.disabled = disabled;
  });
  mapControls.update({
    active, position: markerPosition, canSelect: !active && !busy,
    targetArea: state?.target_area, resetView: active && runChanged,
  });
  missionControls.lockInputs(active || busy);
  missionControls.setTestMission(state?.capture_test_mission);
  renderLiveCapture(run, runChanged);
  const captureState = byId("mission-capture-state");
  const captureLabel = typeof state?.capture_enabled === "boolean" ? (state.capture_enabled ? "켜짐" : "꺼짐") : "확인 중";
  if (captureState.textContent !== captureLabel) captureState.textContent = captureLabel;
  byId("return").hidden = !active || !run?.can_return || returning || pendingReturn;
  byId("return").disabled = !run?.can_return || busy || networkError;
  const returnStatus = byId("return-status");
  returnStatus.hidden = !returning && !pendingReturn;
  setText(returnStatus, returning ? "출발점으로 돌아가는 중입니다." : "PX4에서 귀환 요청을 확인하는 중입니다.");
  const stop = byId("stop");
  stop.hidden = !active;
  stop.disabled = !active || busy || networkError || phase === "stopping";
  stop.classList.toggle("danger", !landed);
  setText(stop, landed ? "시뮬레이션 닫기" : "시뮬레이션 종료");
  const landedResult = byId("landed-result");
  landedResult.hidden = !landed;
  if (landed) landedResult.href = "#run/" + runId;

  renderHomeRequestError(networkError);
  const networkMessage = networkError ? "서버 연결이 끊겨 다시 연결하는 중입니다." : "";
  operationNotice.toggleAttribute("data-home-request-duplicate", Boolean(!actionError && networkMessage));
  const databaseMessage = state && !state.database ? "로컬 MySQL 연결을 확인해 주세요." : "";
  const message = actionError || networkMessage
    || (!startup.failed && run?.message)
    || (state?.external_run ? "터미널에서 시작한 시뮬레이션이 이미 실행 중입니다." : "")
    || (state && !state.launcher ? "시뮬레이션 실행 도구를 찾지 못했습니다." : "")
    || databaseMessage;
  renderOperationNotice(message, {
    error: Boolean(actionError || networkError || badPhases.has(phase)),
    pastRun: Boolean(!active && run?.message && message === run.message),
    connection: Boolean(message && (message === networkMessage || message === databaseMessage)),
  });
  renderPosition(positionData, point, returning);
  const nav = telemetry?.nav;
  const modeLabel = nav === 5 && telemetry.rtl_requested ? "수동 요청 귀환 (RTL)" : modes[nav];
  setText(byId("mode"), Number.isInteger(nav) ? modeLabel || "PX4 " + nav : "—");
  setText(byId("mode-hint"), telemetry?.fixed_wing ? "고정익"
    : telemetry?.armed && !telemetry.transitioning ? "멀티콥터" : telemetry ? "PX4" : "비행 정보 대기 중");
  renderRecent();
  requestMapDraw(true);
}

function validateTarget(active) {
  const { invalid, issue, ready } = targetInput();
  const feedback = byId("mission-target-feedback");
  if (feedback.textContent !== issue) feedback.textContent = issue;
  feedback.hidden = !issue || active;
  inputs.forEach((input, index) => {
    const invalidValue = !active && invalid[index];
    if (invalidValue && !input.hasAttribute("aria-invalid")) input.setAttribute("aria-invalid", "true");
    else if (!invalidValue && input.hasAttribute("aria-invalid")) input.removeAttribute("aria-invalid");
  });
  missionControls.setTargetValid(ready && Boolean(state?.database) && !networkError);
  const start = byId("start");
  const disabled = !ready || !state?.database || !state?.launcher
    || state.external_run || active || busy || networkError;
  if (start.disabled !== disabled) start.disabled = disabled;
}

function measureMapLayout() {
  const canvasRect = canvas.getBoundingClientRect();
  if (!canvasRect.width || !canvasRect.height) return undefined;

  const panels = {};
  for (const [name, panel] of Object.entries(mapPanels)) {
    if (panel.hidden) continue;
    const rect = panel.getBoundingClientRect();
    if (rect.width && rect.height) {
      panels[name] = { x: rect.left - canvasRect.left, y: rect.top - canvasRect.top, width: rect.width, height: rect.height };
    }
  }
  const { summary, progress, preview, controls, legend } = panels;
  const edge = 30;
  const frame = {
    left: summary ? summary.x + summary.width + edge : edge,
    right: (preview?.x ?? canvasRect.width) - edge,
    top: (progress ? progress.y + progress.height : 0) + edge,
    bottom: Math.min(controls?.y ?? canvasRect.height, legend?.y ?? canvasRect.height) - edge,
  };
  const hasSideRoom = frame.right - frame.left >= 180 && frame.bottom - frame.top >= 100;
  return { frame: hasSideRoom ? frame : undefined, panels: Object.values(panels) };
}

function draw({ updateControls = true } = {}) {
  const run = state?.run;
  const area = state?.target_area;
  const north = run?.active ? run.north : byId("north").valueAsNumber;
  const east = run?.active ? run.east : byId("east").valueAsNumber;
  const inArea = !area || (north >= area.north_min && north <= area.north_max
    && east >= area.east_min && east <= area.east_max);
  const target = (inArea || run?.active) && [east, north].every((value) => Math.abs(value) <= coordinateLimit)
    ? [east, north] : null;
  const returning = run?.phase === "returning" && markerPosition !== null && !positionStale;
  const route = run?.active || (north === run?.north && east === run?.east) ? track : emptyTrack;
  if (updateControls) {
    validateTarget(Boolean(run?.active));
    byId("area-key").hidden = !area;
    byId("map-area").hidden = !area;
    const distance = target ? Math.hypot(...target) : NaN;
    setText(byId("planned-distance"), distance >= 1000 ? (distance / 1000).toFixed(2) + " km" : meters(distance));
    byId("track-key").hidden = route.length < 2;
    byId("return-key").hidden = !returning;
    missionControls.refreshReset(inputs.some((input) => input.value !== input.defaultValue));
  }
  if (mapLayoutDirty) {
    mapLayout = measureMapLayout();
    mapLayoutDirty = false;
  }
  const plot = drawFlightPlot(canvas, target, route, {
    current: markerPosition, returning, stale: positionStale, camera: mapControls.camera(markerPosition),
    area, imageryStatus: byId("map-imagery-status"), layout: mapLayout, redraw: requestMapDraw,
    liveRun: run?.active ? run.id : null,
  });
  mapControls.setProjection(plot);
  if (homeOriginPending) {
    homeOriginPending = false;
    if (!plot || mission.hidden || !allowMotion.matches) return;
    const [x, y] = plot.map([0, 0]);
    if (x < 0 || x > canvas.clientWidth || y < 0 || y > canvas.clientHeight) return;
    mapHomePulse.getAnimations().forEach(animation => animation.cancel());
    mapHomePulse.style.left = x + "px";
    mapHomePulse.style.top = y + "px";
    mapHomePulse.animate([
      { opacity: 0, scale: .54 },
      { opacity: .72, scale: .78, offset: .33 },
      { opacity: 0, scale: 1.25 },
    ], { duration: 500, delay: 270, easing: "ease-out" });
  }
}

function receiveStatus(payload) {
  if (!Number.isSafeInteger(payload.revision) || payload.revision < statusRevision) return false;
  if (payload.revision === statusRevision && !networkError) return false;
  statusRevision = payload.revision;
  state = payload;
  networkError = false;
  render({ received: true });
  return true;
}

function statusUnavailable() {
  if (networkError) return;
  networkError = true;
  render();
}

async function loadStatus() {
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP status failed");
    receiveStatus(await response.json());
  } catch {
    if (!state) statusUnavailable();
  }
}

async function post(path, payload) {
  if (busy) return;
  busy = true;
  let accepted = false;
  let status;
  actionError = "";
  render();
  try {
    const response = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Maritime-Control": "1" },
      body: JSON.stringify(payload || {}),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "좌표와 고도를 확인해 주세요.");
    accepted = true;
    status = result.status;
  } catch (error) {
    actionError = error.message || "시뮬레이션 요청을 처리하지 못했습니다.";
  } finally {
    busy = false;
    if (!status || !receiveStatus(status)) render();
  }
  return accepted;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (byId("start").disabled) return;
  try {
    if (await post("/api/runs", readTarget())) {
      missionControls.clearDraft();
      if (document.body.dataset.view === "mission") byId("mission-title").focus({ preventScroll: true });
    }
  } catch (error) {
    actionError = error.message;
    render();
  }
});
form.addEventListener("input", () => draw());
export function loadTargetFromRun(run) {
  if (state?.run?.active || state?.external_run || busy) {
    return "현재 시뮬레이션을 닫은 뒤 설정을 불러올 수 있습니다.";
  }
  if (!["north", "east", "altitude"].every(key => Number.isFinite(run?.[key]))) {
    return "이 실행에 저장된 좌표나 고도를 읽을 수 없습니다.";
  }
  if (networkError || !state?.target_area || !missionControls.loadRunTarget(run)) {
    return "임무 설정이 준비되지 않았습니다. 잠시 뒤 다시 시도해 주세요.";
  }
  actionError = "";
  mapControls.resetView();
  location.hash = "mission";
  return "";
}

byId("return").addEventListener("click", () => { if (state?.run) post(`/api/runs/${state.run.id}/return`); });
byId("stop").addEventListener("click", () => {
  const run = state?.run;
  if (!run?.active) return;
  stopRunId = run.id;
  const landed = run.phase === "landed";
  byId("stop-title").textContent = landed ? "시뮬레이션을 닫을까요?" : "시뮬레이션을 종료할까요?";
  byId("stop-description").textContent = landed ? "착륙한 임무의 비행 경로와 촬영 기록은 실행 이력에서 볼 수 있습니다." : "진행 중인 비행이 종료됩니다.";
  const confirm = byId("stop-confirm");
  confirm.textContent = landed ? "시뮬레이션 닫기" : "시뮬레이션 종료";
  confirm.classList.toggle("danger", !landed);
  stopDialog.returnValue = "";
  stopDialog.showModal();
});
stopDialog.addEventListener("close", () => {
  if (stopDialog.returnValue === "stop" && state?.run?.id === stopRunId && state.run.active) {
    post(`/api/runs/${stopRunId}/stop`);
  }
  stopRunId = undefined;
});
const plotSize = new ResizeObserver(() => {
  mapLayoutDirty = true;
  requestMapDraw();
});
plotSize.observe(canvas);
for (const panel of Object.values(mapPanels)) plotSize.observe(panel);

byId("home-retry-status").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await loadStatus();
  } finally {
    button.disabled = false;
  }
});
loadStatus();
const statusStream = new EventSource("/api/status/events");
statusStream.onmessage = (event) => receiveStatus(JSON.parse(event.data));
statusStream.onerror = statusUnavailable;
