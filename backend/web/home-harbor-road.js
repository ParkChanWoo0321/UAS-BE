import { person } from './home-harbor-yard-art.js';

// The time on a CSS road animation always increases in the direction of travel,
// even on the inbound lane, whose keyframes run in reverse.
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => { const t = clamp(value); return t * t * (3 - 2 * t); };

export function createRoadQueue(vehicles, headway) {
  let leader;
  let direction;
  const convoy = new Map();

  function findLeader() {
    const north = Array.from(vehicles).filter(([, el]) => el.dataset.direction === 'north');
    // This section of the bend is visible from both desktop crops.
    return north.find(([trip]) => trip.currentTime > 3700 && trip.currentTime < 12000 &&
      north.some(([behind]) => trip.currentTime - behind.currentTime >= headway));
  }

  return {
    ready: () => Boolean(findLeader()),
    start() {
      const first = findLeader();
      if (!first) return;
      [leader] = first;
      direction = first[1].dataset.direction;
    },
    update(seconds) {
      if (!leader) return;
      const cars = Array.from(vehicles).filter(([trip, el]) => el.dataset.direction === direction &&
        (convoy.has(trip) || trip.currentTime <= leader.currentTime));
      cars.sort(([a], [b]) => b.currentTime - a.currentTime);
      let ahead;
      for (const [trip] of cars) {
        if (!convoy.has(trip)) convoy.set(trip, Math.min(5, Math.max(0, (leader.currentTime - trip.currentTime) / 1300)));
        const rank = convoy.get(trip);
        const release = 2.65 + rank * .48;
        const slow = ease((seconds - rank * .15) / 1.05);
        let speed = trip === leader
          ? 1 - .58 * slow * (1 - ease((seconds - 1.45) / 1.45))
          : 1 - slow + ease((seconds - release) / 1.4);
        // A late-arriving car also keeps its existing bumper clearance.
        if (ahead) {
          const gap = ahead.currentTime - trip.currentTime;
          speed = Math.min(speed, Math.max(0, ahead.playbackRate + (gap - headway * .88) / 750));
        }
        speed = clamp(speed);
        if (Math.abs(trip.playbackRate - speed) > .015 || (speed === 1 && trip.playbackRate !== 1)) trip.updatePlaybackRate(speed);
        ahead = trip;
      }
    },
    finish() {
      for (const trip of convoy.keys()) if (vehicles.has(trip)) trip.updatePlaybackRate(1);
      convoy.clear();
      leader = undefined;
    },
  };
}

let leafOrigin;
function passingVehicle(env) {
  const cars = env.photoElement.querySelectorAll('.patrol-city-car');
  for (const el of cars) {
    const mark = el.querySelector('.patrol-quay-vehicle');
    if (!mark) continue;
    const point = env.point(mark);
    if (point.y > 270 && point.y < 418 && point.x > 26 && point.x < 122) {
      return { x: point.x + (el.dataset.direction === 'north' ? 4.2 : -5), y: point.y,
        direction: el.dataset.direction === 'north' ? 1 : -1 };
    }
  }
}

function paintLeaves(ctx, progress) {
  if (!leafOrigin) return;
  const { x, y, direction } = leafOrigin;
  for (let i = 0; i < 6; i++) {
    const t = clamp((progress - .10 - i * .035) / .66);
    const reach = (i % 3 + 1) * 1.55;
    const hop = Math.abs(Math.sin(t * Math.PI * (1 + i % 2))) * (1 - t);
    const dx = direction * ease(t) * reach;
    ctx.save();
    ctx.translate(x + i * .48 + dx, y + (i - 2) * .92 - direction * ease(t) * reach * .5);
    ctx.fillStyle = 'rgba(30,36,29,.24)';
    ctx.beginPath(); ctx.ellipse(.45, .35, 1.05, .35, -.2, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -1.8 * hop); ctx.rotate(-.4 + direction * t * (2.4 + i * .45));
    ctx.fillStyle = ['#a38a56','#8e794b','#aca06a'][i % 3];
    ctx.beginPath(); ctx.moveTo(-1.35, 0); ctx.quadraticCurveTo(0, -1.15, 1.48, -.1);
    ctx.quadraticCurveTo(.22, 1.05, -1.35, 0); ctx.fill(); ctx.restore();
  }
}

function paintDoorway(ctx, progress, env) {
  // An open ground-floor bay below the white quay office. Light enters at
  // the sill and recedes into the building as the cloud crosses the sun.
  const sun = ease(progress / .45) * (1 - ease((progress - .81) / .19));
  ctx.save();
  ctx.globalAlpha *= sun * (1 - env.rain) * (1 - .58 * env.dusk);
  ctx.beginPath(); ctx.moveTo(120.3, 469.8); ctx.lineTo(129.3, 469.4);
  ctx.lineTo(127.8, 467.0); ctx.lineTo(122.5, 467.1); ctx.closePath();
  const glow = ctx.createLinearGradient(0, 466.9, 0, 469.8);
  glow.addColorStop(0, 'rgba(227,205,153,.05)'); glow.addColorStop(1, 'rgba(234,217,172,.76)');
  ctx.fillStyle = glow; ctx.fill();
  const step = ease((progress - .19) / .54);
  const x = 117.8 + 14.4 * step, y = 470.4 - .63 * step;
  ctx.clip(); ctx.fillStyle = 'rgba(50,59,55,.88)';
  ctx.beginPath(); ctx.moveTo(x-.55,y); ctx.lineTo(x+.45,y);
  ctx.lineTo(x-.95,y-2.43); ctx.lineTo(x-1.96,y-2.38); ctx.closePath(); ctx.fill();
  ctx.restore();
  person(ctx,x,y,{size:.58,face:1,walk:Math.sin(step*26),coat:'#858578'});
}

export const roadScenes = [
  { id: 'traffic-queue', duration: 8.8, ready: env => env.roadQueue.ready(),
    enter: env => env.roadQueue.start(), draw: (_ctx, p, env) => env.roadQueue.update(p * 8.8),
    exit: env => env.roadQueue.finish() },
  { id: 'road-leaves', duration: 4.2, ready: env => Boolean(passingVehicle(env)),
    enter: env => { leafOrigin = passingVehicle(env); }, draw: paintLeaves,
    exit: () => { leafOrigin = undefined; } },
  { id: 'doorway-light', duration: 7.5, ready: env => env.rain < .14,
    draw: paintDoorway },
];
