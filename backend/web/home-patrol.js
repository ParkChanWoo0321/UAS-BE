import { createWaterMotion } from "./home-water.js?v=patrol-current-backdrop";

const backdrop = document.querySelector(".patrol-backdrop");
const photo = backdrop.querySelector(".patrol-photo");
const scene = photo.querySelector(".patrol-motion");
const seaPhoto = new Image();
seaPhoto.src = new URL("./alt/patrol-city-port.webp", import.meta.url).href;
const seaPhotoReady = seaPhoto.decode().then(() => true, () => false);
const vessel = scene.querySelector(".patrol-vessel");
const aircraft = scene.querySelector(".patrol-aircraft");
const beam = scene.querySelector(".patrol-gimbal-beam");
const reticle = scene.querySelector(".patrol-reticle");
const trawler = photo.querySelector(".patrol-traffic-trawler");
const coastalBoat = photo.querySelector(".patrol-traffic-coastal");
const waterMotion = createWaterMotion(photo.querySelector(".patrol-water-motion"), [
  { boat: vessel, x: 0.679, y: 0.681 },
  { boat: trawler, x: 0.705, y: 0.675 },
  { boat: coastalBoat, x: 0.722, y: 0.685 },
]);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const trackingDuration = 4100;
const trafficDuration = 4800;
const aircraftEntryDelay = 500;
const aircraftCatchUpDuration = 2750;
const aircraftStart = 44;
const aircraftFollowOffset = 2.6;
const gimbal = { x: 62.7, y: 41.9 };
const target = { x: 63.3, y: 67.1 };
const vesselStart = 13.5;
const vesselTravel = 15;
const vesselAtAircraftEntry = vesselStart - vesselTravel * travelAt(aircraftEntryDelay / trackingDuration);
const aircraftCatchDistance = aircraftStart - vesselAtAircraftEntry - aircraftFollowOffset;
let visible;
let assetsReady;
let frame = 0;

function smooth(progress, start, end) {
  const fraction = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

function travelAt(progress) {
  return 1 - (1 - progress) ** 1.45;
}

function paint(progress, trafficProgress) {
  const travel = travelAt(progress);
  const focus = smooth(progress, .39, .54);
  const following = smooth(progress, .51, .79);
  const shipX = vesselStart - vesselTravel * travel;
  const swell = Math.sin(progress * Math.PI * 6) * (1 - progress);
  const shipY = .75 * travel + .13 * swell;
  const aircraftTime = progress * trackingDuration - aircraftEntryDelay;
  const catchUp = Math.max(0, Math.min(1, aircraftTime / aircraftCatchUpDuration));
  // Close the gap smoothly until the aircraft and vessel are moving at the same speed.
  const remainingGap = aircraftCatchDistance * (1 - catchUp) ** 2 * (1 + catchUp / 2);
  const aircraftX = Math.min(shipX, vesselAtAircraftEntry) + aircraftFollowOffset + remainingGap;
  vessel.style.translate = `${shipX}% ${shipY}%`;
  vessel.style.setProperty("--vessel-roll", `${.38 * swell}deg`);
  aircraft.style.translate = `${aircraftX}%`;
  const trafficTravel = travelAt(trafficProgress);
  const trafficSwell = Math.sin(trafficProgress * Math.PI * 6) * (1 - trafficProgress);
  trawler.style.translate = `${-2.9 * trafficTravel}% ${.52 * trafficTravel}%`;
  coastalBoat.style.translate = `${-9.6 * trafficTravel}% ${.16 * trafficSwell}%`;
  waterMotion.updateWakePace(trafficProgress);

  const cameraX = aircraftX + gimbal.x;
  const targetX = target.x + shipX + (1 - focus) * 2.7;
  const targetY = target.y + shipY;
  const width = 3.8 + 1.1 * focus;
  beam.style.setProperty("--beam-shape", `polygon(${cameraX - .13}% ${gimbal.y}%, ${cameraX + .13}% ${gimbal.y}%,
    ${targetX + width}% ${targetY}%, ${targetX + width * .52}% ${targetY + 2.2}%,
    ${targetX - width * .52}% ${targetY + 2.2}%, ${targetX - width}% ${targetY}%)`);
  beam.style.opacity = focus * (1 - .24 * following);
  reticle.style.opacity = smooth(progress, .49, .61);
}

function stopPatrol() {
  cancelAnimationFrame(frame);
  frame = 0;
  delete scene.dataset.playing;
}

async function syncWaterMotion() {
  if (reduceMotion.matches) {
    waterMotion.stop();
    return;
  }
  if (await seaPhotoReady && !reduceMotion.matches) waterMotion.start(seaPhoto);
}

function showStillScene() {
  paint(1, 1);
  scene.hidden = false;
}

async function play() {
  if (!visible || !scene.hidden) return;
  if (reduceMotion.matches) {
    showStillScene();
    return;
  }
  if (!assetsReady) {
    const original = new Image();
    original.src = "/static/alt/patrol-wooded-island.webp?v=coast-wider";
    assetsReady = original.decode().then(() => true, () => false);
  }
  const ready = await assetsReady;
  if (!visible || reduceMotion.matches || !scene.hidden) return;
  if (!ready) {
    assetsReady = undefined;
    showStillScene();
    return;
  }

  paint(0, 0);
  scene.hidden = false;
  scene.dataset.playing = "";
  let began;
  function advance(timestamp) {
    began ??= timestamp;
    const elapsed = timestamp - began;
    const trackingProgress = Math.min(elapsed / trackingDuration, 1);
    const trafficProgress = Math.min(elapsed / trafficDuration, 1);
    paint(trackingProgress, trafficProgress);
    frame = trafficProgress < 1 ? requestAnimationFrame(advance) : 0;
    if (trafficProgress === 1) delete scene.dataset.playing;
  }
  frame = requestAnimationFrame(advance);
}

export function setHomePatrolVisible(show) {
  if (visible === show) return;
  visible = show;
  backdrop.setAttribute("aria-hidden", String(!show));
  if (show) {
    scene.hidden = true;
    play();
  } else {
    stopPatrol();
    showStillScene();
  }
}

reduceMotion.addEventListener("change", () => {
  syncWaterMotion();
  if (!visible) return;
  stopPatrol();
  scene.hidden = true;
  play();
});

syncWaterMotion();
