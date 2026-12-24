// One generator on a strong grid. Angles are in radians inside, powers are multiples of the generator's rating.
// m = { H, Pm, Pmax, Ppost, f }: inertia (s), steam power, peak of the power curve before and after the fault, frequency (Hz).
// The fault is at the generator's terminals, so no power leaves while it lasts.

export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;

const post = (m) => m.Ppost ?? m.Pmax;
const push = (m) => (Math.PI * (m.f ?? 50)) / m.H; // rad/s² for each unit of unbalanced power

/** The steady lead before the fault, or null when the steam is more than the grid can pull. */
export const startAngle = (m) => (m.Pm > m.Pmax ? null : Math.asin(m.Pm / m.Pmax));
/** Where steam and pull balance after the fault. */
export const restAngle = (m) => Math.asin(m.Pm / post(m));
/** The point of no return: past it the pull is weaker than the steam again. */
export const lastAngle = (m) => Math.PI - restAngle(m);

/** The angle reached when a fault lasting t is cleared. The push is constant, so this is exact. */
export const angleAt = (m, t) => startAngle(m) + (push(m) * m.Pm * t * t) / 2;

/** Clearing angle and time at which the two areas are just equal. */
export function critical(m) {
  const d0 = startAngle(m);
  const dm = lastAngle(m);
  const c = (m.Pm * (dm - d0)) / post(m) + Math.cos(dm);
  if (c >= Math.cos(d0)) return null; // too little pull left, even if cleared at once
  const angle = Math.acos(c);
  return { angle, time: Math.sqrt((2 * (angle - d0)) / (push(m) * m.Pm)) };
}

/** Energy gained minus energy given back, from the start of the fault to angle d. */
const owed = (m, dc, d) => m.Pm * (d - startAngle(m)) - post(m) * (Math.cos(dc) - Math.cos(d));

/**
 * The areas for a fault cleared at time t.
 * gained: energy picked up. room: the most that can be given back. peak: furthest angle, or null if it never stops.
 */
export function areas(m, t) {
  const clear = angleAt(m, t);
  const turn = Math.max(clear, restAngle(m)); // the pull only beats the steam past this angle
  const last = lastAngle(m);
  const gained = owed(m, clear, turn);
  const room = gained - owed(m, clear, last);
  let peak = null;
  if (clear < last && room >= gained) {
    let [lo, hi] = [turn, last];
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (owed(m, clear, mid) > 0) lo = mid; else hi = mid;
    }
    peak = (lo + hi) / 2;
  }
  return { clear, turn, last, gained, room, peak };
}

/** The swing equation solved step by step (RK4), using none of the area results. Points are [seconds, degrees]. */
export function swing(m, clearAt, { tEnd = 2, h = 0.002, firstOnly = false } = {}) {
  const acc = (d, on) => push(m) * (m.Pm - (on ? 0 : post(m) * Math.sin(d)));
  const last = lastAngle(m);
  let [t, d, w] = [0, startAngle(m), 0];
  let lost = false;
  const points = [[0, deg(d)]];
  const run = (until, on) => {
    const n = Math.max(1, Math.ceil((until - t) / h - 1e-9));
    const s = (until - t) / n;
    for (let i = 0; i < n && d < 2 * Math.PI; i += 1) {
      const a1 = acc(d, on);
      const a2 = acc(d + (w * s) / 2, on);
      const a3 = acc(d + (w * s) / 2 + (a1 * s * s) / 4, on);
      const a4 = acc(d + w * s + (a2 * s * s) / 2, on);
      d += w * s + ((a1 + a2 + a3) * s * s) / 6;
      w += ((a1 + 2 * a2 + 2 * a3 + a4) * s) / 6;
      t += s;
      if (d > last + 1e-9) lost = true;
      points.push([t, deg(d)]);
      if (firstOnly && (lost || w < 0)) return;
    }
  };
  if (clearAt > 0) run(clearAt, true);
  run(tEnd, false);
  return { points, lost, peak: Math.max(...points.map((p) => p[1])) };
}

/** The last safe clearing time, found only by trying times in the simulation. */
export function criticalBySwing(m) {
  let [lo, hi] = [0, 2];
  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (angleAt(m, mid) > lastAngle(m) || swing(m, mid, { tEnd: mid + 3, h: 0.004, firstOnly: true }).lost) hi = mid; else lo = mid;
  }
  return lo;
}
