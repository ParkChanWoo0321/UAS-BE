import { closeCompare, openCompare } from "./model-compare.js?v=alt-capture-checks";

const byId = id => document.getElementById(id);
const section = byId("training-history");
const status = byId("training-history-status");
const prior = byId("training-history-prev");
const next = byId("training-history-next");
const pageSize = 10;
const date = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
const number = new Intl.NumberFormat("ko-KR");
const states = {
  queued: ["대기 중", ""], running: ["학습 중", ""], completed: ["완료", "good"],
  failed: ["실패", "bad"], needs_retraining: ["재학습 필요", "warning"],
};
let page = 0;
let pages = 0;
let revision = 0;

function renderRow(job) {
  const row = document.createElement("tr");
  const timestamp = new Date(String(job.created_at || "").replace(" ", "T") + "Z");
  row.insertCell().textContent = Number.isFinite(timestamp.getTime()) ? date.format(timestamp) : "—";
  const badge = document.createElement("span");
  const [name, tone] = states[job.status] || [job.status, ""];
  badge.className = "status-pill " + tone;
  badge.textContent = name;
  row.insertCell().append(badge);
  const result = job.status === "needs_retraining" ? null : job.summary;
  const metric = result?.metrics?.map50;
  for (const value of [
    number.format(job.epochs) + "회", number.format(job.image_size) + " px",
    Number.isFinite(result?.train) ? number.format(result.train) + "장" : "—",
    Number.isFinite(result?.validation) ? number.format(result.validation) + "장" : "—",
  ]) row.insertCell().textContent = value;
  const score = row.insertCell();
  score.textContent = Number.isFinite(metric) ? (metric * 100).toFixed(1) + "%" : "—";
  if (Number.isFinite(metric) && result.validation === 1) {
    const note = document.createElement("small");
    note.className = "metric-sample-note";
    note.textContent = "참고용";
    score.append(note);
  }
  const actions = row.insertCell();
  if (job.status === "completed") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "모델 비교";
    button.setAttribute("aria-controls", "model-compare");
    button.addEventListener("click", () => openCompare(job, button));
    actions.append(button);
  }
  return row;
}

async function load() {
  const version = ++revision;
  status.classList.remove("error");
  status.textContent = "학습 이력을 불러오는 중입니다.";
  prior.disabled = next.disabled = true;
  try {
    const response = await fetch("/api/training/jobs?limit=" + pageSize + "&offset=" + (page * pageSize), { cache: "no-store" });
    if (!response.ok) throw new Error("학습 이력을 불러오지 못했습니다.");
    const result = await response.json();
    if (version !== revision || section.hidden) return;
    pages = Math.ceil(result.total / pageSize);
    if (page && page >= pages) {
      page = Math.max(0, pages - 1);
      return load();
    }
    byId("training-history-rows").replaceChildren(...result.items.map(renderRow));
    byId("training-history-table").hidden = !result.items.length;
    status.textContent = result.total ? "" : "아직 학습 이력이 없습니다.";
    byId("training-history-pagination").hidden = pages <= 1;
    byId("training-history-page").textContent = (page + 1) + " / " + pages;
    prior.disabled = page === 0;
    next.disabled = page + 1 >= pages;
  } catch (error) {
    if (version !== revision || section.hidden) return;
    status.textContent = error.message;
    status.classList.add("error");
    byId("training-history-table").hidden = true;
    byId("training-history-pagination").hidden = true;
  }
}

export function openTrainingHistory() {
  page = 0;
  closeCompare();
  load();
}

prior.addEventListener("click", () => { if (page) { page--; load(); } });
next.addEventListener("click", () => { if (page + 1 < pages) { page++; load(); } });

