import { seaScenes } from './home-harbor-sea.js';
import { yardScenes } from './home-harbor-yard.js';
import { detailScenes } from './home-harbor-details.js';
import { roadScenes } from './home-harbor-road.js';

const cues = [...detailScenes, ...roadScenes];
const lanes = [
  { scenes: yardScenes, first: 1.1, gap: 1.8 },
  { scenes: seaScenes.filter(s => s.trigger !== 'arrival'), first: 4.8, gap: 2.1 },
  { scenes: cues.filter(s => !s.ready), first: 2.6, gap: 1.4 },
  { scenes: cues.filter(s => s.ready), first: .55, gap: .65 },
];
const arrivals = seaScenes.filter(s => s.trigger === 'arrival');
const weatherAllows = {
  rain: env => env.rain > .23,
  afterRain: env => env.afterRain,
  dusk: env => env.dusk > .29,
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
      arrivalEvents = arrivals.map(scene => ({ scene, at: time + (scene.id === 'sun-path' ? .12 : 1.35) }));
    },
    suspend(env) {
      for (const { scene } of playing) scene.exit?.(env);
      playing.clear();
      arrivalEvents = [];
    },
    frame(ctx, env) {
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
        ctx.save();
        // Fade through the photographic background when an incidental scene
        // comes into view. The programmed actions play at their authored pace.
        ctx.globalAlpha *= Math.min(1, elapsed / .5, (scene.duration - elapsed) / .6);
        scene.draw(ctx, elapsed / scene.duration, env);
        ctx.restore();
      }
    },
  };
}

// All renderers share one cropped surface. Geometry is expressed in pixels of
// patrol-city-port.webp, whose CSS background is anchored at left bottom.
export function createHarborScenes(element, photo, roadQueue) {
  const canvas = element.querySelector('.patrol-harbor-scenes');
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setActive() {}, arrival() {} };
  const find = selector => element.querySelector(selector);
  const anchors = {
    boat: [find('.patrol-hull'), .633, .665],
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
    const env = { time, photo, photoElement: element, point, roadQueue, rain, afterRain: time - lastRain < 22 && rain < .22,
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
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width * 1.88 / 1536, 0, 0, canvas.height * 1.18 / 1024, 0, -canvas.height * .18);
    currentEnv = environment();
    program.frame(ctx, currentEnv);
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
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  } };
}
