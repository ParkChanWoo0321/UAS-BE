import { drawFlightPlot } from "./chart.js?v=port-activity";
import { openCaptureVideo } from "./capture-player.js?v=alt-video-name";
import { renderCaptureStatus } from "./capture-status.js?v=alt-desktop-review";
import { phases, goodPhases, badPhases } from "./run-status.js?v=alt-run-records";

const byId = id => document.getElementById(id);
const section = byId("run-detail");
const content = byId("run-detail-content");
const map = byId("run-track");
const pulse = byId("run-capture-pulse");
const list = byId("run-capture-list");
const status = byId("run-detail-status");
const captureStatus = byId("run-capture-status");
const preview = byId("run-capture-preview");
const entryPhoto = byId("run-entry-photo");
const watch = byId("run-watch");
const reuse = byId("run-reuse");
const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "medium" });
const time = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const pageSize = 4;
let requestNumber = 0;
let captureRequest = 0;
let run;
let segments = [];
let track = [];
let selected;
let page = 0;
let total = 0;
let captureEvents = [];
let captureItems = [];
let loadedCapturePage = null;
let loadTarget;

const preflightLabels = {
  docker_ready: "시뮬레이션 환경 준비 완료", gazebo_ready: "Gazebo 응답 확인",
  px4_ready: "PX4 연결", position_ready: "위치 확인", px4_checks_ready: "PX4 이륙 전 점검 통과",
  desktop_ready: "Gazebo 화면 준비", camera_ready: "카메라 영상 확인",
  model_ready: "감지 모델 실행 확인", capture_storage_ready: "촬영 시험 저장 완료",
  authorization_saved: "이륙 승인 저장",
};
const flightLabels = {
  takeoff: "이륙 단계 진입",
  transition: "고정익 전환 완료", cruise: "고정익 순항", patrol: "순찰 시작",
  returning: "귀환 시작", landed: "착륙 확인",
};

function timelineItem(event) {
  const item = document.createElement("li");
  const title = document.createElement(event.href ? "a" : "strong");
  if (event.href) {
    title.href = event.href;
    title.dataset.capture = event.captureId;
    title.addEventListener("click", click => {
      if (location.hash !== event.href || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return;
      click.preventDefault();
      selectCapture(event.captureId);
    });
  }
  title.textContent = event.name;
  const stamp = document.createElement(event.at ? "time" : "span");
  if (event.at) {
    stamp.dateTime = event.at;
    stamp.title = date.format(new Date(event.at));
  }
  stamp.textContent = event.at ? time.format(new Date(event.at)) : "시각 기록 없음";
  item.append(title, stamp);
  return item;
}

function renderTimeline(entry) {
  const milestones = entry.telemetry?.milestones || {};
  const observed = new Set(entry.telemetry?.observed_phases || []);
  const entriesFor = labels => Object.entries(labels)
    .filter(([key]) => milestones[key] || observed.has(key))
    .map(([key, name]) => ({ name, at: milestones[key] }));
  const checks = entriesFor(preflightLabels);
  const events = [{ name: "실행 요청", at: entry.started_at }, ...entriesFor(flightLabels)];
  const historyFilter = new URLSearchParams(location.hash.split("?")[1]).get("back");
  captureEvents.forEach((capture, index) => events.push({
    name: "선박 촬영 " + number.format(index + 1), at: capture.captured_at,
    captureId: capture.id,
    href: "#run/" + entry.id + "?" + new URLSearchParams({
      capture: capture.id, ...(historyFilter ? { back: historyFilter } : {}),
    }),
  }));
  if (!entry.active && ["failed", "stopped", "interrupted"].includes(entry.phase)) {
    events.push({ name: phases[entry.phase], at: entry.updated_at });
  }
  events.sort((a, b) => (a.at ? Date.parse(a.at) : Infinity) - (b.at ? Date.parse(b.at) : Infinity));
  byId("run-timeline-list").replaceChildren(...events.map(timelineItem));
  byId("run-preflight").open = false;
  byId("run-preflight").hidden = !checks.length;
  byId("run-preflight-count").textContent = number.format(checks.length) + "개 항목";
  byId("run-preflight-list").replaceChildren(...checks.map(timelineItem));
}

async function get(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(typeof error.detail === "string" ? error.detail : "기록을 불러오지 못했습니다.");
  }
  return response.json();
}

function point(item) {
  const coordinates = [item?.east, item?.north];
  return coordinates.every(Number.isFinite) ? coordinates : null;
}

function coordinates(north, east) {
  return "N " + number.format(north) + " m / E " + number.format(east) + " m";
}

function draw(highlight = false) {
  if (section.hidden || !run || content.hidden) return;
  const capture = point(selected?.position);
  const plot = drawFlightPlot(map, point(run), track, { segments, capture });
  byId("run-capture-key").hidden = !capture;
  if (!highlight || !plot || !capture || !motion.matches) return;
  const [x, y] = plot.map(capture);
  pulse.getAnimations().forEach(animation => animation.cancel());
  pulse.style.left = x + "px";
  pulse.style.top = y + "px";
  pulse.animate([{ opacity: .9, scale: .65 }, { opacity: 0, scale: 1.6 }], {
    duration: 460, easing: "ease-out",
  });
}

function showCapture(item, highlight) {
  selected = item;
  preview.hidden = !item;
  for (const choice of list.querySelectorAll(".capture-choice")) {
    choice.setAttribute("aria-pressed", String(choice.dataset.capture === item?.id));
  }
  for (const link of byId("run-timeline-list").querySelectorAll("[data-capture]")) {
    if (link.dataset.capture === item?.id) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  if (item) {
    const url = "/api/captures/" + item.run_id + "/" + item.id;
    byId("run-capture-photo").src = url + "/photo";
    entryPhoto.src = url + "/photo";
    entryPhoto.hidden = false;
    byId("run-photo-original").href = url + "/photo";
    const videoTitle = byId("run-capture-video-name");
    videoTitle.hidden = !item.video_name;
    videoTitle.textContent = item.video_name || "";
    byId("run-capture-caption").textContent = "선박 " + item.boats + "척 감지 · " + date.format(new Date(item.captured_at));
    const position = item.position;
    byId("run-capture-location").textContent = position
      ? coordinates(position.north, position.east) + " · 고도 " + number.format(position.altitude) + " m" : "";
    watch.hidden = !item.has_video;
  }
  if (!item) entryPhoto.hidden = true;
  const mapSelection = byId("run-track-capture");
  mapSelection.hidden = !point(item?.position);
  mapSelection.textContent = mapSelection.hidden ? "" : "선택한 촬영 위치 · " + coordinates(item.position.north, item.position.east);
  draw(highlight);
}

function revealCapture() {
  if (!selected || section.hidden) return;
  const atSideOfMap = map.getBoundingClientRect().right < preview.getBoundingClientRect().left;
  const target = atSideOfMap ? section.querySelector(".run-record-grid") : preview;
  preview.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: motion.matches ? "smooth" : "instant", block: "start" });
}

function captureChoice(item) {
  const row = document.createElement("li");
  const button = document.createElement("button");
  const image = document.createElement("img");
  const caption = document.createElement("time");
  button.type = "button";
  button.className = "capture-choice";
  button.dataset.capture = item.id;
  button.setAttribute("aria-controls", "run-capture-preview");
  const detection = time.format(new Date(item.captured_at)) + " · 선박 " + item.boats + "척 감지";
  button.setAttribute("aria-label", item.video_name ? item.video_name + " · " + detection : detection);
  image.src = "/api/captures/" + item.run_id + "/" + item.id + "/photo";
  image.alt = "";
  image.loading = "lazy";
  caption.dateTime = item.captured_at;
  caption.textContent = time.format(new Date(item.captured_at));
  button.append(image);
  if (item.video_name) {
    const name = document.createElement("span");
    name.className = "capture-choice-name";
    name.title = name.textContent = item.video_name;
    button.append(name);
  }
  button.append(caption);
  button.addEventListener("click", () => showCapture(item, true));
  row.append(button);
  return row;
}

async function loadCaptures(requested = null, reveal = false) {
  const version = ++captureRequest;
  const runId = run.id;
  captureStatus.textContent = "촬영 기록을 불러오는 중입니다.";
  captureStatus.classList.remove("error");
  loadedCapturePage = null;
  captureItems = [];
  list.replaceChildren();
  byId("run-capture-pagination").hidden = true;
  showCapture(null, false);
  try {
    const query = new URLSearchParams({ run_id: runId, offset: page * pageSize, limit: pageSize });
    const result = await get("/api/captures?" + query);
    let item = result.items.find(entry => entry.id === requested);
    if (!item && requested) {
      item = await get("/api/captures/" + runId + "/" + encodeURIComponent(requested)).catch(() => null);
    }
    if (version !== captureRequest || section.hidden) return;
    total = result.total;
    if (page && page * pageSize >= total) {
      page = Math.max(0, Math.ceil(total / pageSize) - 1);
      return loadCaptures(requested, reveal);
    }
    captureItems = result.items;
    loadedCapturePage = page;
    list.replaceChildren(...captureItems.map(captureChoice));
    showCapture(item || captureItems[0], Boolean(item && requested));
    captureStatus.textContent = requested && !item ? "선택한 촬영 기록을 찾을 수 없습니다."
      : total ? "" : "이 임무에서 저장된 촬영 기록이 없습니다.";
    const pages = Math.max(1, Math.ceil(total / pageSize));
    byId("run-capture-pagination").hidden = pages <= 1;
    byId("run-capture-page").textContent = (page + 1) + " / " + pages;
    byId("run-capture-prev").disabled = page === 0;
    byId("run-capture-next").disabled = page + 1 >= pages;
    if (item && reveal) revealCapture();
  } catch (error) {
    if (version !== captureRequest || section.hidden) return;
    captureStatus.textContent = error.message;
    captureStatus.classList.add("error");
  }
}

function selectCapture(requested = null) {
  const index = captureEvents.findIndex(item => item.id === requested);
  page = index < 0 ? 0 : Math.floor((captureEvents.length - 1 - index) / pageSize);
  const item = requested ? captureItems.find(entry => entry.id === requested) : captureItems[0];
  if (item && loadedCapturePage === page) {
    showCapture(item, Boolean(requested));
    if (requested) revealCapture();
    return;
  }
  return loadCaptures(requested, Boolean(requested));
}

export async function openRun(id, capture, { sameRun = false, reuseTarget } = {}) {
  loadTarget = reuseTarget;
  const requested = /^[a-f0-9]{32}$/i.test(capture ?? "") ? capture.toLowerCase() : null;
  if (sameRun && String(run?.id) === id) return selectCapture(requested);
  const version = ++requestNumber;
  ++captureRequest;
  run = null;
  selected = null;
  page = total = 0;
  loadedCapturePage = null;
  captureItems = [];
  content.hidden = true;
  entryPhoto.hidden = true;
  entryPhoto.removeAttribute("src");
  reuse.hidden = true;
  status.classList.remove("error");
  status.textContent = "임무 결과를 불러오는 중입니다.";
  byId("run-detail-title").textContent = "임무 결과 · #" + id;
  try {
    const result = await get("/api/runs/" + id);
    if (version !== requestNumber || section.hidden) return;
    run = result.run;
    captureEvents = result.capture_events ?? [];
    segments = result.segments.map(part => part.map(point).filter(Boolean)).filter(part => part.length);
    track = segments.flat();
    const badge = byId("run-detail-phase");
    badge.textContent = phases[run.phase] || run.phase;
    badge.classList.toggle("good", goodPhases.has(run.phase));
    badge.classList.toggle("bad", badPhases.has(run.phase));
    byId("run-detail-target").textContent = coordinates(run.north, run.east);
    byId("run-detail-altitude").textContent = number.format(run.altitude) + " m";
    byId("run-detail-capture-count").textContent = number.format(captureEvents.length) + "건";
    byId("run-detail-start").textContent = date.format(new Date(run.started_at));
    byId("run-detail-message").textContent = run.message || "";
    renderTimeline(run);
    renderCaptureStatus(byId("result-capture-status"), run.telemetry?.capture, { captures: captureEvents });
    byId("run-track-count").textContent = result.point_count ? "위치 " + number.format(result.point_count) + "건" : "";
    byId("run-track-key").hidden = !track.length;
    byId("run-track-note").textContent = track.length ? "" : "저장된 비행 경로가 없습니다.";
    byId("run-all-captures").href = "#captures?run_id=" + id;
    status.textContent = "";
    content.hidden = false;
    reuse.hidden = !loadTarget;
    draw();
    await selectCapture(requested);
  } catch (error) {
    if (version !== requestNumber || section.hidden) return;
    status.textContent = error.message;
    status.classList.add("error");
  }
}

reuse.addEventListener("click", () => {
  if (!run || !loadTarget) return;
  const error = loadTarget(run);
  status.textContent = error;
  status.classList.toggle("error", Boolean(error));
});
watch.addEventListener("click", () => {
  if (!selected?.has_video) return;
  openCaptureVideo(selected);
});
byId("run-capture-prev").addEventListener("click", () => { if (page) { page--; loadCaptures(); } });
byId("run-capture-next").addEventListener("click", () => { if ((page + 1) * pageSize < total) { page++; loadCaptures(); } });
new ResizeObserver(() => draw()).observe(map);
