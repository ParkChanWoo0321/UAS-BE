const byId = (id) => document.getElementById(id);
const api = "/api/training";
const control = { "X-Maritime-Control": "1" };
const pageSize = 4;
const supported = /\.(jpe?g|png|webp|bmp|tiff?|mp4|mov|m4v|avi|webm|mkv)$/i;
let page = 0;
let view = "all";
const videoSource = byId("video-source");
let samples = [];
let selected = null;
let total = 0;
let positive = null;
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
  start.disabled = !ready || active || uploading || removing || positive === null || positive < 2;
  start.textContent = active ? "학습 중" : model?.needs_retraining ? "남은 자료로 다시 학습" : "학습 시작";
  const requirement = byId("training-requirement");
  let message = "학습 자료와 실행 환경을 확인하는 중입니다.";
  if (active) message = "아래에서 학습 진행 상황을 확인할 수 있습니다.";
  else if (ready === false) message = "학습 도구와 기본 모델 설치 상태를 확인해 주세요.";
  else if (uploading || removing) message = "학습 자료를 처리하는 중입니다.";
  else if (ready && positive !== null) {
    message = positive < 2
      ? "선박 위치를 표시한 이미지가 " + (2 - positive) + "장 더 필요합니다."
      : "선박 위치를 표시한 이미지 " + positive.toLocaleString("ko-KR") + "장이 준비됐습니다.";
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
  const empty = hasData ? "선택한 조건에 맞는 이미지가 없습니다." : "사진이나 영상을 추가해 주세요.";
  byId("dataset-status").textContent = "";
  byId("dataset-empty").hidden = total > 0;
  byId("sample-table").hidden = total === 0;
  byId("dataset-empty-message").textContent = total ? "" : empty;
  grid.replaceChildren(...samples.map(item => {
    const name = itemName(item);
    const row = element("tr");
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
    open.addEventListener("click", () => selectSample(item, true));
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

async function loadSamples() {
  const version = ++listVersion;
  try {
    const query = new URLSearchParams({ view, offset: page * pageSize, limit: pageSize });
    if (videoSource.value) query.set("source", videoSource.value);
    const result = await request("/samples?" + query);
    if (version !== listVersion) return false;
    if (page > 0 && page * pageSize >= result.count) {
      page = Math.max(0, Math.ceil(result.count / pageSize) - 1);
      return loadSamples();
    }
    samples = result.items;
    total = result.count;
    positive = result.stats.positive;
    byId("count-all").textContent = result.stats.total.toLocaleString("ko-KR");
    byId("count-pending").textContent = (result.stats.total - result.stats.reviewed).toLocaleString("ko-KR");
    byId("count-positive").textContent = positive.toLocaleString("ko-KR");
    byId("dataset-controls").hidden = !result.stats.total;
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
const sourceDialog = byId("source-delete-dialog");
const exitDialog = byId("label-exit-dialog");
let exitDestination;

function datasetFeedback(message, isError = false) {
  const feedback = byId("dataset-feedback");
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

function clearEditor() {
  delete editor.dataset.sample;
  selected = drawing = null;
  boxes = [];
  image.removeAttribute("src");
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
  byId("save-labels").disabled = locked || !boxes.length;
  byId("save-negative").disabled = locked || !!boxes.length;
  byId("delete-source").disabled = locked;
  byId("close-editor").disabled = locked;
}

function renderEditor() {
  renderBoxes();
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
  selected = item;
  drawing = null;
  boxes = (item.boxes || []).slice();
  image.src = imageUrl(item);
  byId("editor-file").textContent = itemName(item);
  byId("delete-source").textContent = item.kind === "video" ? "원본 영상 삭제" : "원본 사진 삭제";
  showLabelStatus("");
  editor.dataset.sample = item.id;
  if (open) location.hash = "training-label";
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

image.addEventListener("load", renderEditor);
new ResizeObserver(() => { if (!editor.hidden && boxes.length) renderEditor(); }).observe(image);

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
  const item = selected;
  const previous = samples.findIndex(sample => sample.id === item.id);
  const oldPage = page;
  const oldView = view;
  const oldSource = videoSource.value;
  saving = true;
  renderEditor();
  showLabelStatus("라벨을 저장하는 중입니다.");
  try {
    const saved = await request("/samples/" + item.id + "/annotation", "PUT", { boxes: data });
    item.boxes = saved.boxes;
    if (selected === item) boxes = (saved.boxes || []).slice();
    let next;
    if (await loadSamples() && advance && oldView === view && oldSource === videoSource.value && previous >= 0 && page === oldPage) {
      next = view === "pending" ? samples[previous] : samples.find(sample => sample.id > item.id);
      if (!next && (page + 1) * pageSize < total) {
        page++;
        if (await loadSamples()) next = samples[0];
      }
    }
    saving = false;
    if (next) selectSample(next);
    showLabelStatus(next ? "라벨을 저장했습니다. 다음 이미지가 열렸습니다." : "라벨을 저장했습니다.", "success");
    return true;
  } catch (error) {
    showLabelStatus(error.message, "error");
    return false;
  } finally {
    saving = false;
    renderEditor();
  }
}

async function nextSample() {
  if (!selected || drawing || editorBusy()) return;
  if (hasDraft()) {
    showLabelStatus("표시를 저장한 뒤 다음 이미지로 이동하세요.", "warning");
    return;
  }

  const current = selected;
  const index = samples.findIndex(item => item.id === current.id);
  if (index < 0) {
    showLabelStatus("목록으로 돌아가 다음 이미지를 선택하세요.");
    return;
  }
  const next = index >= 0 ? samples[index + 1] : null;
  if (next) {
    selectSample(next);
    return;
  }
  if ((page + 1) * pageSize >= total) {
    showLabelStatus("마지막 이미지입니다.");
    return;
  }

  const previousPage = page;
  openingNext = true;
  page++;
  renderEditor();
  const loaded = await loadSamples();
  openingNext = false;
  if (!loaded) page = previousPage;
  if (selected === current && !editor.hidden && document.body.dataset.view === "training") {
    const first = loaded && samples[0];
    if (first && first.id !== current.id) selectSample(first);
    else showLabelStatus(loaded ? "다음 이미지가 없습니다." : "다음 이미지를 불러오지 못했습니다.", loaded ? "" : "error");
  }
  renderEditor();
}

async function deleteSource(item) {
  removing = true;
  renderEditor();
  updateStart();
  datasetFeedback("");
  try {
    const result = await request("/media/" + item.source_id, "DELETE");
    if (selected?.source_id === item.source_id) {
      clearEditor();
      if (location.hash === "#training-label") location.hash = "training";
    }
    const messages = [item.kind === "video"
      ? "영상과 추출한 이미지를 삭제했습니다." : "사진을 삭제했습니다."];
    if (result.invalidated_models) messages.push("모델 " + result.invalidated_models + "개는 재학습이 필요합니다.");
    if (result.cleanup_pending) messages.push("저장 파일 정리를 다시 시도합니다.");
    datasetFeedback(messages.join(" "));
    await Promise.all([refreshDataset(), refreshJob()]);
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

function renderModel() {
  byId("current-model").hidden = !model;
  if (!model) return;
  const trained = model.kind === "trained";
  byId("model-name").textContent = (trained ? "학습 모델 · " : "기본 모델 · ") + model.filename;
  const tag = byId("model-tag");
  tag.textContent = "재학습 필요";
  tag.hidden = !model.needs_retraining;
  tag.classList.add("warning");
  byId("model-notice").textContent = model.needs_retraining ? "현재 기본 모델을 사용 중입니다. 남은 자료로 다시 학습할 수 있습니다."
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
  const message = byId("job-results");
  const progress = byId("job-progress");
  const done = job?.status === "completed";
  const stale = job?.status === "needs_retraining";
  renderModel();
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
    const state = await request("/jobs/latest");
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
    : name + " 사진과 라벨을 삭제합니다.") + " 이 자료를 사용한 모델은 다시 학습해야 합니다.";
  sourceDialog.showModal();
});
sourceDialog.addEventListener("close", () => {
  const item = sourceToRemove;
  sourceToRemove = null;
  if (sourceDialog.returnValue === "delete" && item) deleteSource(item);
});
byId("save-labels").addEventListener("click", () => saveLabels(boxes));
byId("save-negative").addEventListener("click", () => saveLabels([]));
document.addEventListener("keydown", event => {
  if (editor.hidden || document.body.dataset.view !== "training" || !selected || event.defaultPrevented
    || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey
    || document.querySelector("dialog[open]") || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    nextSample();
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
byId("sample-filter").addEventListener("change", event => {
  page = 0;
  view = event.currentTarget.value;
  loadSamples();
});
videoSource.addEventListener("change", () => { page = 0; loadSamples(); });
byId("prev-page").addEventListener("click", () => { if (page > 0) { page--; loadSamples(); } });
byId("next-page").addEventListener("click", () => { if ((page + 1) * pageSize < total) { page++; loadSamples(); } });

async function openDataset() {
  const destination = location.hash;
  const [route, search] = destination.slice(1).split("?", 2);
  if (route !== "training" && route !== "training-model") return;
  const params = new URLSearchParams(search);
  if (params.get("view") === "pending") {
    view = byId("sample-filter").value = "pending";
    videoSource.value = "";
    page = 0;
  }
  refreshDataset();
  const sample = params.get("sample");
  if (!sample || !/^[1-9][0-9]{0,18}$/.test(sample)) return;
  try {
    const item = await request("/samples/" + sample);
    if (location.hash === destination) selectSample(item, true);
  } catch (error) {
    if (location.hash === destination) datasetFeedback(error.message, true);
  }
}

window.addEventListener("hashchange", openDataset);
openDataset();
refreshJob();
window.addEventListener("focus", refreshJob);
