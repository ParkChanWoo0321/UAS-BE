import { seaScenes } from './home-harbor-sea.js';
import { yardScenes } from './home-harbor-yard.js';
import { detailScenes } from './home-harbor-details.js';
import { roadScenes } from './home-harbor-road.js';

import { coastScenes, coastalDetails } from './home-harbor-coastal.js?v=harbor-crossing';
import { portScenes, portDetails } from './home-harbor-port.js';
import { weatherScenes } from './home-harbor-weather-scenes.js';
import { vesselEpisodes } from './home-harbor-vessels.js';
import { workdayEpisodes } from './home-harbor-workday.js?v=quay-lift';
import { observationEpisodes } from './home-harbor-observations.js';
import { waterfrontScenes } from './home-harbor-waterfront.js';
import { quayOperations } from './home-harbor-operations.js';
import { atmosphereScenes } from './home-harbor-atmosphere.js';
import { marineScenes } from './home-harbor-marine.js?v=offshore';
import { workshopScenes } from './home-harbor-workshops.js';
import { streetsideScenes } from './home-harbor-streets.js';
import { shorelifeScenes } from './home-harbor-shorelife.js';
import { perspectiveScenes } from './home-harbor-perspective.js';

function alternate(...groups) {
  const size = Math.max(...groups.map(scenes => scenes.length));
  return Array.from({ length: size }, (_, index) =>
    groups.map(scenes => scenes[index]).filter(Boolean)).flat();
}

// These episodes draw extra boats on the canvas for their duration.
const temporaryVesselScenes = new Set([
  'research-sub', 'boat-outriggers', 'boat-hook', 'fireboat-spray', 'raft-check',
  'dredge-drain', 'pedal-paddlewheel', 'lift-footbridge', 'mooring-sleeve', 'hydrofoil-lift',
  'sinking-dock', 'ferry-passage', 'kayak-roll', 'fishing-light', 'side-platform', 'satellite-dish',
  'pilot-match', 'workboat-turn', 'supply-handoff', 'berth-roller', 'tandem-kayak',
  'low-stern', 'swap-tow-eye', 'silt-trail', 'harbor-alternates', 'divergent-boats',
  'rig-oars', 'foam-in-shade',
  'wake-ride', 'catamaran', 'yacht-balance', 'raise-anchor', 'retrieve-bucket',
  'ferry-passengers', 'list-barge', 'cross-current', 'circle-wake', 'spud-barge',
  'inflate-dinghy', 'unfurl-jib', 'green-water', 'stand-on-board', 'tilt-motor',
  'meeting-boats', 'casting-off', 'passing-ferry', 'rowing-skiff', 'anchor-swing',
  'starting-exhaust', 'lowering-sail', 'planing-boat', 'harbor-signal',
  'berthing-wash', 'towing-barge', 'tacking-yacht', 'mist-ship', 'cleaning-boat',
  'dock-wave', 'from-pier-shade', 'behind-breakwater', 'ship-takes-rain', 'horizon-running-lights',
  'boat-launch', 'lift-boat', 'rotating-cradle', 'hull-template',
]);
const sceneEnabled = scene => !temporaryVesselScenes.has(scene.id);

const observations = observationEpisodes.filter(scene => !scene.trigger && (!scene.condition || scene.ready));
const weather = observationEpisodes.filter(scene => scene.condition && !scene.ready);
const newScenes = [...marineScenes, ...streetsideScenes, ...shorelifeScenes, ...perspectiveScenes];
const playable = scenes => scenes.filter(scene => !scene.condition && !scene.trigger);
const cues = alternate(playable(shorelifeScenes), playable(perspectiveScenes), atmosphereScenes.filter(scene => !scene.condition), observations, [...coastalDetails, ...portDetails], [...detailScenes, ...roadScenes]);
const lanes = [
  { scenes: alternate(workshopScenes, quayOperations, playable(streetsideScenes), workdayEpisodes, portScenes, yardScenes), first: 1.1, gap: 1.8 },
  { scenes: alternate(playable(marineScenes), waterfrontScenes, vesselEpisodes, coastScenes, playable(seaScenes)), first: 4.8, gap: 2.1 },
  { scenes: cues.filter(s => !s.ready), first: 2.6, gap: 1.4 },
  { scenes: cues.filter(s => s.ready), first: .55, gap: .65 },
  { scenes: alternate(newScenes.filter(scene => scene.condition), atmosphereScenes.filter(scene => scene.condition), weather, weatherScenes), first: 8, gap: 2.2 },
].map(lane => ({ ...lane, scenes: lane.scenes.filter(sceneEnabled) }));
const arrivals = [...seaScenes, ...observationEpisodes, ...perspectiveScenes]
  .filter(scene => scene.trigger === 'arrival' && sceneEnabled(scene));
const weatherAllows = {
  rain: env => env.rain > .23,
  afterRain: env => env.afterRain,
  dusk: env => env.dusk > .29,
  daylight: env => env.dusk < .20 && env.rain < .18,
};

// Each lane visits the least recently played eligible scene. A missed weather
// or vehicle cue keeps its place in the rotation until its conditions recur.
export function createHarborProgram() {
  const tracks = lanes.map(lane => ({ ...lane, next: lane.first }));
  const history = new Map();
  const playing = new Set();
  let arrivalEvents = [];

  function begin(scene, time, env, track) {
    scene.enter?.(env);
    playing.add({ scene, start: time, track });
    history.set(scene.id, time);
  }

  return {
    wake(time) {
      for (const track of tracks) track.next = time + track.first;
    },
    arrival(time) {
      arrivalEvents = arrivals.map(scene => ({ scene, at: time + (scene.delay ?? (scene.id === 'sun-path' ? .12 : 1.35)) }));
    },
    suspend(env) {
      for (const { scene } of playing) scene.exit?.(env);
      playing.clear();
      arrivalEvents = [];
    },
    frame(ctx, env, getRearContext = () => ctx) {
      const time = env.time;
      for (const event of arrivalEvents) if (time >= event.at) begin(event.scene, time, env);
      arrivalEvents = arrivalEvents.filter(event => time < event.at);
      for (const track of tracks) {
        if (time < track.next) continue;
        // Poll short-lived triggers at 5 Hz only when this lane is available.
        track.next = time + .19;
        const candidates = [...track.scenes].sort((a, b) => (history.get(a.id) ?? -1) - (history.get(b.id) ?? -1));
        const scene = candidates.find(s => (!s.condition || weatherAllows[s.condition]?.(env)) && (!s.ready || s.ready(env)));
        if (scene) {
          begin(scene, time, env, track);
          track.next = time + scene.duration + track.gap;
        }
      }
      for (const event of playing) {
        const { scene, start } = event;
        let elapsed = time - start;
        if (scene.holdAt && !event.released && elapsed >= scene.duration * scene.holdAt) {
          if (scene.hold(env)) {
            elapsed = scene.duration * scene.holdAt;
            event.start = time - elapsed;
            event.track.next = event.start + scene.duration + event.track.gap;
          } else event.released = true;
        }
        if (elapsed >= scene.duration) {
          scene.exit?.(env);
          playing.delete(event);
          continue;
        }
        const surface = scene.behind ? getRearContext() : ctx;
        surface.save();
        // The outer fade only catches the edges of each authored scene.
        surface.globalAlpha *= Math.min(1, elapsed / .5, (scene.duration - elapsed) / .6);
        try {
          scene.draw(surface, elapsed / scene.duration, env);
        } finally {
          surface.restore();
        }
      }
    },
  };
}

// All renderers share one cropped surface. Geometry is expressed in pixels of
// patrol-city-port.webp, whose CSS background is anchored at left bottom.
export function createHarborScenes(element, photo, roadQueue) {
  const canvas = element.querySelector('.patrol-harbor-scenes:not(.patrol-harbor-scenes--rear)');
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setActive() {}, arrival() {} };
  const rearCanvas = element.querySelector('.patrol-harbor-scenes--rear');
  const rearCtx = rearCanvas?.getContext('2d');
  let rearPainted = false;
  const find = selector => element.querySelector(selector);
  const airframeNode = find('.patrol-airframe');
  const cameraNode = find('.patrol-gimbal-head');
  const hullNode = find('.patrol-hull');
  const anchors = {
    gimbal: [cameraNode, .5, .5],
    propeller: [find('.patrol-cruise-propeller'), .5, .5],
    boat: [hullNode, .633, .665],
    coastal: [find('.patrol-traffic-coastal .patrol-traffic-hull'), .40, .57],
    trawler: [find('.patrol-traffic-trawler .patrol-traffic-hull'), .647, .654],
    truck: [find('.patrol-quay-vehicle--lower .patrol-quay-vehicle'), .5, .56],
    van: [find('.patrol-quay-vehicle--title .patrol-quay-vehicle'), .5, .56],
  };
  const birds = Array.from(element.parentElement.querySelectorAll('.patrol-gull-shape'));
  const rainLayer = find('.patrol-squall');
  const duskLayer = find('.patrol-dusk');
  const program = createHarborProgram();
  let running = false, frame = 0, time = 0, last = null, currentEnv;
  let width = 0, height = 0, density = 0;
  let wet = false, lastRain = -Infinity;
  const interval = 1000 / 24;

  function environment() {
    const box = element.getBoundingClientRect();
    const sx = 1536 / (1.88 * box.width), sy = 1024 / (1.18 * box.height);
    function point(node, u = .5, v = .5) {
      const rect = node.getBoundingClientRect();
      return { x: (rect.left - box.left + rect.width * u) * sx,
        y: (rect.top - box.top + rect.height * v + box.height * .18) * sy };
    }
    const rain = Number(getComputedStyle(rainLayer).opacity);
    if (wet && rain < .18) { lastRain = time; wet = false; }
    if (rain > .38) wet = true;
    const env = { time, photo, photoElement: element, airframeNode, cameraNode, hullNode, point, roadQueue, rain, afterRain: time - lastRain < 22 && rain < .22,
      visibleRight: (window.innerWidth - box.left) * sx,
      wind: .5 + .5 * Math.sin((time + 1.2) * Math.PI / 4), dusk: Number(getComputedStyle(duskLayer).opacity) };
    const lazy = (key, sample) => {
      let sampled = false, value;
      Object.defineProperty(env, key, { enumerable: true, get() {
        if (!sampled) { value = sample(); sampled = true; } return value;
      }});
    };
    for (const [key, args] of Object.entries(anchors)) lazy(key, () => point(...args));
    lazy('gull', () => {
      for (const bird of birds) {
        const r = bird.getBoundingClientRect();
        if (r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight) {
          const at = point(bird);
          if (at.x > 0 && at.x < 255 && at.y > 200 && at.y < 720) return at;
        }
      }
      return null;
    });
    return env;
  }

  function clear(surface) {
    surface.setTransform(1, 0, 0, 1, 0, 0);
    surface.clearRect(0, 0, surface.canvas.width, surface.canvas.height);
  }

  function project(surface) {
    const { width, height } = surface.canvas;
    surface.setTransform(width * 1.88 / 1536, 0, 0, height * 1.18 / 1024, 0, -height * .18);
  }

  function paint(now) {
    if (!running) return;
    frame = requestAnimationFrame(paint);
    if (last !== null && now - last < interval - 1) return;
    if (!photo.naturalWidth) return;
    if (last !== null) time += (now - last) / 1000;
    last = now;
    const ratio = Math.min(devicePixelRatio || 1, 1.5, 2048 / Math.max(element.clientWidth, 1));
    if (width !== element.clientWidth || height !== element.clientHeight || density !== ratio) {
      width = element.clientWidth; height = element.clientHeight; density = ratio;
      canvas.width = Math.max(1, Math.round(width * ratio)); canvas.height = Math.max(1, Math.round(height * ratio));
    }
    if (!width || !height) return;
    clear(ctx);
    project(ctx);
    if (rearPainted) clear(rearCtx);
    rearPainted = false;
    currentEnv = environment();
    program.frame(ctx, currentEnv, () => {
      if (!rearCtx) return ctx;
      if (!rearPainted) {
        if (rearCanvas.width !== canvas.width || rearCanvas.height !== canvas.height) {
          rearCanvas.width = canvas.width;
          rearCanvas.height = canvas.height;
        }
        project(rearCtx);
        rearPainted = true;
      }
      return rearCtx;
    });
  }

  return { arrival() { program.arrival(time); }, setActive(value) {
    if (running === value) return;
    running = value;
    if (running) {
      program.wake(time); last = null;
      frame = requestAnimationFrame(paint);
    } else {
      cancelAnimationFrame(frame);
      if (currentEnv) program.suspend(currentEnv);
      currentEnv = undefined; last = null;
      wet = false; lastRain = -Infinity;
      clear(ctx);
      if (rearPainted) clear(rearCtx);
      rearPainted = false;
    }
  } };
}
