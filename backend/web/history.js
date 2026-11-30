import { phases, goodPhases, badPhases } from "./run-status.js?v=alt-run-records";

const byId = id => document.getElementById(id);
const section = byId("history");
const form = byId("history-filters");
const status = byId("history-empty");
const messageAction = byId("history-message-action");
const resultTotal = byId("history-result-total");
const table = byId("history-scroll");
const exportButton = byId("history-export");
const previous = byId("history-prev");
const next = byId("history-next");
const pageSize = 7;
const lastPage = Math.floor((2 ** 32 - 1) / pageSize) + 1;
const maxRunId = 2n ** 64n - 1n;
const date = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "medium", hourCycle: "h23",
});
const csvDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "medium", hourCycle: "h23",
});
const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
let current;
let total = 0;
let historyRequest;
let visibleEntries = [];

const phaseGroups = {
  complete: ["landed"],
  progress: ["launching", "waiting", "arming", "takeoff", "transition", "cruise", "patrol",
    "returning", "failsafe", "signal_lost", "status_delayed", "stopping"],
  failed: ["failed", "interrupted"],
};

for (const [phase, label] of Object.entries(phases)) {
  form.elements.phase.add(new Option(label, phase));
}

function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1001-01-01") return false;
  const instant = new Date(value);
  return Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === value;
}

function validRunId(value) {
  return /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= maxRunId;
}

function getSearchState(params) {
  const filters = new URLSearchParams();
  const day = params.get("day");
  const runId = params.get("run_id");
  const phase = params.get("phase");
  const rawGroup = params.get("group");
  const rawPage = params.get("page");
  const group = !Object.hasOwn(phases, phase) && Object.hasOwn(phaseGroups, rawGroup) ? rawGroup : "";
  const page = /^[1-9]\d{0,9}$/.test(rawPage) && Number(rawPage) <= lastPage ? Number(rawPage) - 1 : 0;
  if (validDay(day)) filters.set("day", day);
  if (validRunId(runId)) filters.set("run_id", runId);
  if (Object.hasOwn(phases, phase)) filters.set("phase", phase);
  return { filters, group, page };
}

function historyQuery({ filters, group, page }) {
  const params = new URLSearchParams(filters);
  if (group) params.set("group", group);
  if (page) params.set("page", String(page + 1));
  return params.toString();
}

function historyHash(search) {
  return "#history" + (search ? "?" + search : "");
}

function syncForm({ filters, group }) {
  form.elements.day.value = filters.get("day") || "";
  form.elements.run_id.value = filters.get("run_id") || "";
  form.elements.run_id.setCustomValidity("");
  form.elements.phase.value = filters.get("phase") || "";
  for (const option of form.elements.group) {
    option.checked = !form.elements.phase.value && option.value === group;
  }
  if (form.elements.phase.value) form.querySelector("details").open = true;
}

function row(item, search) {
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
  link.href = "#run/" + item.id + (search ? "?" + new URLSearchParams({ back: search }) : "");
  link.className = "button route-button";
  link.textContent = "상세 보기";
  link.setAttribute("aria-label", "실행 #" + item.id + " 상세 보기");
  entry.insertCell().append(link);
  return entry;
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^(?:\s*[=+@-]|[\t\r\n])/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function downloadVisiblePage() {
  if (!visibleEntries.length || section.hidden || location.hash !== historyHash(historyQuery(current))) return;
  const header = ["실행 번호", "북쪽 좌표 (m)", "동쪽 좌표 (m)", "목표 고도 (m)", "상태", "시작 시각 (KST)"];
  const rows = visibleEntries.map(item => [item.id, item.north, item.east, item.altitude,
    phases[item.phase] || item.phase, csvDate.format(new Date(item.started_at))]);
  const csv = [header, ...rows].map(entry => entry.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "ALT-실행이력-" + (current.page + 1) + "페이지.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function readHistory(query, offset, limit, signal) {
  const params = new URLSearchParams(query);
  params.set("limit", limit);
  params.set("offset", offset);
  const response = await fetch("/api/runs?" + params, { cache: "no-store", signal });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(response.status === 503 ? "MySQL 연결을 확인한 뒤 다시 검색해 주세요."
      : typeof body.detail === "string" ? body.detail : "실행 이력을 불러오지 못했습니다.");
  }
  return response.json();
}

function readPhase(query, phase) {
  const params = new URLSearchParams(query);
  params.set("phase", phase);
  return params;
}

async function readResults(query, selectedGroup, selectedPage, signal) {
  const offset = selectedPage * pageSize;
  const grouped = phaseGroups[selectedGroup];
  if (!grouped) return readHistory(query, offset, pageSize, signal);
  if (grouped.length === 1) return readHistory(readPhase(query, grouped[0]), offset, pageSize, signal);

  // The API filters a single phase. Keep that filter on the server and merge the newest rows for this page.
  const end = offset + pageSize;
  const first = await Promise.all(grouped.map(async phase => {
    const params = readPhase(query, phase);
    const result = await readHistory(params, 0, Math.min(end, 50), signal);
    return { params, result };
  }));
  const total = first.reduce((count, { result }) => count + result.total, 0);
  if (offset >= total) return { items: [], total };
  const groups = await Promise.all(first.map(async ({ params, result }) => {
    const count = Math.min(end, result.total);
    while (result.items.length < count) {
      const next = await readHistory(params, result.items.length, Math.min(count - result.items.length, 50), signal);
      if (!next.items.length) break;
      result.items.push(...next.items);
    }
    return result;
  }));
  const items = groups.flatMap(result => result.items).sort((a, b) => b.id - a.id);
  return { items: items.slice(offset, end), total };
}

export async function openHistory() {
  const query = location.hash.slice("#history".length);
  const state = getSearchState(new URLSearchParams(query));
  const search = historyQuery(state);
  const destination = historyHash(search);
  if (location.hash !== destination) window.history.replaceState(window.history.state, "", destination);
  current = state;
  syncForm(state);

  historyRequest?.abort();
  const request = new AbortController();
  historyRequest = request;
  status.hidden = false;
  status.classList.remove("error");
  status.textContent = "실행 이력을 불러오는 중입니다.";
  messageAction.hidden = true;
  resultTotal.hidden = true;
  previous.disabled = next.disabled = true;
  exportButton.disabled = true;
  visibleEntries = [];
  table.setAttribute("aria-busy", "true");
  const { filters, group, page } = state;
  const filtered = Boolean(filters.size || group);
  byId("history-clear").disabled = !filtered && !page;
  try {
    const result = await readResults(filters, group, page, request.signal);
    if (request.signal.aborted || section.hidden || location.hash !== destination) return;
    total = result.total;
    const pages = Math.ceil(total / pageSize);
    if (page && page >= pages) {
      const fallback = historyQuery({ ...state, page: Math.max(0, pages - 1) });
      window.history.replaceState(window.history.state, "", historyHash(fallback));
      return openHistory();
    }
    byId("history-rows").replaceChildren(...result.items.map(item => row(item, search)));
    visibleEntries = result.items;
    exportButton.disabled = !visibleEntries.length;
    table.hidden = !total;
    status.hidden = Boolean(total);
    status.textContent = filtered ? "검색 조건에 맞는 실행이 없습니다." : "시뮬레이션을 시작하면 여기에 기록됩니다.";
    if (!total && filtered) {
      messageAction.dataset.action = "reset";
      messageAction.textContent = "검색 조건 초기화";
      messageAction.hidden = false;
    }
    resultTotal.textContent = "총 " + number.format(total) + "건";
    resultTotal.hidden = false;
    byId("history-pagination").hidden = pages <= 1;
    byId("history-page").textContent = (page + 1) + " / " + pages + " 페이지";
    previous.disabled = !page;
    next.disabled = page + 1 >= pages;
  } catch (error) {
    if (request.signal.aborted || section.hidden || location.hash !== destination) return;
    status.textContent = error.message;
    status.classList.add("error");
    table.hidden = true;
    byId("history-pagination").hidden = true;
    messageAction.dataset.action = "retry";
    messageAction.textContent = "다시 불러오기";
    messageAction.hidden = false;
  } finally {
    if (historyRequest === request) table.removeAttribute("aria-busy");
  }
}

function navigateTo(state) {
  const destination = historyHash(historyQuery(state));
  if (location.hash === destination) openHistory();
  else location.hash = destination;
}

function applyFilters() {
  const field = form.elements.run_id;
  const runId = field.value.trim();
  field.setCustomValidity(!runId || validRunId(runId) ? "" : "유효한 실행 번호를 입력해 주세요.");
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  values.set("run_id", runId);
  navigateTo(getSearchState(values));
}

function clearFilters() {
  form.reset();
  form.elements.run_id.setCustomValidity("");
  form.querySelector("details").open = false;
  navigateTo(getSearchState(new URLSearchParams()));
  form.elements.day.focus();
}

form.elements.run_id.addEventListener("input", event => event.target.setCustomValidity(""));
form.addEventListener("submit", event => {
  event.preventDefault();
  applyFilters();
});
form.addEventListener("change", event => {
  if (event.target.name === "group") {
    form.elements.phase.value = "";
    applyFilters();
  } else if (event.target.name === "phase") {
    if (event.target.value) {
      for (const option of form.elements.group) option.checked = false;
    } else if (!form.elements.group.value) form.elements.group.value = "";
  }
});
byId("history-clear").addEventListener("click", clearFilters);
exportButton.addEventListener("click", downloadVisiblePage);
messageAction.addEventListener("click", () => {
  if (messageAction.dataset.action === "reset") clearFilters();
  else openHistory();
});
previous.addEventListener("click", () => {
  if (current?.page) navigateTo({ ...current, page: current.page - 1 });
});
next.addEventListener("click", () => {
  if (current && (current.page + 1) * pageSize < total) navigateTo({ ...current, page: current.page + 1 });
});
