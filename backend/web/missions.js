const endpoint = "/api/missions";
const format = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
const draftKey = "alt.mission-draft.v1";
const draftFields = { name: 80, north: 64, east: 64, altitude: 64 };

function validDraft(value) {
  return value && Object.entries(draftFields).every(([field, limit]) =>
    typeof value[field] === "string" && value[field].length <= limit);
}

function writeDraft(draft) {
  try {
    if (draft) window.sessionStorage.setItem(draftKey, JSON.stringify(draft));
    else window.sessionStorage.removeItem(draftKey);
  } catch {
    // The form remains usable when browser storage is unavailable.
  }
}

function readDraft() {
  try {
    const raw = window.sessionStorage.getItem(draftKey);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (validDraft(draft)) {
      return Object.fromEntries(Object.keys(draftFields).map(field => [field, draft[field]]));
    }
  } catch {
    // Ignore an unavailable or malformed draft.
  }
  writeDraft(null);
  return null;
}

async function requestMission(path, { method = "GET", data } = {}) {
  const headers = method === "GET" ? {} : { "X-Maritime-Control": "1" };
  const request = { cache: "no-store", method, headers };
  if (data) {
    headers["Content-Type"] = "application/json";
    request.body = JSON.stringify(data);
  }
  const response = await fetch(path, request);
  if (response.status === 204) return;
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(body.detail || "임무 설정 요청을 처리하지 못했습니다.");
    error.status = response.status;
    throw error;
  }
  return body;
}

export function createMissionControls({ readTarget, applyTarget, resetTarget }) {
  const byId = (name) => document.getElementById("mission-" + name);
  const list = byId("list");
  const name = byId("name");
  const save = byId("save");
  const editing = byId("editing");
  const fresh = byId("new");
  const empty = byId("empty");
  const search = byId("search");
  const retry = byId("retry");
  const feedback = byId("feedback");
  const libraryFeedback = byId("library-feedback");
  const dialog = byId("delete-dialog");
  const description = byId("delete-description");
  const testPreset = byId("test-preset");
  const testLoad = byId("test-load");
  const form = byId("form");
  const draftNotice = byId("draft");
  const restore = byId("draft-restore");
  const dismiss = byId("draft-dismiss");
  const inputs = { name, north: form.elements.north, east: form.elements.east, altitude: form.elements.altitude };
  const readInputs = () => Object.fromEntries(Object.entries(inputs).map(([field, input]) => [field, input.value]));
  const initialInputs = readInputs();
  let baseline = initialInputs;
  let draft = readDraft();
  let offerDraft = Boolean(draft);
  let testMission;
  let missions = [];
  let selectedId = null;
  let deleteId = null;
  let ready = false;
  let pending = false;
  let locked = false;
  let changed = false;
  let targetValid = false;

  function refreshReset(value = changed) {
    changed = value;
    fresh.hidden = !selectedId && !name.value.trim() && !changed;
  }

  function canEdit() {
    return ready && !pending && !locked;
  }

  function updateSave() {
    save.disabled = !canEdit() || !targetValid || !name.value.trim();
  }

  function show(region, message = "", tone = "") {
    region.textContent = message;
    region.classList.toggle("error", tone === "error");
    region.classList.toggle("status-success", tone === "success");
    region.hidden = !message;
  }

  function renderDraft() {
    draftNotice.hidden = !offerDraft || locked;
    restore.disabled = pending;
  }

  function clearDraft() {
    draft = null;
    offerDraft = false;
    writeDraft(null);
    renderDraft();
  }

  function storeDraft() {
    if (locked) return;
    const current = readInputs();
    if (!validDraft(current)) return;
    if (Object.keys(current).every(field => current[field] === baseline[field])) {
      if (!offerDraft) clearDraft();
      return;
    }
    draft = current;
    offerDraft = false;
    writeDraft(draft);
    renderDraft();
  }

  function useTarget(mission, title) {
    // Keep the previous unsaved inputs available after a different mission is opened.
    offerDraft = Boolean(draft);
    applyTarget(mission);
    name.value = title;
    baseline = readInputs();
    renderDraft();
  }

  function makeRow(mission) {
    const selected = selectedId === mission.id;
    const row = document.createElement("li");
    row.className = "mission-item";
    const copy = document.createElement("div");
    copy.className = "mission-entry";
    const title = document.createElement("strong");
    title.textContent = mission.name;
    const values = document.createElement("code");
    values.textContent = "N " + format.format(mission.north) + " / E " + format.format(mission.east)
      + " m · 고도 " + format.format(mission.altitude) + " m";
    copy.append(title, values);
    const entry = document.createElement("button");
    entry.type = "button";
    entry.className = "mission-load";
    entry.textContent = "불러오기";
    entry.disabled = !canEdit();
    entry.dataset.id = mission.id;
    entry.setAttribute("aria-label", mission.name + " 불러오기");
    if (selected) row.classList.add("selected");
    entry.addEventListener("click", async () => {
      if (!canEdit()) return;
      await operate(async () => {
        const item = await requestMission(endpoint + "/" + mission.id);
        if (locked || location.hash !== "#saved-missions") return;
        selectedId = item.id;
        useTarget(item, item.name);
        show(feedback, "임무를 불러왔습니다.");
        location.hash = "mission";
      }, libraryFeedback);
      if (location.hash === "#saved-missions") {
        list.querySelector('[data-id="' + mission.id + '"]')?.focus();
      }
    });
    row.append(copy, entry);
    if (!locked) {
      const menu = document.createElement("details");
      menu.className = "mission-item-menu";
      const summary = document.createElement("summary");
      summary.textContent = "더 보기";
      summary.setAttribute("aria-label", mission.name + " 더 보기");
      const options = document.createElement("div");
      options.className = "mission-item-options";
      const duplicate = document.createElement("button");
      duplicate.type = "button";
      duplicate.textContent = "복제";
      duplicate.disabled = !canEdit();
      duplicate.setAttribute("aria-label", mission.name + " 복제");
      duplicate.addEventListener("click", () => {
        if (!canEdit()) return;
        selectedId = null;
        useTarget(mission, mission.name.slice(0, 76).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + " 복사본");
        show(feedback, "좌표와 고도를 복사했습니다. 이름을 확인하고 저장하세요.");
        render();
        location.hash = "mission";
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "mission-delete danger";
      remove.disabled = !canEdit();
      remove.setAttribute("aria-label", mission.name + " 삭제");
      remove.textContent = "삭제";
      remove.addEventListener("click", () => {
        deleteId = mission.id;
        dialog.returnValue = "";
        description.textContent = "‘" + mission.name + "’ 임무를 삭제할까요?";
        dialog.showModal();
      });
      options.append(duplicate, remove);
      menu.append(summary, options);
      row.append(menu);
    }
    return row;
  }

  function render() {
    const scroll = list.scrollTop;
    const query = search.value.trim().toLocaleLowerCase("ko-KR");
    const matches = missions.filter(mission => mission.name.toLocaleLowerCase("ko-KR").includes(query));
    list.replaceChildren(...matches.map(makeRow));
    list.scrollTop = scroll;
    empty.hidden = matches.length > 0;
    empty.textContent = !ready ? "저장된 임무를 불러오는 중입니다."
      : query ? "검색한 이름과 일치하는 임무가 없습니다." : "아직 저장된 임무가 없습니다.";
    byId("search-label").hidden = !missions.length;
    name.disabled = !canEdit();
    updateSave();
    save.textContent = selectedId ? "변경 사항 저장" : "설정 저장";
    const loaded = missions.find(item => item.id === selectedId);
    editing.hidden = !loaded;
    editing.textContent = loaded ? loaded.name + " 편집 중" : "";
    fresh.disabled = !canEdit();
    refreshReset();
    fresh.textContent = selectedId ? "새 임무 설정" : "입력 초기화";
    retry.disabled = pending;
    testLoad.disabled = !testMission || !canEdit();
    renderDraft();
  }

  async function refreshList() {
    missions = await requestMission(endpoint);
    if (!missions.some((mission) => mission.id === selectedId)) selectedId = null;
    ready = true;
    retry.hidden = true;
  }

  async function operate(action, region = feedback) {
    if (pending) return;
    pending = true;
    show(region);
    render();
    try {
      await action();
    } catch (error) {
      if (error.status === 404) {
        try { await refreshList(); } catch { retry.hidden = false; }
      }
      if (!ready) retry.hidden = false;
      show(region, error instanceof TypeError || error instanceof SyntaxError
        ? "임무 설정을 불러오지 못했습니다. 서버 연결을 확인해 주세요."
        : error.message, "error");
    } finally {
      pending = false;
      render();
    }
  }

  name.addEventListener("input", () => {
    updateSave();
    refreshReset();
  });
  form.addEventListener("input", storeDraft);
  restore.addEventListener("click", () => {
    if (!offerDraft || !draft || locked || pending) return;
    const previous = draft;
    offerDraft = false;
    selectedId = null;
    baseline = initialInputs;
    applyTarget(previous);
    name.value = previous.name;
    show(feedback, "임시 입력을 불러왔습니다. 새 임무로 저장할 수 있습니다.", "success");
    render();
    (name.disabled ? inputs.north : name).focus();
  });
  dismiss.addEventListener("click", () => {
    if (!offerDraft || locked) return;
    clearDraft();
    (name.disabled ? inputs.north : name).focus();
  });
  search.addEventListener("input", render);
  save.addEventListener("click", () => {
    if (!canEdit() || !targetValid || !name.value.trim()) return;
    const dataName = name.value.trim();
    const id = selectedId;
    const submitted = readInputs();
    operate(async () => {
      const saved = await requestMission(id ? endpoint + "/" + id : endpoint, {
        method: id ? "PATCH" : "POST",
        data: { ...readTarget(), name: dataName },
      });
      selectedId = saved.id;
      missions = id ? missions.map((item) => item.id === saved.id ? saved : item) : [saved, ...missions];
      name.value = saved.name;
      baseline = { ...submitted, name: saved.name };
      clearDraft();
      storeDraft();
      show(feedback, "임무를 저장했습니다.", "success");
    });
  });
  fresh.addEventListener("click", () => {
    if (!canEdit()) return;
    selectedId = null;
    name.value = "";
    resetTarget();
    baseline = readInputs();
    clearDraft();
    show(feedback);
    render();
    name.focus();
  });
  retry.addEventListener("click", () => operate(refreshList, libraryFeedback));
  testLoad.addEventListener("click", () => {
    if (!testMission || !canEdit()) return;
    selectedId = null;
    useTarget(testMission, testMission.name);
    show(feedback, "시뮬레이션에 배치된 선박의 좌표를 불러왔습니다.");
    render();
    location.hash = "mission";
  });
  dialog.addEventListener("close", async () => {
    if (dialog.returnValue !== "delete" || !canEdit()) return;
    const id = deleteId;
    await operate(async () => {
      await requestMission(endpoint + "/" + id, { method: "DELETE" });
      missions = missions.filter((item) => item.id !== id);
      if (selectedId === id) {
        selectedId = null;
        name.value = "";
      }
      show(libraryFeedback, "임무를 삭제했습니다.");
    }, libraryFeedback);
    if (location.hash === "#saved-missions") {
      (list.querySelector(".mission-load") ?? byId("library-title")).focus();
    }
  });
  window.addEventListener("hashchange", () => {
    if (location.hash === "#saved-missions") operate(refreshList, libraryFeedback);
    else if (dialog.open) dialog.close();
  });
  operate(refreshList, libraryFeedback);
  return {
    refreshReset,
    storeDraft,
    clearDraft,
    loadRunTarget(run) {
      if (pending || locked) return false;
      selectedId = null;
      useTarget(run, "");
      show(feedback, "실행 #" + run.id + "의 좌표와 고도를 불러왔습니다.", "success");
      render();
      return true;
    },
    setTargetValid(valid) {
      targetValid = valid;
      updateSave();
    },
    setTestMission(preset) {
      const firstLoad = !testMission && preset;
      testMission = preset;
      testPreset.hidden = !preset;
      if (firstLoad) {
        byId("test-values").textContent = "N " + format.format(preset.north) + " m / E "
          + format.format(preset.east) + " m · 고도 " + format.format(preset.altitude) + " m";
      }
      testLoad.disabled = !preset || !canEdit();
    },
    lockInputs(value) {
      if (locked === value) return;
      locked = value;
      if (locked && dialog.open) dialog.close();
      render();
    },
  };
}
