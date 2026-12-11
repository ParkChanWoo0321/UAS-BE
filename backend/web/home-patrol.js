import { createWaterMotion } from "./home-water.js?v=harbor-finish";
import { pulseHomeAction } from "./home-feedback.js?v=harbor-finish";
import { createQuayActivity } from "./home-quay-activity.js?v=harbor-scenes";
import { createHarborScenes } from "./home-harbor-program.js?v=quay-observations-2";

const backdrop = document.querySelector(".patrol-backdrop");
const quayActivity = createQuayActivity(backdrop);
const photo = backdrop.querySelector(".patrol-photo");
const scene = photo.querySelector(".patrol-motion");
const seaPhoto = new Image();
seaPhoto.src = new URL("./alt/patrol-city-port.webp", import.meta.url).href;
const seaPhotoReady = seaPhoto.decode().then(() => {
  backdrop.dataset.photoReady = "";
  return true;
}, () => false);
const harborScenes = createHarborScenes(photo, seaPhoto, quayActivity.roadQueue);
const vessel = scene.querySelector(".patrol-vessel");
const hull = vessel.querySelector(".patrol-hull");
const bowWave = vessel.querySelector(".patrol-bow-wave");
const aircraft = scene.querySelector(".patrol-aircraft");
const gimbalHead = aircraft.querySelector(".patrol-gimbal-head");
const shadow = scene.querySelector(".patrol-aircraft-shadow");
const beam = scene.querySelector(".patrol-gimbal-beam");
const searchSpot = scene.querySelector(".patrol-search-spot");
const reticle = scene.querySelector(".patrol-reticle");
const trawler = photo.querySelector(".patrol-traffic-trawler");
const coastalBoat = photo.querySelector(".patrol-traffic-coastal");
const vesselStern = { boat: vessel, x: 0.679, y: 0.681 };
const waterMotion = createWaterMotion(photo.querySelector(".patrol-water-motion"), [
  vesselStern,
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
const travelExponent = 1.45;
const vesselAtAircraftEntry = vesselStart - vesselTravel * travelAt(aircraftEntryDelay / trackingDuration);
const aircraftCatchDistance = aircraftStart - vesselAtAircraftEntry - aircraftFollowOffset;
// Photo coordinates in percent. A divergent crest leaves the stern and travels aft to the mark.
const channelBuoy = { x: 77.1, y: 71.65 };
const wakeSourceX = channelBuoy.x - 1.35;
const travelAtRelease = (100 * vesselStern.x + vesselStart - wakeSourceX) / vesselTravel;
const releaseProgress = 1 - (1 - travelAtRelease) ** (1 / travelExponent);
const wakeSourceY = 100 * vesselStern.y + vesselHeave(releaseProgress, travelAtRelease);
const wakeCrossingMs = 840;
const passage = photo.querySelector(".patrol-channel-passage");
passage.style.left = `${wakeSourceX}%`;
passage.style.top = `${wakeSourceY}%`;
passage.style.width = `${channelBuoy.x - wakeSourceX}%`;
passage.style.height = `${channelBuoy.y - wakeSourceY}%`;
passage.hidden = false;
let visible;
let assetsReady;
let frame = 0;
let patrolElapsed = 0;
let lastPatrolFrame = null;

function smooth(progress, start, end) {
  const fraction = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

function travelAt(progress) {
  return 1 - (1 - progress) ** travelExponent;
}

function vesselHeave(progress, travel) {
  return .75 * travel + .13 * Math.sin(progress * Math.PI * 6) * (1 - progress);
}

function paintBuoyPassage(elapsedMs) {
  const sinceRelease = elapsedMs - releaseProgress * trackingDuration;
  const front = Math.max(0, Math.min(1.7, sinceRelease / wakeCrossingMs));
  const crest = smooth(front, 0, .25) * (1 - smooth(front, 1.03, 1.7));
  const seconds = Math.max(0, (sinceRelease - wakeCrossingMs) / 1000);
  const decay = Math.exp(-1.7 * seconds) * (1 - smooth(seconds, 2.05, 2.65));
  const roll = Math.sin(7.3 * seconds) * decay;
  const lift = Math.sin(8.4 * seconds) * decay;
  passage.style.setProperty("--channel-front", front.toFixed(4));
  passage.style.setProperty("--channel-crest", crest.toFixed(4));
  passage.style.setProperty("--channel-roll", `${(22 * roll).toFixed(3)}deg`);
  passage.style.setProperty("--channel-lift", `${(-19 * lift).toFixed(3)}%`);
}

function paint(progress, trafficProgress) {
  const travel = travelAt(progress);
  const focus = smooth(progress, .50, .64);
  const following = smooth(progress, .61, .82);
  scene.style.setProperty("--patrol-follow-strength", focus);
  const attention = smooth(progress, .535, .645) * (1 - smooth(progress, .68, .84));
  const shipX = vesselStart - vesselTravel * travel;
  const swell = Math.sin(progress * Math.PI * 6) * (1 - progress);
  const shipY = vesselHeave(progress, travel);
  const aircraftTime = progress * trackingDuration - aircraftEntryDelay;
  const catchUp = Math.max(0, Math.min(1, aircraftTime / aircraftCatchUpDuration));
  // Close the gap smoothly until the aircraft and vessel are moving at the same speed.
  const remainingGap = aircraftCatchDistance * (1 - catchUp) ** 2 * (1 + catchUp / 2);
  const aircraftX = Math.min(shipX, vesselAtAircraftEntry) + aircraftFollowOffset + remainingGap;
  const bowStrength = (1 - progress) ** .62;
  vessel.style.translate = `${shipX}% ${shipY}%`;
  vessel.style.setProperty("--vessel-roll", `${.38 * swell}deg`);
  const glint = smooth(progress, .24, .30) * (1 - smooth(progress, .33, .41));
  hull.style.setProperty("--window-glint-opacity", String(.86 * glint));
  hull.style.setProperty("--window-glint-sweep", `${100 * (1 - smooth(progress, .24, .41))}%`);
  const focusHunt = smooth(progress, .515, .575) * (1 - smooth(progress, .575, .655));
  const focusHold = smooth(progress, .59, .675) * (1 - smooth(progress, .77, .91));
  hull.style.setProperty("--vessel-focus-blur", `${.86 * focusHunt}px`);
  hull.style.setProperty("--vessel-focus-contrast", String(1 + .14 * focusHold));
  bowWave.style.opacity = bowStrength;
  vessel.style.setProperty("--patrol-bow-energy", bowStrength);
  aircraft.style.translate = `${aircraftX}%`;
  const shadowOffset = aircraftX - 8.1 * (1 - smooth(progress, .18, .43));
  shadow.style.translate = `${shadowOffset}%`;
  shadow.style.opacity = .36 * smooth(progress, .075, .30);
  shadow.style.setProperty("--aircraft-shadow-x", String(67.7 + shadowOffset));
  aircraft.style.setProperty("--patrol-aircraft-x", String(67.7 + aircraftX));
  const trafficTravel = travelAt(trafficProgress);
  const trafficSwell = Math.sin(trafficProgress * Math.PI * 6) * (1 - trafficProgress);
  trawler.style.translate = `${-2.9 * trafficTravel}% ${.52 * trafficTravel}%`;
  coastalBoat.style.translate = `${-9.6 * trafficTravel}% ${.16 * trafficSwell}%`;
  photo.style.setProperty("--patrol-trawler-travel", trafficTravel);
  photo.style.setProperty("--patrol-attention", attention);
  photo.toggleAttribute("data-wake-reflecting", trafficProgress >= .74);
  waterMotion.updateWakePace(trafficProgress, bowStrength, attention);
  paintBuoyPassage(trafficProgress * trafficDuration);

  const cameraX = aircraftX + gimbal.x;
  const sweep = smooth(progress, .345, .565);
  const search = smooth(progress, .34, .405) * (1 - focus);
  const scanX = cameraX - 2.3 - 14.5 * sweep;
  const scanY = target.y - 4 + 3.2 * sweep;
  const targetX = scanX * (1 - focus) + (target.x + shipX) * focus;
  const targetY = scanY * (1 - focus) + (target.y + shipY) * focus;
  const yaw = Math.atan2((targetX - cameraX) * 1.5, targetY - gimbal.y) * (search + focus);
  const lensShift = Math.sin(yaw);
  gimbalHead.style.rotate = `${-yaw * 180 / Math.PI}deg`;
  gimbalHead.style.setProperty("--lens-center", `${50 + 19 * lensShift}%`);
  gimbalHead.style.setProperty("--lens-scale", String(1 - .36 * Math.abs(lensShift)));
  gimbalHead.style.setProperty("--lens-glint-x", `${36 - 23 * lensShift}%`);
  const width = 4.3 - 2.05 * focus;
  scene.style.setProperty("--patrol-beam-width", width);
  beam.style.setProperty("--beam-shape", `polygon(${cameraX - .13}% ${gimbal.y}%, ${cameraX + .13}% ${gimbal.y}%,
    ${targetX + width}% calc(${targetY}% + var(--patrol-aim-heave)),
    ${targetX + width * .52}% calc(${targetY + 2.2}% + var(--patrol-aim-heave)),
    ${targetX - width * .52}% calc(${targetY + 2.2}% + var(--patrol-aim-heave)),
    ${targetX - width}% calc(${targetY}% + var(--patrol-aim-heave)))`);
  beam.style.opacity = .56 * search + focus * (1 - .24 * following);
  searchSpot.style.left = `${targetX}%`;
  searchSpot.style.top = `${targetY + .65}%`;
  searchSpot.style.opacity = .69 * search;
  const frameSettled = smooth(progress, .60, .78);
  const trackingDim = smooth(progress, .80, .99);
  reticle.style.setProperty("--reticle-inset", `${-25 * (1 - frameSettled)}%`);
  reticle.style.setProperty("--reticle-lock", smooth(progress, .755, .81));
  reticle.style.opacity = smooth(progress, .565, .638) * (1 - .36 * trackingDim);
}

function suspendPatrol() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastPatrolFrame = null;
}

function stopPatrol() {
  suspendPatrol();
  delete scene.dataset.playing;
}

async function syncWaterMotion() {
  if (document.hidden || reduceMotion.matches) {
    waterMotion.stop();
    return;
  }
  if (await seaPhotoReady && !document.hidden && !reduceMotion.matches) waterMotion.start(seaPhoto);
}

function showStillScene() {
  paint(1, 1);
  scene.hidden = false;
}

function advancePatrol(timestamp) {
  if (lastPatrolFrame !== null) patrolElapsed += timestamp - lastPatrolFrame;
  lastPatrolFrame = timestamp;
  const progress = Math.min(patrolElapsed / trackingDuration, 1);
  const trafficProgress = Math.min(patrolElapsed / trafficDuration, 1);
  paint(progress, trafficProgress);
  if (trafficProgress === 1) {
    stopPatrol();
    backdrop.dataset.sceneSettled = "";
    if (document.getElementById("home-primary-label").textContent === "임무 관제") pulseHomeAction();
  } else frame = requestAnimationFrame(advancePatrol);
}

function setHomeActivity() {
  const active = Boolean(visible && !document.hidden && !reduceMotion.matches);
  harborScenes.setActive(active);
  quayActivity.setActive(active);
}

function syncSceneVisibility() {
  backdrop.toggleAttribute("data-scene-suspended", document.hidden);
  setHomeActivity();
  if (document.hidden) suspendPatrol();
  else if (!frame && scene.hasAttribute("data-playing")) frame = requestAnimationFrame(advancePatrol);
  syncWaterMotion();
}

async function play() {
  if (!visible || !scene.hidden) return;
  if (reduceMotion.matches) {
    showStillScene();
    await seaPhotoReady;
    if (visible && reduceMotion.matches) quayActivity.paintStill();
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
  harborScenes.arrival();
  patrolElapsed = 0;
  if (!document.hidden) frame = requestAnimationFrame(advancePatrol);
}

function restartPatrol() {
  if (!visible) return;
  delete backdrop.dataset.sceneSettled;
  stopPatrol();
  scene.hidden = true;
  play();
}

export function setHomePatrolVisible(show) {
  if (visible === show) return;
  visible = show;
  setHomeActivity();
  backdrop.setAttribute("aria-hidden", String(!show));
  if (show) restartPatrol();
  else {
    stopPatrol();
    showStillScene();
  }
}

document.addEventListener("visibilitychange", syncSceneVisibility);
reduceMotion.addEventListener("change", () => {
  setHomeActivity();
  syncWaterMotion();
  restartPatrol();
});

syncSceneVisibility();
