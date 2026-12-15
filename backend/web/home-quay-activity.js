import { createTrafficModels } from "./home-traffic-models.js?v=quay-axles-light";
import { createQuayShutter } from "./home-quay-shutter.js?v=quay-service-actions";
import { createQuayCrossing } from "./home-quay-crossing.js?v=paved-lanes";

const zones = [
  { selector: ".patrol-quay-worker--pier", initial: 0, stops: [0, 48, 100], access: true, screenExit: true, walking: true, pace: [82, 108] },
  { selector: ".patrol-quay-worker--title", initial: 0, stops: [0, 34, 52, 76, 100], access: true, screenExit: true, walking: true },
  { selector: ".patrol-quay-worker--alley", initial: 0, stops: [0, 36, 58, 79, 98], access: true, walking: true },
  { selector: ".patrol-quay-worker--office", initial: 0, stops: [0, 34, 56, 77, 95], access: true, walking: true },
  { selector: ".patrol-quay-worker--berth", initial: 100, compactInitial: 61, firstStop: 73, compactStop: 8,
    stops: [0, 25, 45, 67, 82, 100], access: true, screenExit: true, walking: true, pace: [182, 222] },
];

function randomBetween(min, max) {
  return min + (max - min) * Math.random();
}

// Stations on the original 1536 × 1024 port photo: image row, southbound x, northbound x.
// Northbound traffic keeps the seaward lane through the bend.
const cityRoad = [
  [505, -32, -17], [475, -9, 5], [450, 10, 23], [435, 19, 31],
  [420, 30.5, 41.5], [400, 42.5, 52], [380, 58.5, 67.8],
  [366, 69.8, 79.2], [358, 76, 85.2], [350, 82.5, 91.5],
  [343, 87.5, 97], [336, 92, 101.5], [329, 95.5, 104.5],
  [320, 98.5, 107.5], [307, 102.5, 110.5], [297, 104, 111.5], [286, 104.5, 112],
  [277, 108, 115.5], [267, 113, 120], [259, 120, 126.5], [254, 128, 135],
  [250, 136, 143], [247, 144, 149], [240, 149, 154], [232, 154.5, 159.5],
  [225, 160, 165], [220, 161.5, 166], [215, 156, 160], [210, 155, 159],
  [205, 159, 164], [201, 170, 176], [196, 185, 191], [191, 196, 203],
  [185, 219, 226], [180, 243, 249], [175, 266, 273],
  // Continue beyond the top crop, so an actor completes its trip out of view.
  [166, 289, 296], [148, 328, 335],
];

function cityLane(column) {
  // Register the wheel path to the photo's left/bottom background at 188% × 118%.
  const point = (x, y) => `${(x * 188 / 1536).toFixed(4)}% ${(y * 118 / 1024 - 18).toFixed(4)}%`;
  const commands = [`from ${point(cityRoad[0][column], cityRoad[0][0])}`];
  for (let i = 1; i < cityRoad.length - 1; i++) {
    const row = cityRoad[i];
    const next = cityRoad[i + 1];
    const midpoint = point((row[column] + next[column]) / 2, (row[0] + next[0]) / 2);
    commands.push(`curve to ${midpoint} with ${point(row[column], row[0])}`);
  }
  const end = cityRoad[cityRoad.length - 1];
  commands.push(`line to ${point(end[column], end[0])}`);
  return `shape(${commands.join(", ")})`;
}

function createCityTraffic(activity, trafficModels) {
  const template = activity.querySelector(".patrol-city-car-template");
  const trips = new Set();
  // Along the photographed road, distance on screen shrinks with depth.
  // For a station s from 0 to 1, elapsed time is proportional to s + 1.4*s³.
  const perspective = 1.4;
  const nearTravelTime = 13700;
  const fullTrip = nearTravelTime * (1 + perspective);
  const control = 1 / (3 * (1 + perspective));
  const easing = `cubic-bezier(${control}, 0.33333333, ${2 * control}, 0.66666667)`;
  const headway = 1050;
  const lanes = {
    north: { lastDeparture: -Infinity },
    south: { lastDeparture: -Infinity },
  };
  let timer;
  let pausedAt;

  function requestDeparture() {
    enter(Math.random() < .5 ? "north" : "south");
  }

  function enter(direction) {
    const lane = lanes[direction];
    const followingDelay = lane.lastDeparture + headway - performance.now();
    if (followingDelay > 0) {
      timer = window.setTimeout(enter, followingDelay, direction);
      return;
    }

    const vehicle = template.content.firstElementChild.cloneNode(true);
    vehicle.dataset.direction = direction;
    const mix = Math.random();
    vehicle.dataset.kind = mix < .6 ? "car" : mix < .85 ? "van" : "truck";
    trafficModels.register(vehicle, vehicle.dataset.kind);
    activity.insertBefore(vehicle, template);
    const trip = vehicle.animate([{ "--quay-distance": "0" }, { "--quay-distance": "100" }], {
      duration: fullTrip, direction: direction === "north" ? "normal" : "reverse",
      easing,
      fill: "both",
    });
    lane.lastDeparture = performance.now();
    trips.add(trip);
    trip.onfinish = () => {
      trips.delete(trip);
      trafficModels.remove(vehicle);
      vehicle.remove();
    };
    timer = window.setTimeout(requestDeparture, randomBetween(0, 3000));
  }

  function setActive(value) {
    if (value) {
      if (pausedAt !== undefined) {
        const pause = performance.now() - pausedAt;
        for (const lane of Object.values(lanes)) lane.lastDeparture += pause;
        for (const trip of trips) trip.play();
        pausedAt = undefined;
      }
      timer = window.setTimeout(requestDeparture, 400);
      return;
    }
    pausedAt = performance.now();
    window.clearTimeout(timer);
    for (const trip of trips) trip.pause();
  }
  return { setActive };
}

function chooseStop(actor) {
  if (!actor.started && actor.firstStop !== undefined) return actor.firstStop;
  if (actor.tripsAway >= 2) {
    if (actor.screenExit && actor.position < 86 && (!actor.access || actor.lastExit !== 100)) return 100;
    if (actor.access && actor.position >= 18) return 0;
  }
  const choices = actor.stops.filter(stop => Math.abs(stop - actor.position) >= 18 && stop !== actor.lastStop);
  return choices[Math.floor(Math.random() * choices.length)];
}

export function createQuayActivity(backdrop) {
  // A tall window crops the same service road at its left edge before the bottom exit.
  const photo = backdrop.querySelector(".patrol-photo");
  const compact = photo.clientWidth > backdrop.clientWidth * 1.16;
  const activity = backdrop.querySelector(".patrol-quay-activity");
  const trafficModels = createTrafficModels(photo);
  const supportsPaths = CSS.supports("offset-path", "shape(from 0 0, line to 1px 1px)");
  const staticVehicles = [
    [".patrol-quay-vehicle--title", "van"],
    [".patrol-quay-vehicle--lower", "truck"],
    [".patrol-dock-traffic", "tug"],
  ];
  if (supportsPaths) {
    const routes = photo.querySelectorAll(".patrol-quay-worker-route, .patrol-quay-vehicle-route, .patrol-dock-traffic");
    const paths = [...routes].map(route => [route, "--quay-path", getComputedStyle(route).getPropertyValue("--quay-path")]);
    paths.push([activity, "--city-south-lane", cityLane(1)], [activity, "--city-north-lane", cityLane(2)]);
    function sizePaths() {
      const { clientWidth, clientHeight } = photo;
      for (const [route, property, shape] of paths) {
        // An idle actor can retain the previous percentage-path transform after a resize.
        const sized = shape.replace(/(-?[\d.]+)%\s+(-?[\d.]+)%/g, (_, x, y) =>
          `${(x * clientWidth / 100).toFixed(3)}px ${(y * clientHeight / 100).toFixed(3)}px`);
        route.style.setProperty(property, sized);
      }
    }
    sizePaths();
    new ResizeObserver(sizePaths).observe(photo);
    for (const [selector, kind] of staticVehicles) {
      trafficModels.register(photo.querySelector(selector), kind);
    }
  }
  const setShutterActive = createQuayShutter(activity);
  const setCrossingActive = createQuayCrossing(activity);
  const cityTraffic = createCityTraffic(activity, trafficModels);
  const actors = zones.map(zone => {
    const element = backdrop.querySelector(zone.selector);
    const position = compact ? zone.compactInitial ?? zone.initial : zone.initial;
    const firstStop = compact ? zone.compactStop ?? zone.firstStop : zone.firstStop;
    element.style.setProperty("--quay-distance", position);
    return { ...zone, element, position, firstStop, shift: 0, tripsAway: 0, animation: null };
  });
  let active = false;

  function move(actor) {
    const destination = chooseStop(actor);
    const distance = Math.abs(destination - actor.position);
    const [fast, slow] = actor.pace ?? (actor.walking ? [102, 135] : [73, 108]);
    const duration = distance * randomBetween(fast, slow) + 650;
    const atExit = (actor.access && destination === 0) || (actor.screenExit && destination === 100);
    const idle = atExit ? randomBetween(2600, 5300) : randomBetween(900, actor.walking ? 4100 : 3600);
    const lead = actor.started ? 0 : randomBetween(250, 2600);
    actor.started = true;
    const total = lead + duration + idle;
    const arrival = (lead + duration) / total;
    // The clearance on each side of the road also covers this small steering adjustment.
    const shift = atExit ? 0 : randomBetween(-.55, .55);
    const pace = actor.walking ? 1 : 0;
    const angle = actor.walking ? 0 : randomBetween(1.5, 4);
    actor.element.style.setProperty("--quay-heading", destination > actor.position ? "1" : "-1");

    const keyframes = [
      { offset: 0, fraction: 0, effort: 0, yaw: 0 },
      { offset: lead / total, fraction: 0, effort: 0, yaw: 0 },
      { offset: (lead + duration * .16) / total, fraction: .09, effort: pace, yaw: angle },
      { offset: (lead + duration * .82) / total, fraction: .89, effort: pace, yaw: -angle },
      { offset: arrival, fraction: 1, effort: 0, yaw: 0 },
      { offset: 1, fraction: 1, effort: 0, yaw: 0 },
    ].map(({ offset, fraction, effort, yaw }) => ({
      offset,
      "--quay-distance": String(actor.position + (destination - actor.position) * fraction),
      "--quay-shift": `${actor.shift + (shift - actor.shift) * fraction}px`,
      "--quay-effort": String(effort),
      "--quay-steering": `${yaw}deg`,
    }));

    const animation = actor.element.animate(keyframes, { duration: total, fill: "forwards" });
    actor.animation = animation;
    animation.onfinish = () => {
      actor.element.style.setProperty("--quay-distance", destination);
      actor.element.style.setProperty("--quay-shift", `${shift}px`);
      actor.lastStop = actor.position;
      actor.position = destination;
      actor.shift = shift;
      actor.tripsAway = atExit ? 0 : actor.tripsAway + 1;
      if (atExit) actor.lastExit = destination;
      actor.animation = null;
      animation.cancel();
      if (active) move(actor);
    };
  }

  return {
    paintStill: trafficModels.render,
    setActive(value) {
      if (active === value) return;
      active = value;
      if (supportsPaths) {
        setShutterActive(value);
        setCrossingActive(value);
        cityTraffic.setActive(value);
        trafficModels.setActive(value);
      }
      for (const actor of actors) {
        if (!value) actor.animation?.pause();
        else if (actor.animation) actor.animation.play();
        else move(actor);
      }
    },
  };
}
