const endpoint = "/api/missions";
const format = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });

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
  let testMission;
  let missions = [];
  let selectedId = null;
  let deleteId = null;
  let ready = false;
  let pending = false;
  let locked = false;
  let changed = false;

  function refreshReset(value = changed) {
    changed = value;
    fresh.hidden = !selectedId && !name.value.trim() && !changed;
  }

  function canEdit() {
    return ready && !pending && !locked;
  }

  function show(region, message = "", tone = "") {
    region.textContent = message;
    region.classList.toggle("error", tone === "error");
    region.classList.toggle("status-success", tone === "success");
    region.hidden = !message;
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
        applyTarget(item);
        name.value = item.name;
        show(feedback, "임무를 불러왔습니다.");
        location.hash = "mission";
      }, libraryFeedback);
      if (location.hash === "#saved-missions") {
        list.querySelector('[data-id="' + mission.id + '"]')?.focus();
      }
    });
    row.append(copy, entry);
    if (!locked) {
      const duplicate = document.createElement("button");
      duplicate.type = "button";
      duplicate.textContent = "복제";
      duplicate.disabled = !canEdit();
      duplicate.setAttribute("aria-label", mission.name + " 복제");
      duplicate.addEventListener("click", () => {
        if (!canEdit()) return;
        selectedId = null;
        applyTarget(mission);
        name.value = mission.name.slice(0, 76).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + " 복사본";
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
      row.append(duplicate, remove);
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
    save.disabled = !canEdit() || !name.value.trim();
    save.textContent = selectedId ? "변경 사항 저장" : "설정 저장";
    fresh.disabled = !canEdit();
    refreshReset();
    fresh.textContent = selectedId ? "새 임무 설정" : "입력 초기화";
    retry.disabled = pending;
    testLoad.disabled = !testMission || !canEdit();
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
    save.disabled = !canEdit() || !name.value.trim();
    refreshReset();
  });
  search.addEventListener("input", render);
  save.addEventListener("click", () => {
    if (!canEdit() || !name.value.trim()) return;
    const dataName = name.value.trim();
    const id = selectedId;
    operate(async () => {
      const saved = await requestMission(id ? endpoint + "/" + id : endpoint, {
        method: id ? "PATCH" : "POST",
        data: { ...readTarget(), name: dataName },
      });
      selectedId = saved.id;
      missions = id ? missions.map((item) => item.id === saved.id ? saved : item) : [saved, ...missions];
      name.value = saved.name;
      show(feedback, "임무를 저장했습니다.", "success");
    });
  });
  fresh.addEventListener("click", () => {
    if (!canEdit()) return;
    selectedId = null;
    name.value = "";
    resetTarget();
    show(feedback);
    render();
    name.focus();
  });
  retry.addEventListener("click", () => operate(refreshList, libraryFeedback));
  testLoad.addEventListener("click", () => {
    if (!testMission || !canEdit()) return;
    selectedId = null;
    applyTarget(testMission);
    name.value = testMission.name;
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
