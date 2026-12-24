/** Volts lost in each silicon diode that is conducting. */
export const DROP = 0.7;

/** What is left of a wave of `peak` volts at angle `th` after one diode, or a bridge of four (two conduct at a time). */
export const rectified = (peak, diodes, th) => (diodes === 4 ? Math.max(0, peak * Math.abs(Math.sin(th)) - 2 * DROP) : Math.max(0, peak * Math.sin(th) - DROP));

/** Average of rectified() over a whole cycle, worked out exactly. */
export function average(peak, diodes) {
  const lose = diodes === 4 ? 2 * DROP : DROP;
  if (peak <= lose) return 0;
  const on = Math.asin(lose / peak); // starts to conduct here
  const hump = 2 * peak * Math.cos(on) - lose * (Math.PI - 2 * on);
  return (hump * (diodes === 4 ? 2 : 1)) / (2 * Math.PI);
}

export const SUPPLY = { peak: 12, hz: 50, load: 50, wire: 0.5 };
/** Bridge rectifier into `farads` and a load. Two settled cycles: points are [milliseconds, volts, amps through the diodes]. */
export function smoothed(farads, { peak, hz, load, wire } = SUPPLY) {
  const h = 1e-5;
  const cycle = Math.round(1 / hz / h);
  const settle = Math.ceil((4 * load * farads * hz) + 2);
  const points = [];
  let v = peak - 2 * DROP;
  for (let i = 1; i <= (settle + 2) * cycle; i += 1) {
    const src = peak * Math.abs(Math.sin(2 * Math.PI * hz * i * h)) - 2 * DROP;
    const k = h / farads;
    const off = v / (1 + k / load);
    const on = (v + (k * src) / wire) / (1 + k / load + k / wire);
    v = src > off ? on : off;
    const t = i - settle * cycle;
    if (t >= 0 && t % 10 === 0) points.push([t * h * 1000, v, Math.max(0, (src - v) / wire)]);
  }
  const volts = points.map((p) => p[1]);
  return { points, ripple: Math.max(...volts) - Math.min(...volts), spike: Math.max(...points.map((p) => p[2])) };
}

/** One transistor with a 1 kilohm load on 10 V. `base` is the base current in microamps. */
export const STAGE = { supply: 10, ohms: 1000, gain: 100, floor: 0.2 };
export function output(base, { supply, ohms, gain, floor } = STAGE) {
  return Math.max(floor, supply - gain * Math.max(0, base) * 1e-6 * ohms);
}
/** Is any part of the wave cut off, and at which end? */
export function clips(rest, wiggle, { supply, ohms, gain, floor } = STAGE) {
  const full = ((supply - floor) / (gain * ohms)) * 1e6;
  return { top: rest - wiggle < 0, bottom: rest + wiggle > full, full };
}
