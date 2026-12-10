// The first station is inside the warehouse. At 38% the complete van has cleared the shutter.
const apron = 38;
const roll = "cubic-bezier(.4, 0, .55, 1)";
const brake = "cubic-bezier(.21, .50, .57, 1)";
const pullAway = "cubic-bezier(.45, 0, .70, .6)";

export function createQuayShutter(activity) {
  const van = activity.querySelector(".patrol-quay-vehicle--title");
  let outward = false;
  van.style.setProperty("--quay-distance", 100);
  let active = false;
  let trip;

  function drive() {
    const stop = Math.random() < .5 ? 58 : 71;
    const layover = 900 + Math.random() * 1400;
    const between = (from, to) => Math.abs(to - from) * 98;
    // Each step gives elapsed time since the previous station, wheel position and door opening.
    // They share one clock, including when the page is paused or hidden.
    const steps = outward ? [
      [0, 0, 0], [500, 0, 0, roll], [1450, 0, 1], [250, 0, 1, pullAway],
      [4200, apron, 1], [1500, apron + 13, 0, brake], [between(apron + 13, stop), stop, 0],
      [layover, stop, 0, pullAway], [between(stop, 100), 100, 0], [950, 100, 0],
    ] : [
      [0, 100, 0, roll], [between(100, stop), stop, 0], [layover, stop, 0, roll],
      [between(stop, apron), apron, 0], [450, apron, 0, roll], [1450, apron, 1],
      [250, apron, 1, roll], [4400, 0, 1], [500, 0, 1, roll], [1500, 0, 0],
      [950, 0, 0],
    ];
    const duration = steps.reduce((sum, [elapsed]) => sum + elapsed, 0);
    let time = 0;
    const frames = steps.map(([elapsed, distance, open, easing = "linear"]) => {
      time += elapsed;
      return { offset: time / duration, "--quay-distance": String(distance),
        "--quay-shutter-open": String(open), easing };
    });
    van.dataset.quayDirection = outward ? "forward" : "return";
    trip = van.animate(frames, { duration, fill: "forwards" });
    trip.onfinish = () => {
      van.style.setProperty("--quay-distance", outward ? 100 : 0);
      outward = !outward;
      trip.cancel();
      trip = undefined;
      if (active) drive();
    };
  }

  return value => {
    if (active === value) return;
    active = value;
    if (!value) trip?.pause();
    else if (trip) trip.play();
    else drive();
  };
}
