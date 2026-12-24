/** Two stations. Cost per hour is b P + c P^2 in rupees, P in megawatts. */
export const STATIONS = [{ b: 2000, c: 5 }, { b: 1600, c: 10 }];
export const cost = ({ b, c }, p) => b * p + c * p * p;
/** Rupees for one more megawatt-hour. */
export const nextMw = ({ b, c }, p) => b + 2 * c * p;
/** Cheapest share of `load` for the first station, limited to `cap` megawatts. */
export function cheapest(load, cap = Infinity) {
  const [a, d] = STATIONS;
  return Math.min(cap, (d.b + 2 * d.c * load - a.b) / (2 * (a.c + d.c)));
}

/** A 50 Hz grid of one area: spinning mass, governor and turbine lags, load that falls slightly with frequency. */
export const GRID = { hz: 50, inertia: 5, damping: 1, governor: 0.2, turbine: 0.5 };
/**
 * Frequency after the load jumps by `jump` (share of the rating) at t = 1 s.
 * `droop` is the drop in frequency that makes a station open fully (0.05 is 5 percent), `agc` how fast the control centre corrects.
 * Points are [seconds, hertz, extra power generated].
 */
export function ride({ jump, droop, agc = 0 }, end = 40, h = 0.005) {
  const { hz, inertia, damping, governor, turbine } = GRID;
  const slope = ([f, g, p, s], on) => [(p - (on ? jump : 0) - damping * f) / (2 * inertia), (s - f / droop - g) / governor, (g - p) / turbine, -agc * f];
  let y = [0, 0, 0, 0];
  const points = [[0, hz, 0]];
  const n = Math.round(end / h);
  for (let i = 0; i < n; i += 1) {
    const on = i * h >= 1;
    const at = (k, m) => y.map((v, j) => v + k[j] * m);
    const a = slope(y, on);
    const b = slope(at(a, h / 2), on);
    const c = slope(at(b, h / 2), on);
    const d = slope(at(c, h), on);
    y = y.map((v, j) => v + (h / 6) * (a[j] + 2 * b[j] + 2 * c[j] + d[j]));
    if (i % 10 === 9) points.push([(i + 1) * h, hz * (1 + Math.max(-1, Math.min(1, y[0]))), y[2]]);
  }
  return points;
}
/** Where the frequency settles with droop alone. */
export const restsAt = (jump, droop) => GRID.hz * (1 - jump / (1 / droop + GRID.damping));
