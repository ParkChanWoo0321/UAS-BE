import { phases, goodPhases, badPhases } from "./run-status.js?v=alt-run-records";

const byId = id => document.getElementById(id);
const section = byId("history");
const form = byId("history-filters");
const status = byId("history-empty");
const table = byId("history-scroll");
const previous = byId("history-prev");
const next = byId("history-next");
const pageSize = 10;
const date = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "medium", hourCycle: "h23",
});
const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
let filters = new URLSearchParams();
let page = 0;
let total = 0;
let revision = 0;

for (const [phase, label] of Object.entries(phases)) {
  form.elements.phase.add(new Option(label, phase));
}

function row(item) {
  const entry = document.createElement("tr");
  for (const value of [
    "#" + item.id,
    "N " + number.format(item.north) + " m / E " + number.format(item.east) + " m",
    number.format(item.altitude) + " m",
  ]) entry.insertCell().textContent = value;
  const state = document.createElement("span");
  state.className = "history-phase";
  state.textContent = phases[item.phase] || item.phase;
  state.classList.toggle("good", goodPhases.has(item.phase));
  state.classList.toggle("bad", badPhases.has(item.phase));
  entry.insertCell().append(state);
  entry.insertCell().textContent = date.format(new Date(item.started_at));
  const link = document.createElement("a");
  link.href = "#run/" + item.id;
  link.className = "button route-button";
  link.textContent = "상세 보기";
  link.setAttribute("aria-label", "실행 #" + item.id + " 상세 보기");
  entry.insertCell().append(link);
  return entry;
}

export async function openHistory() {
  const ticket = ++revision;
  const query = new URLSearchParams(filters);
  query.set("limit", pageSize);
  query.set("offset", page * pageSize);
  status.hidden = false;
  status.classList.remove("error");
  status.textContent = "실행 이력을 불러오는 중입니다.";
  previous.disabled = next.disabled = true;
  table.setAttribute("aria-busy", "true");
  byId("history-clear").disabled = !filters.size;
  try {
    const response = await fetch("/api/runs?" + query, { cache: "no-store" });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(response.status === 503 ? "MySQL 연결을 확인한 뒤 다시 검색해 주세요."
        : typeof body.detail === "string" ? body.detail : "실행 이력을 불러오지 못했습니다.");
    }
    const result = await response.json();
    if (ticket !== revision || section.hidden) return;
    total = result.total;
    const pages = Math.ceil(total / pageSize);
    if (page && page >= pages) {
      page = Math.max(0, pages - 1);
      return openHistory();
    }
    byId("history-rows").replaceChildren(...result.items.map(row));
    table.hidden = !total;
    status.hidden = Boolean(total);
    status.textContent = filters.size ? "검색 조건에 맞는 실행이 없습니다." : "시뮬레이션을 시작하면 여기에 기록됩니다.";
    byId("history-pagination").hidden = pages <= 1;
    byId("history-page").textContent = (page + 1) + " / " + pages + " · 총 " + number.format(total) + "건";
    previous.disabled = !page;
    next.disabled = page + 1 >= pages;
  } catch (error) {
    if (ticket !== revision || section.hidden) return;
    status.textContent = error.message;
    status.classList.add("error");
    table.hidden = true;
    byId("history-pagination").hidden = true;
  } finally {
    if (ticket === revision) table.removeAttribute("aria-busy");
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  filters = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (value.trim()) filters.set(key, value.trim());
  }
  page = 0;
  openHistory();
});
byId("history-clear").addEventListener("click", () => {
  form.reset();
  filters = new URLSearchParams();
  page = 0;
  openHistory();
});
previous.addEventListener("click", () => { if (page) { page--; openHistory(); } });
next.addEventListener("click", () => { if ((page + 1) * pageSize < total) { page++; openHistory(); } });
