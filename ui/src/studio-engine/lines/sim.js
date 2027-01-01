/**
 * A lossless line feeding a load, at one frequency, with an optional shorted stub across it.
 * Distances are in wavelengths from the load towards the source. Complex numbers are [re, im].
 */
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const turn = (angle) => [Math.cos(angle), Math.sin(angle)];
export const size = (a) => Math.hypot(a[0], a[1]);

/** The share of the wave a load sends back, as a complex number. */
export const reflection = (r, x, z0) => div([r - z0, x], [r + z0, x]);

export const vswr = (g) => (g > 0.999 ? Infinity : (1 + g) / (1 - g));

/** p: { r, x, z0, stub, at, length }. The wave arriving from the source has height 1. */
export function solve(p) {
  const load = reflection(p.r, p.x, p.z0);
  const k = 2 * Math.PI;
  let seen = load; // what the source side looks into
  let scale = [1, 0]; // height of the wave beyond the stub, against the one arriving
  if (p.stub) {
    // The load's reflection, moved along to the stub.
    const there = mul(load, turn(-2 * k * p.at));
    const y = div(add([1, 0], [-there[0], -there[1]]), add([1, 0], there));
    const total = [y[0], y[1] - 1 / Math.tan(k * p.length)];
    seen = div(add([1, 0], [-total[0], -total[1]]), add([1, 0], total));
    // The voltage is the same on both sides of the joint.
    scale = div(add([1, 0], seen), add(turn(k * p.at), mul(load, turn(-k * p.at))));
  }
  const back = size(seen);
  return { load, seen, scale, back, vswr: vswr(back), power: 1 - back * back };
}

/** The two waves at distance d from the load, as phasors: { out: towards the load, home: coming back }. */
export function waves(p, s, d) {
  const k = 2 * Math.PI;
  if (p.stub && d > p.at) return { out: turn(k * (d - p.at)), home: mul(s.seen, turn(-k * (d - p.at))) };
  const out = mul(s.scale, turn(k * d));
  const home = mul(mul(s.scale, s.load), turn(-k * d));
  return { out, home };
}

/** Games to try. */
export const MISSIONS = [
  { id: "quiet", name: "Kill the echo", stub: false, brief: "Change the load until nothing comes back.", start: { r: 150, x: -80 }, check: (p, s) => !p.stub && s.back <= 0.05 },
  { id: "stub", name: "Match with a stub", stub: true, brief: "The load is stuck at 100 + j50 Ω. Move the stub and change its length until under 10% of the voltage comes back.", start: { r: 100, x: 50, at: 0.1, length: 0.1 }, check: (p, s) => p.stub && p.r === 100 && p.x === 50 && p.z0 === 50 && s.back <= 0.1 },
  { id: "mirror", name: "Make a mirror", stub: false, brief: "Find a load that sends back all of the power.", start: { r: 50, x: 0 }, check: (p, s) => !p.stub && s.back >= 0.995 },
];
