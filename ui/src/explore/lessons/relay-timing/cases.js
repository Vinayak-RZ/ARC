// The feeder, the relay settings, and each step's start, control ranges and goal, so the tests can check them.
import { faultCurrent, race, tripTime } from "./maths.js";

/** Every value a slider can take. */
export const range = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => +(min + i * step).toFixed(4));

export const FEEDER = { kV: 11, source: 1, perKm: 0.4, busB: 4, end: 8 };
export const amps = (x) => faultCurrent(FEEDER, x);
export const RELAY_A = { pickup: 300, dial: 0.19 };
export const RELAY_B = { pickup: 150, dial: 0.1 };
export const LOAD = 240; // busiest load through relay A
export const BREAKER = 0.1;
export const COAST = 0.1;
export const GAP = 0.35; // breaker 0.10, coasting 0.10, timing errors 0.05, spare 0.10

const place = { min: 0, max: FEEDER.end, step: 0.25 };

export const ONE = {
  start: { x: 6 },
  controls: { x: place },
  done: ({ x }) => tripTime(RELAY_A, amps(x)) < 0.45,
};

/** Who acts for a fault at x. Past bus B both relays see it. */
export function acts({ x, stuck }) {
  const past = x >= FEEDER.busB;
  const tA = tripTime(RELAY_A, amps(x));
  const tB = past ? tripTime(RELAY_B, amps(x)) : Infinity;
  return { past, tA, tB, by: past && !stuck ? "B" : "A" };
}

export const TWO = {
  start: { x: 6, stuck: false },
  controls: { x: place, stuck: [false, true] },
  done: ({ x, stuck }) => stuck && x >= FEEDER.busB,
};

export const FAR = amps(FEEDER.end);
export const DIALS = {
  start: { pickup: 200, dial: 0.2 },
  controls: { pickup: { min: 100, max: 600, step: 20 }, dial: { min: 0.05, max: 0.4, step: 0.01 } },
  done: ({ pickup, dial }) => pickup >= LOAD * 1.25 && tripTime({ pickup, dial }, FAR) <= 0.6,
};

/** The hardest place to keep the two apart: a fault just past relay B, where the current is largest. */
export const NEAR = amps(FEEDER.busB);
export const gapRace = (dial) => {
  const r = race({ tA: tripTime({ ...RELAY_A, dial }, NEAR), tB: tripTime(RELAY_B, NEAR), breaker: BREAKER, coast: COAST });
  return { ...r, gap: r.tA - r.tB };
};
export const GAPS = {
  start: { dial: 0.11 },
  controls: { dial: { min: 0.05, max: 0.35, step: 0.01 } },
  done: ({ dial }) => gapRace(dial).gap >= GAP && gapRace(dial - 0.01).gap < GAP,
};
