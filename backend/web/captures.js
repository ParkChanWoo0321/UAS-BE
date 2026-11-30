import { openCaptureVideo } from "./capture-player.js?v=alt-video-name";
import { createCaptureZoom } from "./capture-zoom.js?v=alt-view-controls";

const byId = (id) => document.getElementById(id);
const section = byId("captures");
const status = byId("capture-status");
const gallery = byId("capture-list");
const empty = byId("capture-empty");
const preview = byId("capture-preview");
const photo = byId("capture-photo");
const photoFrame = photo.closest(".capture-frame");
const photoZoom = createCaptureZoom(photoFrame, photo);
const photoError = byId("capture-photo-error");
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
const perPage = 4;
let page = 0;
let filters = new URLSearchParams();
let total = 0;
let revision = 0;
let rendered = "";
let records = [];
let collectionEnabled;
let selectedKey;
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
  if (photo.getAttribute("src") !== photoPath) {
    photo.classList.remove("is-unavailable", "is-revealing");
    photoError.hidden = true;
    photoFrame.setAttribute("aria-busy", "true");
    photoZoom.reset();
    photo.src = photoPath;
    if (photo.complete && photo.currentSrc === photo.src) {
      photoFrame.removeAttribute("aria-busy");
      photoZoom.refresh();
    }
  }
  original.href = photoPath;
  byId("capture-preview-title").textContent = "선박 " + item.boats + "척 감지";
  captureTime.dateTime = item.captured_at;
  captureTime.textContent = date.format(new Date(item.captured_at));
  const run = byId("capture-run");
  run.textContent = "#" + item.run_id;
  run.href = "#run/" + item.run_id + "?capture=" + encodeURIComponent(item.id);
  byId("capture-detection").textContent = item.confidence > 0
    ? "YOLO · 신뢰도 " + measurement.format(item.confidence * 100) + "%"
    : "시뮬레이션 영상 분석";
  byId("capture-position").textContent = "N " + measurement.format(item.position.north)
    + " m / E " + measurement.format(item.position.east) + " m · 고도 " + measurement.format(item.position.altitude) + " m";
  watch.hidden = !item.has_video;
  byId("capture-video-metadata").hidden = !item.has_video;
  byId("capture-video-name").textContent = item.video_name || "순찰 영상";
}

editName.addEventListener("click", () => {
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
  if (!key || importing.has(key)) return;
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
  const detection = stamp + " · 선박 " + item.boats + "척 감지" + (label ? " · " + label : "");
  choice.setAttribute("aria-label", item.video_name ? item.video_name + " · " + detection : detection);
  choice.append(thumbnail);
  if (item.video_name) {
    const name = element("span", item.video_name);
    name.className = "capture-choice-name";
    name.title = item.video_name;
    choice.append(name);
  }
  choice.append(timestamp);
  if (label) {
    const labelState = element("span", label);
    labelState.className = "capture-label-state";
    choice.append(labelState);
  }
  choice.addEventListener("click", () => showCapture(item));
  row.append(choice);
  return row;
}

photo.addEventListener("load", () => {
  photoFrame.removeAttribute("aria-busy");
  photo.classList.toggle("is-revealing", allowMotion.matches);
  photoZoom.refresh();
});
photo.addEventListener("animationend", (event) => {
  if (event.animationName === "capture-image-in") photo.classList.remove("is-revealing");
});
photo.addEventListener("error", () => {
  photoFrame.removeAttribute("aria-busy");
  photo.classList.add("is-unavailable");
  photoError.hidden = false;
  photoZoom.reset();
});
watch.addEventListener("click", () => {
  const item = records.find(record => captureKey(record) === selectedKey);
  if (item?.has_video) openCaptureVideo(item);
});

function renderRecords(items) {
  records = items;
  const key = JSON.stringify(items);
  if (key !== rendered) {
    const focusedKey = gallery.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    gallery.replaceChildren(...items.map(record));
    if (focusedKey) {
      const replacement = [...gallery.querySelectorAll("button")].find((choice) => choice.dataset.key === focusedKey);
      replacement?.focus({ preventScroll: true });
    }
    const item = items.find((item) => captureKey(item) === selectedKey) ?? items[0];
    if (item) showCapture(item);
    else selectedKey = undefined;
    rendered = key;
  }
  const filtered = filters.size > 0;
  byId("capture-empty-title").textContent = filtered ? "조건에 맞는 촬영 기록이 없습니다" : "아직 촬영 기록이 없습니다";
  byId("capture-empty-note").textContent = filtered ? "촬영 날짜나 실행 번호를 바꿔 보세요." : "순찰 중 선박을 촬영하면 여기에 표시됩니다.";
  empty.hidden = Boolean(total);
  preview.hidden = !items.length;
}

async function refresh() {
  if (section.hidden) {
    if (deleteDialog.open) deleteDialog.close();
    if (nameDialog.open) nameDialog.close();
    return;
  }
  if (deleting) return;
  const sequence = ++revision;
  try {
    const query = new URLSearchParams(filters);
    query.set("limit", perPage);
    query.set("offset", page * perPage);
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
    if (page >= pages) {
      page = pages - 1;
      return refresh();
    }
    renderRecords(result.items);
    status.classList.remove("error");
    if (status.textContent) status.textContent = "";
    byId("capture-pagination").hidden = pages <= 1;
    byId("capture-page").textContent = (page + 1) + " / " + pages;
    byId("capture-previous").disabled = page === 0;
    byId("capture-next").disabled = page + 1 >= pages;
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
  if (!selectedKey || deleting) return;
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
    const result = missing ? {} : await response.json();
    if (records.some((item) => captureKey(item) === target)) {
      total = Math.max(0, total - 1);
      renderRecords(records.filter((item) => captureKey(item) !== target));
    }
    deleteStatus.textContent = missing ? "이미 목록에서 사라진 기록입니다."
      : result.cleanup_pending ? "촬영 기록을 삭제했습니다. 남은 저장 파일은 자동으로 정리합니다."
      : "촬영 기록을 삭제했습니다.";
    removed = true;
  } catch (error) {
    deleteStatus.classList.add("error");
    deleteStatus.textContent = error instanceof TypeError || error instanceof SyntaxError
      ? "촬영 기록을 삭제하지 못했습니다. 연결 상태를 확인해 주세요."
      : error.message;
  } finally {
    deleting = false;
    removeButton.disabled = false;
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

byId("capture-previous").addEventListener("click", () => { if (page > 0) { page--; refresh(); } });
byId("capture-next").addEventListener("click", () => { if ((page + 1) * perPage < total) { page++; refresh(); } });
function loadFilters() {
  if (section.hidden) {
    refresh();
    return;
  }
  const query = new URLSearchParams(location.hash.split("?")[1] || "");
  filters = new URLSearchParams();
  for (const name of ["date", "run_id"]) {
    const value = query.get(name);
    if (value) filters.set(name, value);
  }
  filterDate.value = filters.get("date") || "";
  filterRun.value = filters.get("run_id") || "";
  clearFilter.disabled = !filters.size;
  page = 0;
  refresh();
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
