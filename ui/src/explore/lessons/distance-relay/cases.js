// The line, the zone settings, and each step's start, control ranges and goal, so the tests can check them.
import { seen, size, zoneOf } from "./maths.js";

/** Every value a slider can take. */
export const range = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => +(min + i * step).toFixed(4));

export const LINE = { kV: 220, perKm: [0.1, 0.4], length: 100, next: 60 };
export const SOURCES = { strong: 15, weak: 60 }; // ohms behind the relay
export const ZONES = [80, 120, 172]; // km: 80% of the line, 120% of it, and the line plus 120% of the next one
export const WAITS = ["at once", "0.35 s", "1.0 s"];
export const SHORT = 0.9; // step 3: the relay reads 10% short, the worst case it is set for

export const RATIO = {
  start: { km: 40, source: "strong" },
  controls: { km: { min: 5, max: 100, step: 1 }, source: ["strong", "weak"] },
  done: ({ km, source }) => source === "weak" && Math.abs(size(seen(LINE.perKm, km)) - 33) < 0.2,
};

export const zone1 = (km, reach = ZONES[0]) => zoneOf(LINE.perKm, [reach], seen(LINE.perKm, km)) === 1;
export const CIRCLE = {
  start: { km: 60 },
  controls: { km: { min: -30, max: 140, step: 1 } },
  done: ({ km }) => km > 0 && km <= LINE.length && !zone1(km),
};

export const zoneShort = (km, reach) => zoneOf(LINE.perKm, [reach, ZONES[1], ZONES[2]], seen(LINE.perKm, km * SHORT));
export const ZONED = {
  start: { km: 92, reach: 80 },
  controls: { km: { min: 5, max: 160, step: 1 }, reach: [80, 100] },
  done: ({ km, reach }) => km > LINE.length && zoneShort(km, reach) === 1,
};

export const zoneArc = (km, arc) => zoneOf(LINE.perKm, ZONES, seen(LINE.perKm, km, arc));
export const ARC = {
  start: { km: 50, arc: 6 },
  controls: { km: { min: 5, max: 100, step: 1 }, arc: { min: 0, max: 40, step: 1 } },
  done: ({ km, arc }) => km < ZONES[0] && arc <= 10 && zoneArc(km, arc) !== 1,
};
