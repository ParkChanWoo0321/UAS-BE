import { openCaptureVideo } from "./capture-player.js?v=alt-video-name";
import { createCaptureZoom } from "./capture-zoom.js?v=capture-photo-transition";

const byId = (id) => document.getElementById(id);
const section = byId("captures");
const status = byId("capture-status");
const gallery = byId("capture-list");
const empty = byId("capture-empty");
const browser = byId("capture-browser");
let photo = byId("capture-photo");
const photoFrame = photo.closest(".capture-frame");
const photoZoom = createCaptureZoom(photoFrame, photo);
const photoError = byId("capture-photo-error");
const photoLoading = byId("capture-photo-loading");
const recordNavigation = byId("capture-record-navigation");
const previousRecord = byId("capture-record-previous");
const nextRecord = byId("capture-record-next");
const recordPosition = byId("capture-record-position");
const previousPage = byId("capture-previous");
const nextPage = byId("capture-next");
const allowMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const original = byId("capture-original");
const watch = byId("capture-watch");
const editName = byId("capture-edit-name");
const nameDialog = byId("capture-name-dialog");
const nameForm = byId("capture-name-form");
const nameInput = byId("capture-name-input");
const nameSubmit = nameForm.querySelector('[type="submit"]');
const nameCancel = byId("capture-name-cancel");
const nameError = byId("capture-name-error");
const nameStatus = byId("capture-name-status");
const train = byId("capture-train");
const trainStatus = byId("capture-train-status");
const trainLink = byId("capture-train-link");
const collectionStatus = byId("capture-collection-status");
const collectionState = byId("capture-collection-state");
const toggle = byId("capture-toggle");
const filterForm = byId("capture-filters");
const filterDate = byId("capture-filter-date");
const filterRun = byId("capture-filter-run");
const clearFilter = byId("capture-filter-clear");
const removeButton = byId("capture-delete");
const deleteDialog = byId("capture-delete-dialog");
const deleteStatus = byId("capture-delete-status");
const captureTime = byId("capture-time");
const date = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "medium", hourCycle: "h23",
});
const measurement = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
const count = new Intl.NumberFormat("ko-KR");
const perPage = 4;
let page = 0;
let filters = new URLSearchParams();
let total = 0;
let revision = 0;
let rendered = "";
let records = [];
let collectionEnabled;
export let captureRouteReady;
let selectedKey;
let requestedPhoto;
let pageRequest;
let editingKey;
let changing = false;
let collectionError = false;
let deleteKey;
let deleting = false;
const importing = new Set();

function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function renderCollection() {
  toggle.disabled = collectionEnabled === undefined || changing;
  toggle.setAttribute("aria-checked", String(collectionEnabled === true));
  const state = changing ? "저장 중"
    : collectionEnabled === undefined ? "확인 중" : collectionEnabled ? "켜짐" : "꺼짐";
  collectionState.textContent = state;
  const message = changing ? "자동 촬영 설정을 저장하는 중입니다."
    : collectionError ? "자동 촬영 설정을 변경하지 못했습니다. 다시 시도해 주세요."
    : "순찰 중 선박을 감지하면 사진과 영상을 저장합니다.";
  collectionStatus.hidden = !collectionError && !changing;
  collectionStatus.classList.toggle("error", collectionError);
  if (collectionStatus.textContent !== message) collectionStatus.textContent = message;
}

function captureKey(item) {
  return item.run_id + "/" + item.id;
}

function recordIndex(key = selectedKey) {
  return records.findIndex(item => captureKey(item) === key);
}

function revealSelected(focus) {
  const choice = gallery.querySelector('[aria-pressed="true"]');
  if (!choice) return;
  if (focus) choice.focus({ preventScroll: true });
  choice.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function renderNavigation() {
  const index = recordIndex();
  const position = index < 0 ? 0 : page * perPage + index + 1;
  const message = position ? count.format(position) + " / " + count.format(total) + "건" : "";
  if (recordPosition.textContent !== message) recordPosition.textContent = message;
  previousRecord.setAttribute("aria-disabled", String(Boolean(pageRequest || !position || position <= 1)));
  nextRecord.setAttribute("aria-disabled", String(Boolean(pageRequest || !position || position >= total)));
  const pages = Math.max(1, Math.ceil(total / perPage));
  byId("capture-pagination").hidden = pages <= 1;
  byId("capture-page").textContent = (page + 1) + " / " + pages;
  previousPage.disabled = Boolean(pageRequest || page === 0);
  nextPage.disabled = Boolean(pageRequest || page + 1 >= pages);
}

function renderTrainingLink(item) {
  const sample = item.training_sample;
  train.hidden = Boolean(sample);
  train.disabled = importing.has(captureKey(item));
  trainLink.hidden = !sample;
  if (sample) {
    trainStatus.classList.remove("error");
    trainStatus.textContent = sample.reviewed ? "라벨 완료" : "검토 대기";
    trainLink.href = "#training?sample=" + sample.sample_id;
    trainLink.textContent = sample.reviewed ? "라벨 편집" : "라벨링 열기";
  } else if (importing.has(captureKey(item))) {
    trainStatus.textContent = "학습 자료에 사진을 추가하는 중입니다.";
  }
}

async function showPhoto(path) {
  if (requestedPhoto?.getAttribute("src") === path) return;
  const next = new Image();
  requestedPhoto = next;
  next.src = path;
  photoFrame.querySelector(".capture-photo-outgoing")?.remove();
  photoError.hidden = true;
  photoLoading.hidden = false;
  photoFrame.setAttribute("aria-busy", "true");
  photoZoom.refresh();

  let ready = true;
  try { await next.decode(); }
  catch { ready = false; }
  if (requestedPhoto !== next) return;

  const previous = photo;
  const fade = ready && previous.naturalWidth && !previous.classList.contains("is-unavailable") && allowMotion.matches;
  next.id = previous.id;
  next.alt = previous.alt;
  next.draggable = false;
  next.classList.toggle("is-unavailable", !ready);
  previous.removeAttribute("id");
  previous.before(next);
  photo = next;
  photoFrame.removeAttribute("aria-busy");
  photoLoading.hidden = true;
  photoError.hidden = ready;
  photoZoom.setPhoto(next);

  if (fade) {
    previous.alt = "";
    previous.setAttribute("aria-hidden", "true");
    previous.classList.add("capture-photo-outgoing");
    previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-out" }).onfinish = () => previous.remove();
  } else previous.remove();
}

function showCapture(item) {
  const changed = selectedKey !== captureKey(item);
  selectedKey = captureKey(item);
  if (changed) {
    nameStatus.textContent = "";
    trainStatus.classList.remove("error");
    trainStatus.textContent = "";
  }
  if (!item.training_sample && !importing.has(selectedKey) && !trainLink.hidden) trainStatus.textContent = "";
  renderTrainingLink(item);
  for (const choice of gallery.querySelectorAll("button")) {
    choice.setAttribute("aria-pressed", String(choice.dataset.key === selectedKey));
  }
  const path = "/api/captures/" + captureKey(item);
  const photoPath = path + "/photo";
  showPhoto(photoPath);
  original.href = photoPath;
  byId("capture-preview-title").textContent = "선박 " + item.boats + "척 감지";
  captureTime.dateTime = item.captured_at;
  captureTime.textContent = date.format(new Date(item.captured_at));
  const run = byId("capture-run");
  run.textContent = "임무 #" + item.run_id + " · 지도에서 보기";
  run.href = "#run/" + item.run_id + "?capture=" + encodeURIComponent(item.id);
  byId("capture-detection").textContent = item.confidence > 0
    ? "YOLO · 신뢰도 " + measurement.format(item.confidence * 100) + "%"
    : "시뮬레이션 영상 분석";
  byId("capture-position").textContent = "N " + measurement.format(item.position.north)
    + " m / E " + measurement.format(item.position.east) + " m · 고도 " + measurement.format(item.position.altitude) + " m";
  removeButton.disabled = deleting || item.delete_ready === false;
  removeButton.title = item.delete_ready === false ? "임시 파일 정리가 끝나면 삭제할 수 있어요." : "";
  watch.hidden = !item.has_video;
  byId("capture-video-metadata").hidden = !item.has_video;
  byId("capture-video-name").textContent = item.video_name || "순찰 영상";
  renderNavigation();
}

editName.addEventListener("click", () => {
  if (pageRequest) return;
  const item = records.find(record => captureKey(record) === selectedKey);
  if (!item?.has_video || nameSubmit.disabled) return;
  editingKey = selectedKey;
  nameInput.value = item.video_name || "";
  nameError.textContent = "";
  nameStatus.textContent = "";
  nameDialog.showModal();
  nameInput.select();
});
nameCancel.addEventListener("click", () => nameDialog.close());
nameDialog.addEventListener("cancel", event => {
  if (nameSubmit.disabled) event.preventDefault();
});
nameForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!editingKey || nameSubmit.disabled) return;
  const key = editingKey;
  const videoName = nameInput.value.trim();
  nameInput.disabled = nameSubmit.disabled = nameCancel.disabled = true;
  nameError.textContent = "";
  try {
    const response = await fetch("/api/captures/" + key + "/video-name", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Maritime-Control": "1" },
      body: JSON.stringify({ video_name: videoName || null }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.detail || "영상 이름을 저장하지 못했습니다.");
    if (nameDialog.open) nameDialog.close();
    if (!section.hidden) {
      renderRecords(records.map(item => captureKey(item) === key ? { ...item, video_name: result.video_name } : item));
      if (selectedKey === key) nameStatus.textContent = "영상 이름을 저장했습니다.";
      refresh();
    }
  } catch (error) {
    if (nameDialog.open) {
      nameError.textContent = error instanceof TypeError ? "연결을 확인한 뒤 다시 시도해 주세요." : error.message;
    }
  } finally {
    nameInput.disabled = nameSubmit.disabled = nameCancel.disabled = false;
    if (nameDialog.open) nameInput.focus();
  }
});

train.addEventListener("click", async () => {
  const key = selectedKey;
  if (!key || pageRequest || importing.has(key)) return;
  importing.add(key);
  train.disabled = true;
  trainLink.hidden = true;
  trainStatus.classList.remove("error");
  trainStatus.textContent = "학습 자료에 사진을 추가하는 중입니다.";
  try {
    const response = await fetch("/api/training/captures/" + key, {
      method: "POST", headers: { "X-Maritime-Control": "1" },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "사진을 추가하지 못했습니다.");
    renderRecords(records.map(item => captureKey(item) === key ? { ...item, training_sample: result.training_sample } : item));
    refresh();
    if (selectedKey === key && !section.hidden) trainLink.focus();
  } catch (error) {
    if (selectedKey === key) {
      trainStatus.classList.add("error");
      trainStatus.textContent = error instanceof TypeError ? "연결을 확인한 뒤 다시 시도해 주세요." : error.message;
    }
  } finally {
    importing.delete(key);
    if (selectedKey === key) train.disabled = false;
  }
});

function record(item) {
  const row = element("li");
  const choice = element("button");
  choice.type = "button";
  choice.className = "capture-choice";
  choice.dataset.key = captureKey(item);
  choice.setAttribute("aria-controls", "capture-preview");
  choice.setAttribute("aria-pressed", String(choice.dataset.key === selectedKey));
  const thumbnail = element("img");
  thumbnail.src = "/api/captures/" + choice.dataset.key + "/photo";
  thumbnail.alt = "";
  thumbnail.loading = "lazy";
  const stamp = date.format(new Date(item.captured_at));
  const timestamp = element("time", stamp);
  timestamp.dateTime = item.captured_at;
  const label = item.training_sample ? item.training_sample.reviewed ? "라벨 완료" : "검토 대기" : "";
  const detection = "선박 " + item.boats + "척 감지";
  const media = item.has_video ? "영상 있음" : "사진만";
  const mission = "임무 #" + item.run_id;
  const name = element("span", item.video_name || detection);
  name.className = "capture-choice-name";
  if (item.video_name) name.title = item.video_name;
  const details = element("span", mission + " · " + media);
  details.className = "capture-choice-meta";
  const info = element("span");
  info.className = "capture-choice-info";
  info.append(name, timestamp, details);
  if (label) {
    const labelState = element("span", label);
    labelState.className = "capture-label-state";
    info.append(labelState);
  }
  choice.setAttribute("aria-label", [item.video_name, detection, stamp, mission, media, label].filter(Boolean).join(" · "));
  choice.append(thumbnail, info);
  choice.addEventListener("click", () => {
    if (!pageRequest) showCapture(item);
  });
  row.append(choice);
  return row;
}

watch.addEventListener("click", () => {
  if (pageRequest) return;
  const item = records.find(record => captureKey(record) === selectedKey);
  if (item?.has_video) openCaptureVideo(item);
});

function renderRecords(items, request) {
  records = items;
  const key = JSON.stringify(items);
  if (key !== rendered) {
    const focusedKey = gallery.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    gallery.replaceChildren(...items.map(record));
    if (focusedKey && !request?.focus) {
      const replacement = [...gallery.querySelectorAll("button")].find((choice) => choice.dataset.key === focusedKey);
      replacement?.focus({ preventScroll: true });
    }
  }
  const item = request ? (request.last ? items.at(-1) : items[0])
    : items.find((entry) => captureKey(entry) === selectedKey) ?? items[0];
  if (!item) {
    selectedKey = undefined;
    requestedPhoto = undefined;
  }
  else if (request || key !== rendered) showCapture(item);
  rendered = key;
  const filtered = filters.size > 0;
  byId("capture-empty-title").textContent = filtered ? "조건에 맞는 촬영 기록이 없습니다" : "아직 촬영 기록이 없습니다";
  byId("capture-empty-note").textContent = filtered ? "촬영 날짜나 실행 번호를 바꿔 보세요." : "순찰 중 선박을 촬영하면 여기에 표시됩니다.";
  byId("capture-list-total").textContent = (filtered ? "검색 " : "전체 ") + count.format(total) + "건";
  empty.hidden = Boolean(total);
  browser.hidden = !items.length;
  renderNavigation();
  if (request?.reveal) revealSelected(request.focus);
}

async function refresh(request, requestedPage = request?.page ?? page) {
  if (section.hidden) {
    if (deleteDialog.open) deleteDialog.close();
    if (nameDialog.open) nameDialog.close();
    return;
  }
  if (deleting || (pageRequest && pageRequest !== request)) return;
  const sequence = ++revision;
  try {
    const query = new URLSearchParams(filters);
    query.set("limit", perPage);
    query.set("offset", requestedPage * perPage);
    const response = await fetch("/api/captures?" + query, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load capture records");
    const result = await response.json();
    if (sequence !== revision || section.hidden) return;
    if (!changing) {
      collectionEnabled = result.collection_enabled;
      renderCollection();
    }
    total = result.total;
    const pages = Math.max(1, Math.ceil(total / perPage));
    if (requestedPage >= pages) return refresh(request, pages - 1);
    page = requestedPage;
    renderRecords(result.items, request);
    status.classList.remove("error");
    if (status.textContent) status.textContent = "";
  } catch {
    if (sequence === revision && !section.hidden) {
      empty.hidden = true;
      status.classList.add("error");
      const message = "촬영 기록을 불러오지 못했습니다. 잠시 후 다시 시도합니다.";
      if (status.textContent !== message) status.textContent = message;
    }
  }
}

removeButton.addEventListener("click", () => {
  if (!selectedKey || removeButton.disabled || pageRequest) return;
  deleteKey = selectedKey;
  deleteDialog.returnValue = "";
  byId("capture-delete-description").textContent =
    captureTime.textContent + " 기록의 사진과 영상 파일을 삭제합니다. 삭제한 기록은 복구할 수 없습니다.";
  deleteDialog.showModal();
});

deleteDialog.addEventListener("close", async () => {
  const target = deleteKey;
  deleteKey = undefined;
  if (deleteDialog.returnValue !== "delete" || !target || deleting) return;

  deleting = true;
  ++revision;
  removeButton.disabled = true;
  deleteStatus.classList.remove("error");
  deleteStatus.textContent = "촬영 기록을 삭제하는 중입니다.";
  let removed = false;
  try {
    const response = await fetch("/api/captures/" + target, {
      method: "DELETE",
      headers: { "X-Maritime-Control": "1" },
    });
    const missing = response.status === 404;
    if (!response.ok && !missing) {
      const error = await response.json().catch(() => ({}));
      throw new Error(typeof error.detail === "string" ? error.detail : "촬영 기록을 삭제하지 못했습니다.");
    }
    if (records.some((item) => captureKey(item) === target)) {
      total = Math.max(0, total - 1);
      renderRecords(records.filter((item) => captureKey(item) !== target));
    }
    deleteStatus.textContent = missing ? "이미 목록에서 사라진 기록입니다."
      : "촬영 기록을 삭제했습니다.";
    removed = true;
  } catch (error) {
    deleteStatus.classList.add("error");
    deleteStatus.textContent = error instanceof TypeError || error instanceof SyntaxError
      ? "촬영 기록을 삭제하지 못했습니다. 연결 상태를 확인해 주세요."
      : error.message;
  } finally {
    deleting = false;
    removeButton.disabled = records.find((item) => captureKey(item) === selectedKey)?.delete_ready === false;
    await refresh();
    if (removed && !section.hidden && (document.activeElement === removeButton || document.activeElement === document.body)) {
      const next = gallery.querySelector('[aria-pressed="true"]') ?? byId("capture-title");
      next.focus({ preventScroll: true });
    }
  }
});

toggle.addEventListener("click", async () => {
  if (changing || collectionEnabled === undefined) return;
  changing = true;
  collectionError = false;
  renderCollection();
  try {
    const response = await fetch("/api/captures/collection", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Maritime-Control": "1" },
      body: JSON.stringify({ enabled: !collectionEnabled }),
    });
    if (!response.ok) throw new Error("Could not update collection status");
    collectionEnabled = (await response.json()).collection_enabled;
  } catch {
    collectionError = true;
  } finally {
    changing = false;
    renderCollection();
    refresh();
  }
});

async function changePage(next, { last = false, reveal = false, focus = false } = {}) {
  if (pageRequest || deleting || next < 0 || next * perPage >= total) return;
  const request = { page: next, last, reveal, focus };
  pageRequest = request;
  status.classList.remove("error");
  status.textContent = "촬영 목록을 불러오는 중입니다.";
  renderNavigation();
  try {
    await refresh(request);
  } finally {
    if (pageRequest === request) {
      pageRequest = undefined;
      renderNavigation();
    }
  }
}

function moveRecord(direction, { from, focus = false } = {}) {
  if (pageRequest || deleting) return;
  const cursor = recordIndex(from);
  if (cursor < 0) return;
  const next = cursor + direction;
  if (next >= 0 && next < records.length) {
    showCapture(records[next]);
    revealSelected(focus);
    return;
  }
  changePage(page + direction, { last: direction < 0, reveal: true, focus });
}

previousPage.addEventListener("click", () => changePage(page - 1));
nextPage.addEventListener("click", () => changePage(page + 1));
previousRecord.addEventListener("click", () => moveRecord(-1));
nextRecord.addEventListener("click", () => moveRecord(1));
recordNavigation.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  moveRecord(event.key === "ArrowLeft" ? -1 : 1);
});
gallery.addEventListener("keydown", (event) => {
  const from = event.target.dataset.key;
  if (!from || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  moveRecord(event.key === "ArrowUp" ? -1 : 1, { from, focus: true });
});

function loadFilters() {
  ++revision;
  pageRequest = undefined;
  if (section.hidden) {
    captureRouteReady = refresh();
    return;
  }
  const query = new URLSearchParams(location.hash.split("?")[1] || "");
  const selectedFilters = new URLSearchParams();
  for (const name of ["date", "run_id"]) {
    const value = query.get(name);
    if (value) selectedFilters.set(name, value);
  }
  if (String(filters) !== String(selectedFilters) || !records.length) {
    page = 0;
    selectedKey = undefined;
    rendered = "";
    status.classList.remove("error");
    status.textContent = "촬영 기록을 불러오는 중입니다.";
    empty.hidden = browser.hidden = true;
  }
  filters = selectedFilters;
  filterDate.value = filters.get("date") || "";
  filterRun.value = filters.get("run_id") || "";
  clearFilter.disabled = !filters.size;
  captureRouteReady = refresh();
}

function applyFilters(query) {
  const destination = "#captures" + (query.size ? "?" + query : "");
  if (location.hash === destination) loadFilters();
  else location.hash = destination;
}

filterForm.addEventListener("submit", event => {
  event.preventDefault();
  const query = new URLSearchParams();
  if (filterDate.value) query.set("date", filterDate.value);
  if (filterRun.value.trim()) query.set("run_id", filterRun.value.trim());
  applyFilters(query);
});
clearFilter.addEventListener("click", () => applyFilters(new URLSearchParams()));
window.addEventListener("hashchange", loadFilters);
window.setInterval(refresh, 5000);
loadFilters();
