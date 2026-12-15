// The worker crosses the paved lane between the parked vehicles while the truck waits upstream.
const outbound = { entry: 0, stop: 13.2, exit: 100, footStart: 0, curb: 32, footEnd: 100 };
const inbound = { entry: 100, stop: 31.4, exit: 0, footStart: 100, curb: 87, footEnd: 0 };
const accelerate = "cubic-bezier(.333333,0,.666667,.333333)";
const brake = "cubic-bezier(.333333,.666667,.666667,1)";

export function createQuayCrossing(activity) {
  const truck = activity.querySelector(".patrol-quay-vehicle--lower");
  const worker = activity.querySelector(".patrol-quay-worker--lower");
  const travel = 211; // time in milliseconds to travel one percent at cruising speed
  let leg = outbound;
  let pair;
  let active = false;
  let lastLoadingStop;
  let cursor = 0;

  truck.style.setProperty("--quay-distance", leg.entry);
  worker.style.setProperty("--quay-distance", leg.footStart);

  function startTrip() {
    const { entry, stop, exit, footStart, curb, footEnd } = leg;
    const sign = Math.sign(exit - entry);
    const loadingStops = [36, 51, 64].filter(stop => stop !== lastLoadingStop);
    const loadingStop = loadingStops[Math.floor(Math.random() * loadingStops.length)];
    lastLoadingStop = loadingStop;
    const loadingTime = 1000 + Math.random() * 1600;
    const positions = [{ time: 0, distance: entry, easing: "linear" }];
    let distance = entry;
    let time = 450;

    function travelTo(destination, hold) {
      const length = Math.abs(destination - distance);
      const ramp = Math.min(4, length * .42);
      positions.push({ time, distance, easing: accelerate });
      time += 2 * ramp * travel;
      positions.push({ time, distance: distance + sign * ramp, easing: "linear" });
      time += (length - 2 * ramp) * travel;
      const braking = time;
      positions.push({ time, distance: destination - sign * ramp, easing: brake });
      time += 2 * ramp * travel;
      const stopped = time;
      distance = destination;
      positions.push({ time, distance, easing: "linear" });
      time += hold;
      return { braking, stopped };
    }

    if (leg === inbound) travelTo(loadingStop, loadingTime);
    const waitAtCurb = 480, walkAcross = 5450, clearance = 750;
    const { braking, stopped } = travelTo(stop, waitAtCurb + walkAcross + clearance);
    const crossing = stopped + waitAtCurb;
    const clear = crossing + walkAcross;
    if (leg === outbound) travelTo(loadingStop, loadingTime);
    travelTo(exit, 1600);
    positions.push({ time, distance: exit, easing: "linear" });
    const duration = time;

    const walkFrame = (ms, distance, effort) => ({
      offset: ms / duration, "--quay-distance": String(distance), "--quay-effort": String(effort),
    });
    const walkerDir = Math.sign(footEnd - footStart);
    truck.dataset.quayDirection = sign > 0 ? "forward" : "return";
    worker.style.setProperty("--quay-heading", -walkerDir);
    const options = { duration, fill: "both" };
    const drive = truck.animate(positions.map(({ time, distance, easing }) => ({
      offset: time / duration, "--quay-distance": String(distance), easing,
    })), options);
    const walk = worker.animate([
      walkFrame(0, footStart, 0), walkFrame(braking - 1250, footStart, 0),
      walkFrame(braking - 800, footStart + walkerDir * 2, 1),
      walkFrame(braking + 480, curb - walkerDir, 1), walkFrame(braking + 730, curb, 0),
      walkFrame(crossing, curb, 0), walkFrame(crossing + 280, curb + 2 * walkerDir, 1),
      walkFrame(clear - 350, footEnd - 2 * walkerDir, 1), walkFrame(clear, footEnd, 0),
      walkFrame(duration, footEnd, 0),
    ], options);
    const startTime = document.timeline.currentTime;
    drive.startTime = walk.startTime = startTime;
    pair = [drive, walk];
    drive.onfinish = () => {
      drive.onfinish = null;
      for (const animation of pair) animation.cancel();
      truck.style.setProperty("--quay-distance", exit);
      worker.style.setProperty("--quay-distance", footEnd);
      pair = undefined;
      cursor = 0;
      leg = leg === outbound ? inbound : outbound;
      if (active) startTrip();
    };
  }

  return enabled => {
    if (active === enabled) return;
    active = enabled;
    if (!active) {
      cursor = pair?.[0].currentTime ?? 0;
      for (const animation of pair || []) {
        animation.pause();
        animation.currentTime = cursor;
      }
    } else if (!pair) {
      startTrip();
    } else {
      const startTime = document.timeline.currentTime - cursor;
      for (const animation of pair) animation.startTime = startTime;
    }
  };
}
