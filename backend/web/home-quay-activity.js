import { createTrafficModels } from "./home-traffic-models.js?v=quay-axles-light";

const serviceRoads = [
  { selector: ".patrol-quay-vehicle--title", entry: 0, travelTime: 9200, stops: [36, 54, 68] },
  { selector: ".patrol-quay-vehicle--lower", entry: 100, travelTime: 21800, stops: [19, 36, 51, 64] },
];

const zones = [
  { selector: ".patrol-quay-worker--title", initial: 0, stops: [0, 34, 52, 76, 100], access: true, screenExit: true, walking: true },
  { selector: ".patrol-quay-worker--alley", initial: 0, stops: [0, 36, 57, 80, 96], access: true, walking: true },
  { selector: ".patrol-quay-worker--office", initial: 0, stops: [0, 34, 56, 77, 95], access: true, walking: true },
  { selector: ".patrol-quay-worker--lower", initial: 0, stops: [0, 33, 51, 78, 92], access: true, walking: true, pace: [125, 157] },
  { selector: ".patrol-quay-worker--berth", initial: 100, compactInitial: 61, firstStop: 73, compactStop: 8,
    stops: [8, 25, 45, 67, 82, 100], screenExit: true, walking: true, pace: [182, 222] },
];

function randomBetween(min, max) {
  return min + (max - min) * Math.random();
}

function createServiceTraffic(activity) {
  const drivers = serviceRoads.map(road => {
    const element = activity.querySelector(road.selector);
    element.style.setProperty("--quay-distance", road.entry);
    return { ...road, element, trip: null, started: false };
  });
  let active = false;

  function drive(driver) {
    const { entry, element } = driver;
    const destination = 100 - entry;
    const stops = driver.stops.filter(stop => stop !== driver.lastStop);
    const stop = stops[Math.floor(Math.random() * stops.length)];
    const roll = driver.travelTime * randomBetween(.92, 1.09);
    const pullIn = roll * Math.abs(stop - entry) / 100;
    const layover = randomBetween(1000, 2600);
    const departure = driver.started ? 0 : randomBetween(1300, 3300);
    const rest = departure + pullIn + layover;
    const arrival = departure + roll + layover;
    const duration = arrival + randomBetween(2500, 4900);
    const easeIn = "cubic-bezier(.25, .35, .55, 1)";
    const easeOut = "cubic-bezier(.45, 0, .75, .65)";
    const frame = (time, distance, easing = "linear") => ({
      offset: time / duration, "--quay-distance": String(distance), easing,
    });

    // Turn only in the covered loading bay or after the whole vehicle leaves the photo.
    element.dataset.quayDirection = entry === 0 ? "forward" : "return";
    driver.started = true;
    const trip = element.animate([
      frame(0, entry), frame(departure, entry, easeIn), frame(departure + pullIn, stop),
      frame(rest, stop, easeOut), frame(arrival, destination), frame(duration, destination),
    ], { duration, fill: "forwards" });
    driver.trip = trip;
    trip.onfinish = () => {
      element.style.setProperty("--quay-distance", destination);
      driver.entry = destination;
      driver.lastStop = stop;
      driver.trip = null;
      trip.cancel();
      if (active) drive(driver);
    };
  }

  return value => {
    active = value;
    for (const driver of drivers) {
      if (!value) driver.trip?.pause();
      else if (driver.trip) driver.trip.play();
      else drive(driver);
    }
  };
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
  activity.style.setProperty("--city-south-lane", cityLane(1));
  activity.style.setProperty("--city-north-lane", cityLane(2));
  const template = activity.querySelector(".patrol-city-car-template");
  const vehicles = new Map();
  // Along the photographed road, distance on screen shrinks with depth.
  // For a station s from 0 to 1, elapsed time is proportional to s + 1.4*s³.
  const perspective = 1.4;
  const nearTravelTime = 13700;
  const fullTrip = nearTravelTime * (1 + perspective);
  const control = 1 / (3 * (1 + perspective));
  const easing = `cubic-bezier(${control}, 0.33333333, ${2 * control}, 0.66666667)`;
  const headway = 1050;
  const lanes = {
    north: { lastDeparture: -Infinity, entryTime: 0 },
    south: { lastDeparture: -Infinity, entryTime: 0 },
  };
  let timer;

  function clockAt(distance) {
    const station = distance / 100;
    return nearTravelTime * (station + perspective * station ** 3);
  }

  function screenEdgeDistance(vehicle, side, outside, inside) {
    const body = vehicle.querySelector(".patrol-traffic-model") ?? vehicle.querySelector(".patrol-quay-vehicle");
    vehicle.style.setProperty("--quay-distance", outside);
    if (body.getBoundingClientRect()[side] > -8) return outside;
    vehicle.style.setProperty("--quay-distance", inside);
    if (body.getBoundingClientRect()[side] <= -8) return outside;

    for (let sample = 0; sample < 9; sample += 1) {
      const distance = (outside + inside) / 2;
      vehicle.style.setProperty("--quay-distance", distance);
      if (body.getBoundingClientRect()[side] <= -8) outside = distance;
      else inside = distance;
    }
    return outside;
  }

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
    const northbound = direction === "north";
    const bounds = activity.getBoundingClientRect();
    const prev = lane.bounds;
    if (!prev || Math.abs(bounds.left - prev.left) > 1 || Math.abs(bounds.top - prev.top) > 1 ||
        Math.abs(bounds.width - prev.width) > 1 || Math.abs(bounds.height - prev.height) > 1) {
      // A tiny positive distance keeps the first wheel sample on the CSS shape itself.
      lane.nearTime = clockAt(screenEdgeDistance(vehicle, "right", .1, 100));
      lane.farTime = clockAt(screenEdgeDistance(vehicle, "bottom", 100, .1));
      lane.bounds = bounds;
    }
    const departure = performance.now();
    // Spacing in travel time keeps the same physical headway as cars recede or the crop changes.
    const entrance = northbound ? lane.nearTime : fullTrip - lane.farTime;
    const entryTime = Math.min(entrance, lane.entryTime + departure - lane.lastDeparture - headway);
    const exitTime = northbound ? lane.farTime : fullTrip - lane.nearTime;
    const trip = vehicle.animate([{ "--quay-distance": "0" }, { "--quay-distance": "100" }], {
      duration: fullTrip, direction: northbound ? "normal" : "reverse",
      easing, endDelay: exitTime - fullTrip,
      fill: "forwards",
    });
    const startTime = departure - entryTime;
    trip.startTime = startTime;
    lane.lastDeparture = departure;
    lane.entryTime = entryTime;
    vehicles.set(trip, vehicle);
    const width = window.innerWidth;
    const height = window.innerHeight;
    trip.onfinish = () => {
      // A resize can bring the old off-screen exit back into view. Complete that trip to its real end.
      if (trip.effect.getTiming().endDelay < 0 && (width !== window.innerWidth || height !== window.innerHeight)) {
        trip.effect.updateTiming({ endDelay: 0 });
        trip.startTime = startTime;
        return;
      }
      if (!vehicles.delete(trip)) return;
      trafficModels.remove(vehicle);
      vehicle.remove();
    };
    timer = window.setTimeout(requestDeparture, randomBetween(0, 3000));
  }

  return value => {
    if (value) {
      timer = window.setTimeout(requestDeparture, 400);
      return;
    }
    window.clearTimeout(timer);
    for (const lane of Object.values(lanes)) {
      lane.lastDeparture = -Infinity;
      lane.bounds = undefined;
    }
    for (const [trip, vehicle] of vehicles) {
      trip.cancel();
      trafficModels.remove(vehicle);
      vehicle.remove();
    }
    vehicles.clear();
  };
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
  const staticVehicles = [
    [".patrol-quay-vehicle--title", "van"],
    [".patrol-quay-vehicle--lower", "truck"],
    [".patrol-dock-traffic", "tug"],
  ];
  if (CSS.supports("offset-path", "shape(from 0 0, line to 1px 1px)")) {
    for (const [selector, kind] of staticVehicles) {
      trafficModels.register(photo.querySelector(selector), kind);
    }
  }
  const setServiceTrafficActive = createServiceTraffic(activity);
  const setCityTrafficActive = createCityTraffic(activity, trafficModels);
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
      if (CSS.supports("offset-path", "shape(from 0 0, line to 1px 1px)")) {
        setServiceTrafficActive(value);
        setCityTrafficActive(value);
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
