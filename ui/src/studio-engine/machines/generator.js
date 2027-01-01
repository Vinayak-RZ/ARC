/**
 * The page's own small model of a synchronous generator, one phase, with a steady magnet and fixed-impedance loads, so
 * that a switch or a drag answers at once. Arc's Python model gives the checked numbers; generator.test.js holds this to it.
 *
 * A load is { p, q }: the amps it takes at the rated voltage, in step with the voltage and behind it (ahead when q is negative).
 */
/** Together lamps and fans take 10 A at 0.8 lagging, the studio's usual starting load. */
export const LOADS = [
  { id: "lamp1", name: "first lamp", p: 1.5, q: 0 },
  { id: "lamp2", name: "second lamp", p: 1.5, q: 0 },
  { id: "fan1", name: "first fan", p: 2.5, q: 3 },
  { id: "fan2", name: "second fan", p: 2.5, q: 3 },
  { id: "cap", name: "capacitor", p: 0, q: -6 },
];
const STEADY = ["lamp1", "lamp2", "fan1", "fan2"];
/** `own`: a load set by hand, on top of what is switched on. */
export const START = { v: 230, e: Math.hypot(282, 61), xs: 8, ra: 0.5, on: STEADY, own: { p: 0, q: 0 } };
export const LIMITS = { v: [1, 100000], e: [1, 200000], xs: [0.001, 10000], ra: [0, 10000], i: [0, 100000] };

export const total = (g) => LOADS.filter((l) => g.on.includes(l.id)).reduce((a, l) => ({ p: a.p + l.p, q: a.q + l.q }), g.own);

/**
 * The generator with this load as a whole. What is switched on stays on as far as it fits, and the rest is the student's own.
 * Things that take more power than is wanted go off, so the student's part never has to give power back.
 */
export function withLoad(g, { p, q }) {
  const on = Math.hypot(p, q) < 1e-9 ? [] : [...g.on], items = () => total({ on, own: { p: 0, q: 0 } });
  while (items().p > p + 1e-9) on.pop();
  const sum = items();
  return { ...g, on, own: on.length || p || q ? { p: Math.max(0, p - sum.p), q: q - sum.q } : { p: 0, q: 0 } };
}

/** Below this share the load cancels the coils: resonance. The voltage would be over 5 times the magnet's, and no fixed reactance describes that. The same as in others.py. */
export const NEAR = 0.2;

/** Everything at the terminals. Arrows are [re, im] with the terminal voltage along the first axis. When `wild` the numbers only keep the drawing in bounds. */
export function solve(g, load = total(g)) {
  const a = [load.p / g.v, -load.q / g.v]; // amps per volt
  const drop = [g.ra * a[0] - g.xs * a[1], g.ra * a[1] + g.xs * a[0]];
  const size = Math.hypot(1 + drop[0], drop[1]), wild = size < NEAR, v = g.e / Math.max(NEAR, size);
  const i = a.map((x) => x * v), amps = Math.hypot(...i), rated = Math.hypot(load.p, load.q);
  const resist = i.map((x) => x * g.ra), react = [-i[1] * g.xs, i[0] * g.xs], e = [v + resist[0] + react[0], resist[1] + react[1]];
  return {
    v, i, amps, e, resist, wild, pf: rated ? load.p / rated : 1, type: load.q > 1e-9 ? "lag" : load.q < -1e-9 ? "lead" : "unity",
    late: amps ? Math.atan2(e[1], e[0]) - Math.atan2(i[1], i[0]) : 0, // radians from the voltage inside back to the current
    angle: (Math.atan2(e[1], e[0]) * 180) / Math.PI, power: 3 * v * i[0], regulation: (100 * (g.e - v)) / v,
  };
}

/**
 * How much current a piece of copper at `place` round the ring carries now, 0 to 1. The magnet makes the most voltage in the copper
 * its poles are passing. The current peaks `late` after that, when the poles have moved on by as much.
 */
export const glow = (place, magnet, late) => Math.abs(Math.cos(place - magnet + late));

/** The load that makes this current arrow, or null when the magnet cannot drive it. */
export function loadFor(g, [re, im]) {
  const drop = [g.ra * re - g.xs * im, g.ra * im + g.xs * re], left = g.e * g.e - drop[1] * drop[1];
  if (left <= 0) return null;
  const v = Math.sqrt(left) - drop[0];
  return v > 0.02 * g.e ? { p: (Math.max(0, re) / v) * g.v, q: (-im / v) * g.v } : null;
}

/** What Arc's model is asked. */
export function question(g, load = total(g)) {
  const i = Math.hypot(load.p, load.q);
  return { kind: "synchronous", v: g.v, e: g.e, xs: g.xs, ra: g.ra, i, pf: i ? Math.min(1, load.p / i) : 1, pf_type: load.q > 1e-9 ? "lag" : load.q < -1e-9 ? "lead" : "unity" };
}

/** Values another page sent: the voltage at the terminals and the current there. What it leaves out is what Arc's model assumes. */
export function sentGenerator(values = {}) {
  const read = (key, usual, [lo, hi]) => { const x = values[key], n = Number(x); return x === undefined || x === null || x === "" || !Number.isFinite(n) ? usual : Math.min(hi, Math.max(lo, n)); };
  const i = read("i", 10, LIMITS.i), pf = values.pf_type === "unity" ? 1 : read("pf", 0.8, [0, 1]);
  const g = { ...START, v: read("v", 230, LIMITS.v), xs: read("xs", 8, LIMITS.xs), ra: read("ra", 0.5, LIMITS.ra), on: [], own: { p: i * pf, q: (values.pf_type === "lead" ? -1 : 1) * i * Math.sqrt(1 - pf * pf) } };
  const at = solve({ ...g, e: 1 });
  return { ...g, e: g.v / at.v }; // the magnet that gives this voltage with this load
}
