const byId = id => document.getElementById(id);
const panel = byId("model-compare");
const form = byId("model-compare-form");
const runLabel = byId("model-compare-run");
const sample = byId("model-compare-image");
const preview = byId("model-compare-sample");
const thumbnail = byId("model-compare-thumb");
const filename = byId("model-compare-filename");
const status = byId("model-compare-status");
const results = byId("model-compare-results");
const submit = form.querySelector("button");
const svg = "http://www.w3.org/2000/svg";
const figures = [...results.querySelectorAll("figure")];
let trigger;
let revision = 0;
let route;
let sameVideo;
let comparisonSettings;
const sampleMetadata = new Map();

async function request(url, method = "GET") {
  const response = await fetch(url, {
    method, cache: "no-store", headers: method === "POST" ? { "X-Maritime-Control": "1" } : {},
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "비교 결과를 불러오지 못했습니다.");
  return data;
}

function report(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

export function closeCompare(focus = false) {
  ++revision;
  panel.hidden = true;
  if (focus && trigger?.isConnected) trigger.focus();
}
byId("model-compare-close").addEventListener("click", () => closeCompare(true));

export async function openCompare(job, button, trainingDate) {
  const ticket = ++revision;
  trigger = button;
  route = "/api/training/jobs/" + job.id + "/validation";
  runLabel.textContent = trainingDate ? trainingDate + " 학습" : "";
  panel.hidden = false;
  form.hidden = results.hidden = preview.hidden = true;
  report("이 학습에 사용한 검증 이미지를 불러오는 중입니다.");
  byId("model-compare-title").focus();
  try {
    const data = await request(route);
    if (ticket !== revision || panel.closest("section.history-workspace").hidden) return;
    sameVideo = data.split === "single_video";
    comparisonSettings = data;
    sample.replaceChildren(...data.ids.map((id, index) => new Option("이미지 " + (index + 1) + " · #" + id, id)));
    form.hidden = !data.ids.length;
    submit.disabled = sample.disabled = false;
    report(data.ids.length ? description() : "이 학습에 저장된 검증 이미지가 없습니다.");
    showSamplePreview();
  } catch (error) {
    if (ticket === revision) report(error.message, true);
  }
}

async function showSamplePreview() {
  preview.hidden = !sample.value;
  if (preview.hidden) return;
  const id = sample.value;
  const activeRoute = route;
  const selected = sample.selectedOptions[0];
  thumbnail.src = route + "/" + id + "/image";
  filename.textContent = selected.textContent;
  try {
    const item = sampleMetadata.get(id) ?? await request("/api/training/samples/" + id);
    sampleMetadata.set(id, item);
    if (panel.hidden || route !== activeRoute || sample.value !== id) return;
    const time = Number.isFinite(item.seconds) ? " · " + item.seconds.toLocaleString("ko-KR") + "초" : "";
    selected.textContent = (sample.selectedIndex + 1) + ". " + item.name + time;
    filename.textContent = item.name + time;
  } catch {
    // The validation copy remains viewable even if sample metadata is unavailable.
  }
}

function description() {
  const { confidence, image_size: imageSize, ids } = comparisonSettings;
  return "두 모델을 순찰 YOLO와 같은 설정에서 비교합니다. 감지 기준 " + Math.round(confidence * 100)
    + "% · 분석 크기 " + imageSize + " px."
    + (ids.length === 1 ? " 검증 이미지가 1장이므로 결과는 참고용입니다." : "")
    + (sameVideo ? " 이 검증 이미지는 학습 자료와 같은 영상에서 시간순으로 분리했습니다." : "");
}

function showPrediction(figure, detections, url) {
  figure.querySelector("img").src = url;
  const caption = figure.querySelector("figcaption span");
  caption.textContent = detections.length ? "선박 " + detections.length + "척 감지" : "감지된 선박 없음";
  const boxes = detections.map(({ left, top, right, bottom, confidence }) => {
    const rectangle = document.createElementNS(svg, "rect");
    for (const [attribute, value] of Object.entries({
      x: left, y: top, width: right - left, height: bottom - top,
    })) rectangle.setAttribute(attribute, value * 1000);
    const label = document.createElementNS(svg, "title");
    label.textContent = "신뢰도 " + Math.round(confidence * 100) + "%";
    rectangle.append(label);
    return rectangle;
  });
  figure.querySelector("svg").replaceChildren(...boxes);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!sample.value || submit.disabled) return;
  const ticket = ++revision;
  const url = route + "/" + sample.value;
  results.hidden = true;
  submit.disabled = sample.disabled = true;
  report("기본 모델과 학습 모델로 이미지를 분석하는 중입니다.");
  try {
    const prediction = await request(url + "/compare", "POST");
    if (ticket !== revision) return;
    for (const figure of figures) showPrediction(figure, prediction[figure.dataset.modelResult], url + "/image");
    results.hidden = false;
    report(description());
  } catch (error) {
    if (ticket === revision) report(error.message, true);
  } finally {
    if (ticket === revision) submit.disabled = sample.disabled = false;
  }
});
sample.addEventListener("change", () => {
  results.hidden = true;
  report(description());
  showSamplePreview();
});
