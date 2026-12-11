const byId = id => document.getElementById(id);
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const visible = () => document.body.dataset.view === "home" && !document.hidden;
const animate = () => motion.matches && visible();
const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });

const altitude = byId("home-altitude");
const altitudeValue = byId("home-altitude-value");
let latestAltitude;
let altitudeRun;
let altitudeTimer;
let lastAltitudePaint = 0;
let altitudeAnimation;

function paintAltitude() {
  altitudeTimer = undefined;
  const text = latestAltitude;
  if (!text) {
    altitude.hidden = true;
    lastAltitudePaint = 0;
    return;
  }
  const changed = altitudeValue.textContent !== text;
  if (changed && !altitude.hidden && animate()) {
    altitudeAnimation?.cancel();
    altitudeAnimation = altitudeValue.animate([
      { opacity: .42, translate: "0 3px" }, { opacity: 1, translate: "0 0" },
    ], { id: "home-live-altitude", duration: 195, easing: "ease-out" });
  }
  altitudeValue.textContent = text;
  altitude.hidden = false;
  lastAltitudePaint = performance.now();
}

export function updateHomeAltitude(runId, value) {
  const text = Number.isFinite(value) ? number.format(value) + " m" : undefined;
  if (text === latestAltitude && runId === altitudeRun) return;
  const reset = runId !== altitudeRun || !text || altitude.hidden || !animate();
  latestAltitude = text;
  altitudeRun = runId;
  clearTimeout(altitudeTimer);
  if (reset) {
    altitudeAnimation?.cancel();
    if (!text || !visible()) altitude.hidden = true;
    else paintAltitude();
    return;
  }
  const wait = 360 - (performance.now() - lastAltitudePaint);
  if (wait <= 0) paintAltitude();
  else altitudeTimer = setTimeout(paintAltitude, wait);
}

const failure = byId("home-request-notice");
let requestFailed = false;
let errorMotion;
export function renderHomeRequestError(failed) {
  if (failed === requestFailed) return;
  requestFailed = failed;
  const height = failure.getBoundingClientRect().height;
  errorMotion?.cancel();
  failure.hidden = false;
  if (!failed && failure.contains(document.activeElement) && visible()) byId("home-primary").focus({ preventScroll: true });
  failure.inert = !failed;
  if (!animate()) {
    failure.hidden = !failed;
    return;
  }
  const full = failure.offsetHeight + "px";
  const frames = [{ height: (height || 0) + "px", opacity: height ? 1 : 0 }, { height: failed ? full : "0px", opacity: failed ? 1 : 0 }];
  const animation = failure.animate(frames, { id: failed ? "home-request-error-open" : "home-request-error-close",
    duration: 210, easing: "ease-in-out", fill: "both" });
  errorMotion = animation;
  animation.finished.then(() => {
    if (errorMotion !== animation) return;
    failure.hidden = !requestFailed;
    errorMotion = undefined;
    animation.cancel();
  }, () => {});
}

const trainingProgress = byId("home-training-progress");
const liveJob = job => job?.status === "running" || job?.status === "queued";
let trainingRequest;
let trainingSource;
let trainingTimer;
let trainingPaint;
let trainingJob;

export function readTrainingOverview() {
  trainingRequest ??= fetch("/api/training/jobs/latest", { cache: "no-store" }).then(async response => {
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(typeof result.detail === "string" ? result.detail : "학습 상태를 읽을 수 없습니다.");
    }
    return response.json();
  }).finally(() => { trainingRequest = undefined; });
  return trainingRequest;
}

export function renderHomeTraining(job) {
  trainingJob = job;
  const active = liveJob(job);
  const valid = Number.isFinite(job?.epoch) && Number.isFinite(job?.epochs) && job.epochs > 0;
  const show = active && valid;
  if (!show && trainingProgress.hidden) return;
  if (show && !trainingProgress.hidden && !trainingPaint &&
      trainingProgress.value === Math.min(job.epoch, job.epochs) && trainingProgress.max === job.epochs) return;
  const oldValue = trainingProgress.value / trainingProgress.max;
  trainingPaint?.cancel();
  trainingPaint = undefined;
  if (show) {
    trainingProgress.max = job.epochs;
    trainingProgress.value = job.epoch;
    trainingProgress.hidden = false;
    trainingProgress.style.setProperty("--job-fraction", trainingProgress.value / trainingProgress.max);
    if (animate() && oldValue !== trainingProgress.value / trainingProgress.max) {
      trainingProgress.animate([
        { "--job-fraction": oldValue }, { "--job-fraction": trainingProgress.value / trainingProgress.max },
      ], { id: "home-job-progress", duration: 280, easing: "ease-out" });
    }
  } else if (animate()) {
    const finish = trainingProgress.animate([{ opacity: 1 }, { opacity: 0 }], {
      id: "home-job-progress-end", duration: 200, fill: "both",
    });
    trainingPaint = finish;
    finish.finished.then(() => {
      if (trainingPaint !== finish) return;
      trainingProgress.hidden = true;
      trainingPaint = undefined;
      finish.cancel();
    }, () => {});
  } else trainingProgress.hidden = true;
}

async function readHomeJob() {
  if (!visible() || trainingSource) return;
  try {
    const { job } = await readTrainingOverview();
    if (!trainingSource) renderHomeTraining(job);
  } catch {
    // The training page continues to own any actionable diagnostics.
  } finally {
    if (!trainingSource && visible() && liveJob(trainingJob)) {
      clearTimeout(trainingTimer);
      trainingTimer = setTimeout(readHomeJob, 1500);
    }
  }
}

export function useTrainingJobSource(read) {
  trainingSource = read;
  clearTimeout(trainingTimer);
}

let homeVisible;
export function setHomeOverviewVisible(value) {
  if (value === homeVisible) return;
  homeVisible = value;
  if (value) {
    paintAltitude();
    if (trainingSource) trainingSource();
    else readHomeJob();
  } else {
    clearTimeout(trainingTimer);
    clearTimeout(altitudeTimer);
  }
}

document.addEventListener("visibilitychange", () => {
  clearTimeout(trainingTimer);
  if (visible()) {
    paintAltitude();
    if (!trainingSource) readHomeJob();
  } else {
    clearTimeout(altitudeTimer);
  }
});
