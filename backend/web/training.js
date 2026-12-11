import { useTrainingJobSource, renderHomeTraining, readTrainingOverview } from "./home-overview.js?v=recent-card";

const byId = (id) => document.getElementById(id);
const api = "/api/training";
const control = { "X-Maritime-Control": "1" };
const pageSize = 4;
const supported = /\.(jpe?g|png|webp|bmp|tiff?|mp4|mov|m4v|avi|webm|mkv)$/i;
let page = 0;
let view = "all";
const videoSource = byId("video-source");
const filenameSearch = byId("dataset-search-input");
const clearFilenameSearch = byId("dataset-clear-search");
let filenameQuery = "";
let samples = [];
let selected = null;
let total = 0;
let datasetStats = null;
let completedReviews = [];
let openingReview = false;
let boxes = [];
let drawing = null;
let saving = false;
let openingNext = false;
let uploading = false;
let failures = [];
let listVersion = 0;
let ready = null;
let starting = false;
let job = null;
let model = null;
let modelIdentityJob = null;
let modelIdentityDate = null;
let invalidatedModels = 0;
let jobVersion = 0;
let removing = false;
let sourceToRemove = null;
let pollTimer;

async function request(path, method = "GET", data) {
  const options = { method, cache: "no-store" };
  if (method !== "GET") options.headers = { ...control };
  if (data !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data);
  }
  const response = await fetch(api + path, options);
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(typeof details.detail === "string" ? details.detail : "요청을 처리하지 못했습니다.");
  }
  return response.json();
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function isActive() {
  return job?.status === "queued" || job?.status === "running";
}

function updateStart() {
  const start = byId("start-training");
  const active = isActive() || starting;
  const positive = datasetStats?.positive;
  const review = byId("review-pending");
  review.hidden = !datasetStats || datasetStats.reviewed === datasetStats.total;
  review.disabled = openingReview || uploading || removing;
  start.disabled = !ready || active || uploading || removing || positive === undefined || positive < 2;
  start.textContent = active ? "학습 중" : model?.needs_retraining ? "남은 자료로 다시 학습" : "학습 시작";
  const requirement = byId("training-requirement");
  let message = "학습 자료와 실행 환경을 확인하는 중입니다.";
  if (active) message = "아래에서 학습 진행 상황을 확인할 수 있습니다.";
  else if (ready === false) message = "학습 도구와 기본 모델 설치 상태를 확인해 주세요.";
  else if (uploading || removing) message = "학습 자료를 처리하는 중입니다.";
  else if (ready && datasetStats) {
    const reviewed = datasetStats.reviewed.toLocaleString("ko-KR");
    message = positive < 2
      ? "선박 위치를 표시한 이미지가 " + (2 - positive) + "장 더 필요합니다."
      : "검토 완료 " + reviewed + "장을 사용합니다. 선박이 없는 사진도 포함됩니다.";
  }
  if (requirement.textContent !== message) requirement.textContent = message;
}

function sendFile(file) {
  return new Promise((resolve, reject) => {
    const upload = new XMLHttpRequest();
    upload.open("POST", api + "/media?name=" + encodeURIComponent(file.name));
    upload.setRequestHeader("X-Maritime-Control", "1");
    upload.responseType = "json";
    upload.timeout = 420000;
    upload.onload = () => {
      if (upload.status === 201 && upload.response) resolve(upload.response);
      else reject(new Error(upload.response?.detail || "파일을 올리지 못했습니다."));
    };
    upload.onerror = () => reject(new Error("서버에 연결하지 못했습니다."));
    upload.ontimeout = () => reject(new Error("파일 업로드 제한 시간을 초과했습니다."));
    upload.send(file);
  });
}

function renderFailures() {
  const list = byId("upload-errors");
  list.replaceChildren(...failures.map(({ file, message }) => element("li", file.name + " · " + message)));
  list.hidden = failures.length === 0;
  byId("retry-upload").hidden = failures.length === 0 || uploading;
}

async function uploadBatch(input) {
  if (uploading) return;
  const files = Array.from(input);
  if (!files.length) return;
  uploading = true;
  updateStart();
  failures = [];
  renderFailures();
  const status = byId("upload-status");
  const progress = byId("upload-progress");
  const filePicker = byId("files");
  const folderPicker = byId("folder");
  filePicker.disabled = folderPicker.disabled = true;
  progress.max = files.length;
  progress.value = 0;
  progress.hidden = false;
  let next = 0;
  let completed = 0;
  let added = 0;
  let duplicates = 0;
  let ignored = 0;
  status.textContent = "파일 0 / " + files.length + "개 처리 중";
  const process = async () => {
    while (next < files.length) {
      const file = files[next++];
      if (!supported.test(file.name)) {
        ignored++;
      } else {
        try {
          const result = await sendFile(file);
          if (result.duplicate) duplicates++;
          else added += result.samples;
        } catch (error) {
          failures.push({ file, message: error.message });
        }
      }
      completed++;
      progress.value = completed;
      status.textContent = "파일 " + completed + " / " + files.length + "개 처리 중";
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(4, files.length) }, process));
    const details = ["이미지 " + added + "장 추가"];
    if (duplicates) details.push("중복 " + duplicates + "개 제외");
    if (ignored) details.push("지원하지 않는 파일 " + ignored + "개 제외");
    if (failures.length) details.push(failures.length + "개 실패");
    status.textContent = details.join(" · ");
    await refreshDataset();
  } finally {
    uploading = false;
    progress.hidden = true;
    filePicker.disabled = folderPicker.disabled = false;
    renderFailures();
    updateStart();
  }
}

function imageUrl(item, thumbnail = false) {
  return api + "/samples/" + item.id + "/image" + (thumbnail ? "?thumbnail=true" : "");
}

function itemName(item) {
  return item.seconds === null ? item.name : item.name + " · " + item.seconds + "초";
}

function renderSamples(hasData) {
  const grid = byId("sample-grid");
  const status = byId("dataset-status");
  const summary = filenameQuery && total ? "검색 결과 " + total.toLocaleString("ko-KR") + "장" : "";
  if (status.textContent !== summary) status.textContent = summary;
  let empty = "사진이나 영상을 추가해 주세요.";
  if (hasData) {
    empty = filenameQuery
      ? "검색한 파일 이름과 필터에 맞는 이미지가 없습니다."
      : "선택한 조건에 맞는 이미지가 없습니다.";
  }
  byId("dataset-empty").hidden = total > 0;
  byId("sample-table").hidden = total === 0;
  byId("dataset-empty-message").textContent = total ? "" : empty;
  grid.replaceChildren(...samples.map(item => {
    const name = itemName(item);
    const row = element("tr", undefined, filenameQuery ? "dataset-result-enter" : undefined);
    const image = element("img");
    image.src = imageUrl(item, true);
    image.alt = "";
    image.loading = "lazy";
    const file = element("div", undefined, "sample-file");
    const info = element("div", undefined, "sample-file-info");
    const filename = element("strong", item.name);
    filename.title = item.name;
    const kind = item.kind === "video" ? "영상 프레임" : "사진";
    const description = item.seconds === null ? kind : kind + " · " + item.seconds + "초";
    info.append(filename, element("small", description));
    file.append(image, info);
    row.insertCell().append(file);
    const count = item.boxes?.length;
    const state = item.boxes === null ? "검토 대기" : count ? "선박 " + count + "척 표시" : "선박 없음";
    row.insertCell().append(element("span", state, "status-pill " + (item.boxes === null ? "warning" : "good")));
    const action = item.boxes === null ? "라벨링" : "라벨 편집";
    const open = element("button", action, "sample-open");
    open.type = "button";
    open.setAttribute("aria-label", action + " · " + name);
    open.addEventListener("click", () => {
      completedReviews = [];
      selectSample(item, true);
    });
    row.insertCell().append(open);
    return row;
  }));
  const pages = Math.max(1, Math.ceil(total / pageSize));
  byId("pagination").hidden = pages <= 1;
  byId("prev-page").disabled = page === 0;
  byId("next-page").disabled = page + 1 >= pages;
  byId("page-label").textContent = (page * pageSize + 1) + "–" + Math.min((page + 1) * pageSize, total)
    + " / " + total.toLocaleString("ko-KR") + "장";
}

function readSamples(offset, limit = pageSize) {
  const query = new URLSearchParams({ view, offset, limit });
  if (videoSource.value) query.set("source", videoSource.value);
  if (filenameQuery) query.set("q", filenameQuery);
  return request("/samples?" + query);
}

function syncFilenameSearch(value) {
  filenameQuery = filenameSearch.value = value.trim();
  clearFilenameSearch.disabled = !filenameQuery;
}

function loadFilteredSamples() {
  page = 0;
  completedReviews = [];
  byId("dataset-status").textContent = "학습 자료를 불러오는 중입니다.";
  byId("dataset-empty").hidden = true;
  byId("sample-table").hidden = true;
  byId("pagination").hidden = true;
  return loadSamples();
}

async function loadSamples() {
  const version = ++listVersion;
  try {
    const result = await readSamples(page * pageSize);
    if (version !== listVersion) return false;
    if (page > 0 && page * pageSize >= result.count) {
      page = Math.max(0, Math.ceil(result.count / pageSize) - 1);
      return loadSamples();
    }
    samples = result.items;
    total = result.count;
    datasetStats = result.stats;
    byId("count-reviewed").textContent = datasetStats.reviewed.toLocaleString("ko-KR");
    byId("count-pending").textContent = (datasetStats.total - datasetStats.reviewed).toLocaleString("ko-KR");
    byId("count-positive").textContent = datasetStats.positive.toLocaleString("ko-KR");
    byId("dataset-controls").hidden = !result.stats.total;
    if (!result.stats.total && filenameQuery) syncFilenameSearch("");
    renderSamples(Boolean(result.stats.total));
    updateStart();
    return true;
  } catch (error) {
    if (version === listVersion) {
      byId("dataset-empty").hidden = true;
      byId("dataset-status").textContent = error.message;
    }
    return false;
  }
}

async function refreshDataset() {
  try {
    const sources = await request("/sources/videos");
    const current = videoSource.value;
    videoSource.replaceChildren(new Option("전체 사진·영상", ""), ...sources.map(source =>
      new Option(source.name + " · " + source.images.toLocaleString("ko-KR") + "장", source.id)));
    if (sources.some(source => source.id === current)) videoSource.value = current;
    else if (current) page = 0;
    byId("video-source-label").hidden = !sources.length;
  } catch {
    // The sample list is still available if the list of videos cannot load.
  }
  return loadSamples();
}

const editor = byId("editor");
const image = byId("label-image");
const layer = byId("box-layer");
const labelViewport = byId("label-viewport");
const labelStage = byId("label-stage");
const labelScales = [1, 1.5, 2, 3];
const labelMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
const sourceDialog = byId("source-delete-dialog");
const exitDialog = byId("label-exit-dialog");
let exitDestination;
let labelScale = 0;
let nextImageLoad;
let labelArrival;

function cancelLabelArrival() {
  nextImageLoad = undefined;
  labelArrival?.cancel();
  labelArrival = undefined;
}

labelMotion.addEventListener("change", () => {
  if (!labelMotion.matches) labelArrival?.cancel();
});

function datasetFeedback(message, isError = false) {
  const feedback = byId("dataset-feedback");
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

function clearEditor() {
  cancelLabelArrival();
  delete editor.dataset.sample;
  selected = drawing = null;
  boxes = [];
  image.removeAttribute("src");
  labelStage.style.removeProperty("width");
  byId("label-position").textContent = "";
}

function hasDraft() {
  const saved = selected?.boxes || [];
  return drawing || boxes.length !== saved.length || boxes.some((box, index) => box !== saved[index]);
}

export function protectLabelDraft(destination) {
  if (!hasDraft() && !editorBusy()) {
    clearEditor();
    return false;
  }
  history.replaceState(history.state, "", "#training-label");
  if (editorBusy()) {
    showLabelStatus("진행 중인 라벨 작업이 끝난 뒤 이동해 주세요.", "warning");
  } else if (!exitDialog.open) {
    exitDestination = destination;
    exitDialog.returnValue = "stay";
    exitDialog.showModal();
  }
  return true;
}

exitDialog.addEventListener("close", async () => {
  const destination = exitDestination;
  exitDestination = undefined;
  if (exitDialog.returnValue === "stay") return;
  if (exitDialog.returnValue === "save" && !await saveLabels(boxes, { advance: false })) return;
  if (!["discard", "save"].includes(exitDialog.returnValue)) return;
  clearEditor();
  location.replace(destination || "/");
});

window.addEventListener("beforeunload", event => {
  if (editor.hidden || !hasDraft()) return;
  event.preventDefault();
  event.returnValue = true;
});

function editorBusy() {
  return saving || removing || openingNext;
}

function showLabelStatus(message, tone = "") {
  const status = byId("label-status");
  status.textContent = message;
  status.classList.toggle("status-success", tone === "success");
  status.classList.toggle("status-warning", tone === "warning");
  status.classList.toggle("error", tone === "error");
}

function renderBoxes() {
  const makeShape = (box, draft) => {
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    for (const field of ["x", "y", "width", "height"]) shape.setAttribute(field, box[field] * 1000);
    if (draft) shape.classList.add("draft");
    return shape;
  };
  layer.replaceChildren(...boxes.map(box => makeShape(box, false)));
  if (drawing?.box) layer.append(makeShape(drawing.box, true));
  const locked = editorBusy();
  const position = samplePosition();
  const hasNext = position !== null && position + 1 < sequenceTotal();
  const save = byId("save-labels");
  const negative = byId("save-negative");
  save.disabled = locked || !!drawing || !boxes.length;
  negative.disabled = locked || !!drawing || !!boxes.length;
  save.textContent = hasNext ? "저장하고 다음" : "라벨 저장";
  negative.textContent = hasNext ? "선박 없음으로 저장하고 다음" : "선박 없음으로 저장";
  byId("previous-label-image").disabled = locked || !!drawing || position === null || position === 0;
  byId("next-label-image").disabled = locked || !!drawing || !hasNext;
  byId("label-zoom-out").disabled = locked || !!drawing || !labelScale;
  byId("label-zoom-reset").disabled = locked || !!drawing || !labelScale;
  byId("label-zoom-in").disabled = locked || !!drawing || labelScale === labelScales.length - 1;
  byId("delete-source").disabled = locked;
  byId("close-editor").disabled = locked;
}

function renderEditor() {
  renderBoxes();
  const position = samplePosition();
  const reviewState = selected?.boxes === null ? "검토 대기" : "검토 완료";
  const progress = position === null ? reviewState : (position + 1).toLocaleString("ko-KR")
    + " / " + sequenceTotal().toLocaleString("ko-KR") + " · " + reviewState;
  const positionLabel = byId("label-position");
  if (selected && positionLabel.textContent !== progress) positionLabel.textContent = progress;
  const list = byId("box-list");
  byId("box-count").textContent = "표시한 선박 " + boxes.length + "척";
  layer.parentElement.querySelectorAll(".label-tag").forEach(tag => tag.remove());
  boxes.forEach((box, i) => {
    const tag = element("span", "선박 " + (i + 1), "label-tag");
    tag.setAttribute("aria-hidden", "true");
    tag.style.left = Math.max(0, Math.min(box.x * 100, 100 - 5600 / Math.max(1, image.clientWidth))) + "%";
    tag.style.top = box.y * 100 + "%";
    tag.classList.toggle("at-top", box.y * image.clientHeight < 22);
    layer.after(tag);
  });
  list.replaceChildren(...boxes.map((_, i) => {
    const item = element("li", "선박 " + (i + 1));
    const remove = element("button", "표시 삭제");
    remove.type = "button";
    remove.setAttribute("aria-label", "선박 " + (i + 1) + " 표시 삭제");
    remove.disabled = editorBusy();
    remove.addEventListener("click", () => {
      boxes.splice(i, 1);
      renderEditor();
    });
    item.append(remove);
    return item;
  }));
}

function selectSample(item, open = false) {
  if (editorBusy()) return;
  cancelLabelArrival();
  selected = item;
  drawing = null;
  boxes = (item.boxes || []).slice();
  labelScale = 0;
  byId("label-zoom-reset").textContent = "100%";
  labelStage.style.removeProperty("width");
  image.src = imageUrl(item);
  labelViewport.scrollTo(0, 0);
  byId("editor-file").textContent = itemName(item);
  byId("delete-source").textContent = item.kind === "video" ? "원본 영상 삭제" : "원본 사진 삭제";
  showLabelStatus("");
  editor.dataset.sample = item.id;
  if (open) location.hash = "training-label";
  renderEditor();
}

async function showSavedNextImage() {
  const pending = Symbol();
  nextImageLoad = pending;
  showLabelStatus("라벨을 저장했습니다. 다음 이미지를 불러오는 중입니다.", "success");
  try {
    await image.decode();
  } catch {
    if (nextImageLoad === pending && !editor.hidden) {
      nextImageLoad = undefined;
      showLabelStatus("라벨을 저장했습니다. 다음 이미지를 불러오지 못했습니다.", "warning");
    }
    return;
  }
  if (nextImageLoad !== pending || editor.hidden) return;
  nextImageLoad = undefined;
  fitLabelImage();
  renderEditor();
  showLabelStatus("라벨을 저장했습니다. 다음 이미지가 열렸습니다.", "success");
  if (labelMotion.matches) {
    labelArrival = labelStage.animate([{ opacity: .52 }, { opacity: 1 }], {
      duration: 180, easing: "ease-out", fill: "backwards",
    });
  }
}

function samplePosition() {
  const index = samples.findIndex(item => item.id === selected?.id);
  const saved = view === "pending" ? completedReviews : [];
  if (index < 0) return saved.find(entry => entry.item.id === selected?.id)?.position ?? null;
  const before = saved.filter(entry => entry.item.id < selected.id).length;
  return page * pageSize + index + before;
}

function sequenceTotal() {
  return total + (view === "pending" ? completedReviews.length : 0);
}

async function sampleAt(position) {
  if (position < 0 || position >= sequenceTotal()) return null;
  if (view === "pending") {
    const saved = completedReviews.find(entry => entry.position === position);
    if (saved) return saved.item;
    position -= completedReviews.filter(entry => entry.position < position).length;
  }
  const previousPage = page;
  const nextPage = Math.floor(position / pageSize);
  if (nextPage !== page) {
    page = nextPage;
    if (!await loadSamples()) {
      page = previousPage;
      return null;
    }
  }
  return samples[position - page * pageSize] || null;
}

function fitLabelImage() {
  if (!image.naturalWidth || editor.hidden) return;
  const ratio = image.naturalWidth / image.naturalHeight;
  const width = Math.min(image.naturalWidth, labelViewport.offsetWidth, labelViewport.offsetHeight * ratio);
  labelStage.style.width = Math.floor(width * labelScales[labelScale]) + "px";
}

function changeLabelScale(step) {
  if (!selected || editorBusy() || drawing || !image.naturalWidth) return;
  const previous = labelStage.getBoundingClientRect();
  const frame = labelViewport.getBoundingClientRect();
  if (!previous.width) return;
  const centerX = (frame.left + labelViewport.clientWidth / 2 - previous.left) / previous.width;
  const centerY = (frame.top + labelViewport.clientHeight / 2 - previous.top) / previous.height;
  labelScale = step === 0 ? 0 : Math.min(labelScales.length - 1, Math.max(0, labelScale + step));
  fitLabelImage();
  const scaled = labelStage.getBoundingClientRect();
  labelViewport.scrollBy(scaled.left + centerX * scaled.width - frame.left - labelViewport.clientWidth / 2,
    scaled.top + centerY * scaled.height - frame.top - labelViewport.clientHeight / 2);
  byId("label-zoom-reset").textContent = Math.round(labelScales[labelScale] * 100) + "%";
  renderEditor();
}

function normalized(event) {
  const bounds = layer.getBoundingClientRect();
  const clamp = (value) => Math.min(1, Math.max(0, value));
  return {
    x: clamp((event.clientX - bounds.left) / bounds.width),
    y: clamp((event.clientY - bounds.top) / bounds.height)
  };
}

function updateDrawing(event) {
  const end = normalized(event);
  const start = drawing.start;
  drawing.box = {
    x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
    width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y)
  };
}

image.addEventListener("load", () => { fitLabelImage(); renderEditor(); });
new ResizeObserver(() => { if (!editor.hidden) fitLabelImage(); }).observe(labelViewport);

layer.addEventListener("pointerdown", event => {
  if (!selected || editorBusy() || drawing || event.button !== 0 || !image.complete || !image.naturalWidth) return;
  if (boxes.length >= 300) {
    showLabelStatus("이미지 한 장에 선박을 최대 300척까지 표시할 수 있습니다.", "warning");
    return;
  }
  layer.setPointerCapture(event.pointerId);
  drawing = { pointer: event.pointerId, start: normalized(event) };
  event.preventDefault();
});
layer.addEventListener("pointermove", event => {
  if (drawing?.pointer !== event.pointerId) return;
  updateDrawing(event);
  renderBoxes();
});
layer.addEventListener("pointerup", event => {
  if (drawing?.pointer !== event.pointerId) return;
  updateDrawing(event);
  const box = drawing.box;
  const bounds = layer.getBoundingClientRect();
  if (box.width * bounds.width >= 4 && box.height * bounds.height >= 4) boxes.push(box);
  drawing = null;
  renderEditor();
});
layer.addEventListener("pointercancel", event => {
  if (drawing?.pointer !== event.pointerId) return;
  drawing = null;
  renderEditor();
});

async function saveLabels(data, { advance = true } = {}) {
  if (!selected || editorBusy()) return false;
  cancelLabelArrival();
  const item = selected;
  const previous = samplePosition();
  const wasPending = view === "pending" && item.boxes === null;
  const leavingList = (view === "positive" && !data.length) || (view === "negative" && data.length);
  saving = true;
  renderEditor();
  showLabelStatus("라벨을 저장하는 중입니다.");
  try {
    const saved = await request("/samples/" + item.id + "/annotation", "PUT", { boxes: data });
    item.boxes = saved.boxes;
    if (selected === item) boxes = (saved.boxes || []).slice();
    const loaded = await loadSamples();
    let next = null;
    if (loaded && previous !== null) {
      if (wasPending) completedReviews.push({ item, position: previous });
      if (advance) next = await sampleAt(previous + (leavingList ? 0 : 1));
    }
    saving = false;
    if (next) {
      selectSample(next);
      byId("editor-title").focus({ preventScroll: true });
      showSavedNextImage();
    } else showLabelStatus("라벨을 저장했습니다.", "success");
    return true;
  } catch (error) {
    showLabelStatus(error.message, "error");
    return false;
  } finally {
    saving = false;
    renderEditor();
  }
}

async function moveSample(direction) {
  if (!selected || drawing || editorBusy()) return;
  if (hasDraft()) {
    showLabelStatus("표시를 저장한 뒤 다른 이미지로 이동하세요.", "warning");
    return;
  }

  const position = samplePosition();
  if (position === null || position + direction < 0 || position + direction >= sequenceTotal()) return;
  openingNext = true;
  renderEditor();
  const next = await sampleAt(position + direction);
  openingNext = false;
  if (next && !editor.hidden) {
    selectSample(next);
    byId("editor-title").focus({ preventScroll: true });
  } else showLabelStatus("이미지를 불러오지 못했습니다.", "error");
  renderEditor();
}

async function deleteSource(item) {
  removing = true;
  renderEditor();
  updateStart();
  datasetFeedback("");
  try {
    const previousModel = model?.kind;
    const result = await request("/media/" + item.source_id, "DELETE");
    if (selected?.source_id === item.source_id) {
      clearEditor();
      if (location.hash === "#training-label") location.hash = "training";
    }
    const messages = [item.kind === "video"
      ? "영상과 추출한 이미지를 삭제했습니다." : "사진을 삭제했습니다."];
    if (result.invalidated_models) messages.push("모델 " + result.invalidated_models + "개는 재학습이 필요합니다.");
    if (result.cleanup_pending) messages.push("저장 파일 정리를 다시 시도합니다.");
    await Promise.all([refreshDataset(), refreshJob()]);
    if (previousModel === "trained" && model?.kind === "base") messages.push("다음 순찰에 기본 모델을 사용합니다.");
    datasetFeedback(messages.join(" "));
  } catch (error) {
    if (selected) showLabelStatus(error.message, "error");
    else datasetFeedback(error.message, true);
  } finally {
    removing = false;
    renderEditor();
    updateStart();
    const filter = byId("sample-filter");
    if (!selected && filter.getClientRects().length) filter.focus({ preventScroll: true });
  }
}

const modelDateFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });

function showModelIdentity(jobId, createdAt) {
  const identity = byId("model-identity");
  identity.hidden = !jobId;
  if (!jobId) return;
  const date = new Date((createdAt || "").replace(" ", "T") + "Z");
  identity.textContent = Number.isFinite(date.getTime())
    ? modelDateFormat.format(date) + " 학습 · #" + jobId.slice(0, 8)
    : "학습 #" + jobId.slice(0, 8);
}

async function loadModelIdentity(jobId) {
  try {
    let offset = 0;
    while (model?.job_id === jobId) {
      const history = await request("/jobs?limit=50&offset=" + offset);
      if (model?.job_id !== jobId) return;
      const match = history.items.find(item => item.id === jobId);
      if (match) {
        modelIdentityDate = match.created_at;
        showModelIdentity(jobId, modelIdentityDate);
        return;
      }
      offset += history.items.length;
      if (offset >= history.total || !history.items.length) return;
    }
  } catch {
    // The job ID still identifies the model if its date is unavailable.
  }
}

function renderModel() {
  byId("current-model").hidden = !model;
  if (!model) return;
  const trained = model.kind === "trained";
  byId("model-name").textContent = (trained ? "학습 모델" : "기본 모델") + " · " + model.filename;
  const jobId = trained ? model.job_id : null;
  if (modelIdentityJob !== jobId) {
    modelIdentityJob = jobId;
    modelIdentityDate = job?.id === jobId ? job.created_at : null;
    if (jobId && !modelIdentityDate) loadModelIdentity(jobId);
  }
  showModelIdentity(jobId, modelIdentityDate);
  const tag = byId("model-tag");
  tag.textContent = "재학습 필요";
  tag.hidden = !model.needs_retraining;
  tag.classList.add("warning");
  byId("model-notice").textContent = model.needs_retraining ? "다음 순찰에 기본 모델을 사용합니다. 남은 자료로 다시 학습할 수 있습니다."
    : invalidatedModels ? "이전 학습 결과 " + invalidatedModels + "개는 재학습이 필요합니다." : "";
  const download = byId("weights-download");
  download.hidden = !model.available;
  download.textContent = trained ? "모델 다운로드" : "기본 모델 다운로드";
}

function showJobStatus(message, tone = "") {
  const status = byId("job-status");
  byId("job-results-panel").hidden = !message;
  if (status.textContent !== message) status.textContent = message;
  status.classList.toggle("status-success", tone === "success");
  status.classList.toggle("status-warning", tone === "warning");
  status.classList.toggle("error", tone === "error");
}

function renderJob() {
  renderHomeTraining(job);
  const message = byId("job-results");
  const progress = byId("job-progress");
  const done = job?.status === "completed";
  const stale = job?.status === "needs_retraining";
  renderModel();
  const compare = byId("recent-model-compare");
  compare.hidden = !done;
  if (done) compare.href = "#training-history?compare=" + encodeURIComponent(job.id);
  byId("artifacts").hidden = !job || job.status === "queued";
  for (const [id, kind] of [["report-download", "report"], ["log-download", "log"]]) {
    const link = byId(id);
    link.hidden = kind === "report" && !done && !stale;
    if (job) link.href = api + "/jobs/" + job.id + "/files/" + kind;
  }
  progress.hidden = !isActive();
  if (job) {
    progress.max = job.epochs;
    progress.value = job.epoch;
  }
  const statuses = {
    queued: "학습을 준비하고 있습니다.",
    running: "학습 중 · " + job?.epoch + " / " + job?.epochs + "회 완료",
    completed: "학습을 완료했습니다.",
    needs_retraining: "학습에 사용한 자료가 삭제되어 다시 학습해야 합니다.",
    failed: job?.message || "학습에 실패했습니다."
  };
  const tones = { completed: "success", needs_retraining: "warning", failed: "error" };
  if (job) showJobStatus(statuses[job.status], tones[job.status]);
  else showJobStatus("");
  const summary = !stale && job?.summary;
  const map50 = summary?.metrics?.map50;
  message.hidden = !summary;
  byId("result-split").hidden = summary?.split !== "single_video";
  byId("result-metric").hidden = !done || !Number.isFinite(map50);
  byId("result-metric-note").hidden = !done || !Number.isFinite(map50) || summary?.validation !== 1;
  if (summary) {
    byId("result-total").textContent = (summary.train + summary.validation).toLocaleString("ko-KR") + "장";
    byId("result-train").textContent = summary.train + "장";
    byId("result-validation").textContent = summary.validation + "장";
    if (Number.isFinite(map50)) byId("result-map").textContent = (map50 * 100).toFixed(1) + "%";
  }
  updateStart();
}

async function refreshJob() {
  window.clearTimeout(pollTimer);
  const version = ++jobVersion;
  try {
    const state = await readTrainingOverview();
    if (version !== jobVersion) return;
    ready = state.media_ready && state.weights_ready;
    job = state.job;
    model = state.model;
    invalidatedModels = state.invalidated_models;
    renderJob();
  } catch (error) {
    if (version !== jobVersion) return;
    if (ready === null) ready = false;
    updateStart();
    showJobStatus(error.message, "error");
  }
  if (isActive()) pollTimer = window.setTimeout(refreshJob, 1500);
}

const jobForm = byId("job-form");
jobForm.addEventListener("input", () => {
  const epochs = jobForm.elements.epochs.value;
  const size = jobForm.elements.image_size.value;
  byId("training-options-summary").textContent = (epochs ? epochs + "회" : "횟수 미입력") + " · " + size + " px";
});
jobForm.addEventListener("invalid", () => { byId("training-options").open = true; }, true);
jobForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (byId("start-training").disabled) return;
  const form = new FormData(event.currentTarget);
  starting = true;
  updateStart();
  try {
    job = await request("/jobs", "POST", { epochs: Number(form.get("epochs")), image_size: Number(form.get("image_size")) });
    renderJob();
    await refreshJob();
  } catch (error) {
    showJobStatus(error.message, "error");
  } finally {
    starting = false;
    updateStart();
  }
});

for (const id of ["files", "folder"]) {
  byId(id).addEventListener("change", event => {
    uploadBatch(event.currentTarget.files);
    event.currentTarget.value = "";
  });
}
byId("folder-picker").hidden = !("webkitdirectory" in byId("folder"));
byId("retry-upload").addEventListener("click", () => uploadBatch(failures.map(entry => entry.file)));
byId("review-pending").addEventListener("click", async () => {
  if (openingReview || uploading || removing) return;
  const destination = location.hash;
  openingReview = true;
  view = byId("sample-filter").value = "pending";
  videoSource.value = "";
  syncFilenameSearch("");
  updateStart();
  try {
    const loaded = await loadFilteredSamples();
    if (loaded && samples.length && location.hash === destination) selectSample(samples[0], true);
  } finally {
    openingReview = false;
    updateStart();
  }
});
const drop = byId("drop-zone");
drop.addEventListener("dragover", event => {
  event.preventDefault();
  if (!uploading) drop.classList.add("is-dragging");
});
drop.addEventListener("dragleave", event => {
  if (!drop.contains(event.relatedTarget)) drop.classList.remove("is-dragging");
});
drop.addEventListener("drop", event => {
  event.preventDefault();
  drop.classList.remove("is-dragging");
  uploadBatch(event.dataTransfer.files);
});

byId("close-editor").addEventListener("click", () => {
  if (!editorBusy()) location.hash = "training";
});
byId("delete-source").addEventListener("click", () => {
  if (!selected || editorBusy()) return;
  sourceToRemove = selected;
  sourceDialog.returnValue = "";
  const name = "‘" + selected.name + "’";
  byId("source-delete-description").textContent = (selected.kind === "video"
    ? name + " 영상과 여기서 추출한 이미지 및 라벨을 삭제합니다."
    : name + " 사진과 라벨을 삭제합니다.") + " 이 자료를 사용한 모델은 다시 학습해야 합니다."
    + (model?.kind === "base" ? "" : " 다음 순찰에 사용할 모델이 영향을 받으면 기본 모델로 돌아갑니다.");
  sourceDialog.showModal();
});
sourceDialog.addEventListener("close", () => {
  const item = sourceToRemove;
  sourceToRemove = null;
  if (sourceDialog.returnValue === "delete" && item) deleteSource(item);
});
byId("save-labels").addEventListener("click", () => saveLabels(boxes));
byId("save-negative").addEventListener("click", () => saveLabels([]));
byId("previous-label-image").addEventListener("click", () => moveSample(-1));
byId("next-label-image").addEventListener("click", () => moveSample(1));
byId("label-zoom-out").addEventListener("click", () => changeLabelScale(-1));
byId("label-zoom-reset").addEventListener("click", () => changeLabelScale(0));
byId("label-zoom-in").addEventListener("click", () => changeLabelScale(1));
document.addEventListener("keydown", event => {
  if (editor.hidden || document.body.dataset.view !== "training" || !selected || event.defaultPrevented
    || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey
    || document.querySelector("dialog[open]") || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  if (["ArrowLeft", "ArrowRight"].includes(event.key) && event.target !== labelViewport) {
    event.preventDefault();
    moveSample(event.key === "ArrowLeft" ? -1 : 1);
    return;
  }
  const key = event.code || event.key;
  const button = key === "KeyS" || key.toLowerCase() === "s" ? byId("save-labels")
    : key === "KeyN" || key.toLowerCase() === "n" ? byId("save-negative") : null;
  if (button && !button.disabled && !drawing) {
    event.preventDefault();
    button.click();
  }
});
byId("dataset-search-form").addEventListener("submit", event => {
  event.preventDefault();
  syncFilenameSearch(filenameSearch.value);
  loadFilteredSamples();
});
filenameSearch.addEventListener("input", () => {
  clearFilenameSearch.disabled = !filenameQuery && !filenameSearch.value;
});
filenameSearch.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.isComposing || clearFilenameSearch.disabled) return;
  event.preventDefault();
  clearFilenameSearch.click();
});
clearFilenameSearch.addEventListener("click", () => {
  filenameSearch.focus();
  const hadQuery = Boolean(filenameQuery);
  syncFilenameSearch("");
  if (hadQuery) loadFilteredSamples();
});
byId("sample-filter").addEventListener("change", event => {
  view = event.currentTarget.value;
  loadFilteredSamples();
});
videoSource.addEventListener("change", loadFilteredSamples);
byId("prev-page").addEventListener("click", () => { if (page > 0) { page--; loadSamples(); } });
byId("next-page").addEventListener("click", () => { if ((page + 1) * pageSize < total) { page++; loadSamples(); } });

async function locateSample(id, destination) {
  if (samples.some(item => item.id === id)) return;
  const version = listVersion;
  let first = 0;
  let end = total;
  // The list is ordered by ID. Locate the page without downloading all its images.
  while (first < end && version === listVersion && location.hash === destination) {
    const middle = first + Math.floor((end - first) / 2);
    const { items: [item] } = await readSamples(middle, 1);
    if (version !== listVersion || location.hash !== destination) return;
    if (item?.id === id) {
      page = Math.floor(middle / pageSize);
      await loadSamples();
      return;
    }
    if (item && item.id < id) first = middle + 1;
    else end = middle;
  }
}

export let trainingRouteReady;

async function openDataset() {
  const destination = location.hash;
  const [route, search] = destination.slice(1).split("?", 2);
  if (route !== "training" && route !== "training-model") return;
  const params = new URLSearchParams(search);
  const sample = params.get("sample");
  const linked = sample && /^[1-9][0-9]{0,18}$/.test(sample);
  if (params.get("view") === "pending") {
    view = byId("sample-filter").value = "pending";
    videoSource.value = "";
    syncFilenameSearch("");
    page = 0;
  } else if (linked) {
    view = byId("sample-filter").value = "all";
    videoSource.value = "";
    syncFilenameSearch("");
    page = 0;
  }
  const dataset = refreshDataset();
  if (!linked) return dataset;
  try {
    const [item, loaded] = await Promise.all([request("/samples/" + sample), dataset]);
    if (loaded && location.hash === destination) await locateSample(item.id, destination).catch(() => {});
    if (location.hash === destination) {
      completedReviews = [];
      selectSample(item, true);
    }
  } catch (error) {
    if (location.hash === destination) datasetFeedback(error.message, true);
  }
}

function loadTrainingRoute() {
  trainingRouteReady = openDataset();
}

window.addEventListener("hashchange", loadTrainingRoute);
loadTrainingRoute();
useTrainingJobSource(refreshJob);
refreshJob();
window.addEventListener("focus", refreshJob);
