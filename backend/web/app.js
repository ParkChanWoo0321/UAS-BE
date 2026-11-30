import { drawFlightPlot } from "./chart.js?v=alt-workflow";
import { createMapControls } from "./map-controls.js?v=alt-workflow";
import { createMissionControls } from "./missions.js?v=alt-capture-checks";
import { renderCaptureStatus } from "./capture-status.js";
import { phases, goodPhases, badPhases } from "./run-status.js?v=alt-run-records";
import { createFlightCamera } from "./live-camera.js?v=alt-camera-viewer";

const byId = (id) => document.getElementById(id);
const form = byId("mission-form");
const inputs = ["north", "east", "altitude"].map(byId);
const canvas = byId("track");
const allowMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const positionTransitionMs = 220;
const coordinateLimit = 3.402823466e38;
const stopDialog = byId("stop-dialog");
const px4Connection = byId("connection");
const databaseConnection = byId("db-status");
const flightCamera = createFlightCamera(byId("mission"));
let stopRunId;
const track = [];
const steps = Array.from(document.querySelectorAll("[data-step]"));
const startupSteps = Array.from(document.querySelectorAll("[data-startup]"));
const observed = new Set();
const modes = { 0: "수동", 1: "고도 제어", 2: "위치 제어", 3: "자동 임무", 4: "대기 비행",
  5: "자동 귀환 (RTL)", 14: "Offboard", 17: "이륙", 18: "착륙", 22: "VTOL 이륙" };
const format = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
let state = null;
let trackedId = null;
let lastPosition = null;
let lastPositionAt = null;
let markerPosition = null;
let positionStale = false;
let positionFrame = 0;
let busy = false;
let revision = 0;
let networkError = false;
let actionError = "";

function readTarget() {
  const target = Object.fromEntries(inputs.map((input) => [input.name, input.valueAsNumber]));
  if (Object.values(target).some((value) => !Number.isFinite(value)) || target.altitude <= 0.1) {
    throw new Error("좌표는 숫자로, 고도는 0.1 m보다 큰 값으로 입력해 주세요.");
  }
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
    return [east, north];
  },
  allowMotion,
});
byId("area-key").addEventListener("click", () => mapControls.showArea());

function meters(value) {
  return Number.isFinite(value) ? `${format.format(value)} m` : "—";
}

function badge(element, text, tone) {
  if (element.dataset.value === text && element.dataset.tone === tone) return;
  element.dataset.value = text;
  element.dataset.tone = tone;
  element.classList.toggle("good", tone === "good");
  element.classList.toggle("bad", tone === "bad");
  element.replaceChildren(document.createElement("span"), document.createTextNode(text));
}

function setConnection(element, text, tone) {
  const label = element.querySelector(".connection-state");
  if (label.textContent !== text) label.textContent = text;
  if (element.dataset.tone !== tone) element.dataset.tone = tone;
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
  else setConnection(px4Connection, "연결 대기", "idle");
}

function currentPosition(telemetry) {
  if (!telemetry?.position_valid) return null;
  const point = [telemetry.east, telemetry.north];
  return point.every(Number.isFinite) ? point : null;
}

function updateMapPosition(point, active) {
  if (point && point[0] === lastPosition?.[0] && point[1] === lastPosition?.[1]) {
    positionStale = false;
    return;
  }

  window.cancelAnimationFrame(positionFrame);
  const from = markerPosition;
  const animate = point && from && !positionStale && allowMotion.matches && canvas.clientWidth > 0;
  positionStale = Boolean(active && !point && lastPosition);
  if (point) lastPosition = point;
  if (!animate) {
    markerPosition = positionStale ? lastPosition : point;
    return;
  }

  const start = performance.now();
  function move(now) {
    const progress = allowMotion.matches && canvas.clientWidth > 0
      ? Math.min(1, Math.max(0, (now - start) / positionTransitionMs)) : 1;
    markerPosition = progress === 1 ? point : from.map((value, index) =>
      value + (point[index] - value) * progress);
    draw({ updateControls: false });
    if (progress < 1) positionFrame = window.requestAnimationFrame(move);
  }
  positionFrame = window.requestAnimationFrame(move);
}

function renderRecent() {
  const recent = state?.history?.find(item => !item.active);
  const link = byId("home-recent");
  link.hidden = !recent;
  if (recent) link.href = "#run/" + recent.id;
}

function renderStartup(run) {
  const checklist = byId("startup-steps");
  const preflight = run?.telemetry?.preflight;
  const failed = preflight?.stage === "failed";
  const preparing = Boolean(run?.active && (preflight?.stage === "checking" || ["launching", "waiting", "arming"].includes(run.phase)));
  checklist.hidden = !preparing && !failed;
  if (checklist.hidden) return { failed: false, current: "" };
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
  return { failed, current: current?.textContent || "" };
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
    step.querySelector(".step-status").textContent = label;
  });
}

function render({ received = false } = {}) {
  const run = state?.run;
  const active = Boolean(run?.active);
  const phase = run?.phase;
  const telemetry = active && run.connected && !networkError && phase !== "signal_lost" ? run.telemetry : null;
  const runId = run?.id ?? null;
  flightCamera.setRun(active ? runId : null);
  if (runId !== trackedId) {
    trackedId = runId;
    track.length = 0;
    lastPosition = markerPosition = null;
    lastPositionAt = null;
    positionStale = false;
    observed.clear();
    if (active) inputs.forEach((input) => { input.value = run[input.name]; });
  }
  const point = currentPosition(telemetry);
  const restored = positionStale && point;
  if (point) {
    if (received) lastPositionAt = Date.now();
    const last = track.at(-1);
    if (!last || Math.hypot(last[0] - point[0], last[1] - point[1]) >= 0.8) {
      track.push(point);
      if (track.length > 1600) track.splice(1, 1);
    }
  }

  updateMapPosition(point, active);
  renderConnections(run);
  if (restored && allowMotion.matches) {
    px4Connection.animate([
      { backgroundColor: "#3a776a87", boxShadow: "0 0 14px #91ebd54a" },
      { backgroundColor: "transparent", boxShadow: "none" }
    ], { duration: 650, easing: "ease-out" });
  }

  const returning = active && phase === "returning";
  const pendingReturn = active && !returning && phase !== "landed"
    && Boolean(run?.return_pending || telemetry?.rtl_requested);
  const startup = renderStartup(run);
  const label = startup.failed ? "준비 점검 실패" : startup.current ? startup.current + " 중"
    : active || badPhases.has(phase) ? phases[phase] || phase : "비행 대기";
  badge(byId("phase"), label, goodPhases.has(phase) && !returning && active ? "good" : badPhases.has(phase) ? "bad" : "");
  const intro = byId("operation-intro");
  intro.hidden = !active && !startup.failed;
  intro.classList.toggle("error", startup.failed);
  let introText = "PX4 비행 정보를 기다리는 중입니다.";
  if (point) introText = returning ? "지도에 출발점까지 직선을 표시합니다." : "기체 위치와 비행 단계를 갱신하고 있습니다.";
  if (positionStale) introText = "위치 갱신이 멈춰 마지막 확인 위치를 표시합니다.";
  else if (networkError || phase === "signal_lost") introText = "연결이 복구되면 비행 정보를 다시 표시합니다.";
  else if (startup.current) introText = "필수 준비 점검이 끝나면 이륙을 승인합니다.";
  if (startup.failed) introText = run.message || "준비 점검에 실패해 이륙을 승인하지 않았어요.";
  if (intro.textContent !== introText) intro.textContent = introText;
  byId("planned-summary").hidden = active;
  byId("map-help").hidden = active;
  form.hidden = active;
  byId("flight-dock").hidden = !active;
  byId("mission-run").hidden = !active;
  byId("flight-progress").hidden = !active || Boolean(startup.current);
  const homeAction = byId("home-primary");
  const homeLabel = active ? "현재 비행 보기" : "임무 관제";
  if (homeAction.textContent !== homeLabel) homeAction.textContent = homeLabel;
  if (active) {
    byId("run-id").textContent = "#" + run.id;
    byId("active-target").textContent = "N " + meters(run.north) + " / E " + meters(run.east);
    byId("active-altitude").textContent = meters(run.altitude);
  }
  renderSteps(run);

  inputs.forEach((input) => { input.disabled = active || busy; });
  mapControls.update({ active, position: markerPosition, canSelect: !active && !busy, targetArea: state?.target_area });
  missionControls.lockInputs(active || busy);
  missionControls.setTestMission(state?.capture_test_mission);
  renderCaptureStatus(byId("live-capture-status"), active ? run.telemetry?.capture : null,
    { enabled: state?.capture_enabled });
  byId("return").hidden = !active || !run?.can_return || returning || pendingReturn;
  byId("return").disabled = !run?.can_return || busy || networkError;
  const returnStatus = byId("return-status");
  returnStatus.hidden = !returning && !pendingReturn;
  returnStatus.textContent = returning ? "출발점으로 돌아가는 중입니다." : "PX4에서 귀환 요청을 확인하는 중입니다.";
  byId("stop").hidden = !active;
  byId("stop").disabled = !active || busy || networkError || run.phase === "stopping";

  const message = actionError || (networkError ? "서버 연결이 끊겨 다시 연결하는 중입니다." : "")
    || (!startup.failed && run?.message)
    || (state?.external_run ? "터미널에서 시작한 시뮬레이션이 이미 실행 중입니다." : "")
    || (state && !state.launcher ? "시뮬레이션 실행 도구를 찾지 못했습니다." : "")
    || (state && !state.database ? "로컬 MySQL 연결을 확인해 주세요." : "");
  const notice = byId("message");
  if (notice.textContent !== message) notice.textContent = message;
  notice.classList.toggle("error", Boolean(actionError || networkError || badPhases.has(phase)));
  notice.classList.toggle("past-run", Boolean(!active && run?.message && message === run.message));
  notice.hidden = !message;
  const position = positionStale ? lastPosition : point;
  byId("position-title").textContent = positionStale ? "마지막 확인 위치" : "현재 위치";
  byId("position").textContent = position ? "N " + format.format(position[1]) + " / E " + format.format(position[0]) : "—";
  const seconds = lastPositionAt === null ? null : Math.max(0, Math.floor((Date.now() - lastPositionAt) / 1000));
  byId("position-note").textContent = positionStale && seconds !== null ? "마지막 수신 " + seconds + "초 전" : "출발점 기준 · m";
  byId("height").textContent = meters(telemetry?.altitude);
  byId("distance-title").textContent = returning ? "출발점까지" : "목표점까지";
  byId("distance").textContent = meters(returning ? telemetry?.home_distance : telemetry?.target_distance);
  byId("mode").textContent = !Number.isInteger(telemetry?.nav) ? "—"
    : modes[telemetry.nav] || "PX4 " + telemetry.nav;
  byId("mode-hint").textContent = telemetry?.fixed_wing ? "고정익"
    : telemetry?.armed && !telemetry.transitioning ? "멀티콥터" : telemetry ? "PX4" : "비행 정보 대기 중";
  renderRecent();
  draw();
}

function validateTarget(north, east, area, active) {
  const invalid = [
    !Number.isFinite(north) || Boolean(area && (north < area.north_min || north > area.north_max)),
    !Number.isFinite(east) || Boolean(area && (east < area.east_min || east > area.east_max)),
    !Number.isFinite(inputs[2].valueAsNumber) || inputs[2].valueAsNumber <= 0.1,
  ];
  const feedback = byId("mission-target-feedback");
  const issue = invalid[0] || invalid[1] ? "목표점을 지도에 표시된 임무 설정 범위 안에 지정해 주세요."
    : invalid[2] ? "고도는 0.1 m보다 큰 값으로 입력해 주세요." : "";
  if (feedback.textContent !== issue) feedback.textContent = issue;
  feedback.hidden = !issue || active;
  inputs.forEach((input, index) => {
    if (!active && invalid[index]) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  });
  byId("start").disabled = Boolean(issue) || !area || !state?.database || !state?.launcher
    || state.external_run || active || busy || networkError;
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
  const route = run?.active || (north === run?.north && east === run?.east) ? track : [];
  if (updateControls) {
    validateTarget(north, east, area, Boolean(run?.active));
    byId("area-key").hidden = !area;
    const distance = target ? Math.hypot(...target) : NaN;
    byId("planned-distance").textContent = distance >= 1000 ? (distance / 1000).toFixed(2) + " km" : meters(distance);
    byId("track-key").hidden = route.length < 2;
    byId("return-key").hidden = !returning;
    missionControls.refreshReset(inputs.some((input) => input.value !== input.defaultValue));
  }
  const plot = drawFlightPlot(canvas, target, route, {
    current: markerPosition, returning, stale: positionStale, camera: mapControls.camera(markerPosition),
    area,
  });
  mapControls.setProjection(plot);
}

async function refresh() {
  const request = ++revision;
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP status failed");
    const payload = await response.json();
    if (request !== revision) return;
    state = payload;
    networkError = false;
  } catch {
    if (request !== revision) return;
    networkError = true;
  }
  render({ received: !networkError });
}

async function post(path, payload) {
  if (busy) return;
  busy = true;
  let accepted = false;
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
  } catch (error) {
    actionError = error.message || "시뮬레이션 요청을 처리하지 못했습니다.";
  } finally {
    busy = false;
    await refresh();
  }
  return accepted;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (byId("start").disabled) return;
  try {
    if (await post("/api/runs", readTarget()) && document.body.dataset.view === "mission") {
      byId("mission-title").focus({ preventScroll: true });
    }
  } catch (error) {
    actionError = error.message;
    render();
  }
});
form.addEventListener("input", () => draw());
byId("return").addEventListener("click", () => { if (state?.run) post(`/api/runs/${state.run.id}/return`); });
byId("stop").addEventListener("click", () => {
  const run = state?.run;
  if (!run?.active) return;
  stopRunId = run.id;
  stopDialog.returnValue = "";
  stopDialog.showModal();
});
stopDialog.addEventListener("close", () => {
  if (stopDialog.returnValue === "stop" && state?.run?.id === stopRunId && state.run.active) {
    post(`/api/runs/${stopRunId}/stop`);
  }
  stopRunId = undefined;
});
const plotSize = new ResizeObserver(() => draw());
plotSize.observe(canvas);

async function poll() {
  await refresh();
  window.setTimeout(poll, 1100);
}
poll();
