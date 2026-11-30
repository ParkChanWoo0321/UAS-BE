export function createFlightCamera(mission) {
  const byId = id => document.getElementById(id);
  const preview = byId("flight-camera-preview");
  const dialog = byId("flight-camera-dialog");
  const viewer = byId("flight-camera-viewer");
  const screen = byId("flight-camera-screen");
  const image = byId("flight-camera-image");
  const status = byId("flight-camera-status");
  let stream = null;
  let activeRun = null;

  function showStatus(text, live = false) {
    if (status.textContent !== text) status.textContent = text;
    screen.dataset.live = String(live);
    image.hidden = !live;
    if (!live) image.removeAttribute("src");
  }

  function sync() {
    preview.hidden = !activeRun;
    if (!activeRun || mission.hidden || document.hidden) {
      stream?.close();
      stream = null;
      showStatus("카메라 연결 중");
      if (dialog.open && (!activeRun || mission.hidden)) dialog.close();
      return;
    }
    if (stream) return;
    const connection = new EventSource(`/api/runs/${activeRun}/camera`);
    stream = connection;
    connection.addEventListener("open", () => {
      if (stream === connection) showStatus("카메라 영상 대기 중");
    });
    connection.addEventListener("frame", (event) => {
      if (stream !== connection) return;
      image.src = "data:image/jpeg;base64," + event.data;
      showStatus("실시간", true);
    });
    connection.addEventListener("stalled", () => {
      if (stream === connection) showStatus("카메라 영상 대기 중");
    });
    connection.addEventListener("ended", () => {
      if (stream !== connection) return;
      connection.close();
      showStatus("카메라 연결 종료");
      if (dialog.open) dialog.close();
    });
    connection.addEventListener("error", () => {
      if (stream === connection) showStatus("카메라 재연결 중");
    });
  }

  preview.addEventListener("click", () => {
    dialog.showModal();
    viewer.append(screen);
  });
  dialog.addEventListener("close", () => {
    preview.append(screen);
    if (!preview.hidden && !mission.hidden) preview.focus({ preventScroll: true });
  });
  new MutationObserver(sync).observe(mission, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", sync);

  return {
    setRun(id) {
      if (id === activeRun) return;
      stream?.close();
      stream = null;
      activeRun = id;
      showStatus("카메라 연결 중");
      sync();
    },
  };
}
