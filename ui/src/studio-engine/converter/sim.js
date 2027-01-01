/**
 * The converter followed through time: an ideal switch and diode, an inductor, a capacitor and a load,
 * stepped a few hundred times per switching period. Change a value mid-run and the real transient follows.
 * For the buck-boost, `v` is the size of the output; its sign is negative.
 */
export const STEPS = 400; // per switching period

export const start = () => ({ i: 0, v: 0, t: 0, phase: 0, on: false, diode: false, vl: 0 });

/** One step, in place. `duty` is passed apart so that a controller can move it. */
export function step(s, p, duty) {
  const dt = 1 / (p.fs * STEPS);
  // The share of this step for which the switch is closed. A step the edge falls in is split, so that
  // the duty moves smoothly and feedback has no steps to hunt between.
  const closed = Math.min(1, Math.max(0, (duty - s.phase) * STEPS));
  const on = closed > 0.5;
  const open = closed < 1;
  const conducting = open && (p.topology === "boost" ? s.i > 0 || p.vin > s.v : p.topology === "buck" ? s.i > 0 || s.v < 0 : s.i > 0);
  const vlOn = p.topology === "buck" ? p.vin - s.v : p.vin;
  const vlOff = !conducting ? 0 : p.topology === "boost" ? p.vin - s.v : -s.v;
  const vl = closed * vlOn + (1 - closed) * vlOff;
  // Current first, then voltage from the new current: this keeps an LC pair from gaining energy by arithmetic.
  s.i += (vl / p.l) * dt;
  if (open && s.i < 0) s.i = 0; // the diode blocks
  if (closed === 0 && !conducting) s.i = 0;
  const into = p.topology === "buck" ? s.i : conducting ? s.i * (1 - closed) : 0;
  s.v += ((into - s.v / p.r) / p.c) * dt;
  s.on = on;
  s.diode = conducting && s.i > 0;
  s.vl = vl;
  s.t += dt;
  s.phase += 1 / STEPS;
  if (s.phase >= 1 - 1e-9) s.phase -= 1;
  return s;
}

/** One whole period: the averages and extremes a meter would show. */
export function period(s, p, duty) {
  let v = 0, i = 0, vLo = Infinity, vHi = -Infinity, iLo = Infinity, iHi = -Infinity;
  for (let k = 0; k < STEPS; k += 1) {
    step(s, p, duty);
    v += s.v; i += s.i;
    vLo = Math.min(vLo, s.v); vHi = Math.max(vHi, s.v);
    iLo = Math.min(iLo, s.i); iHi = Math.max(iHi, s.i);
  }
  return { v: v / STEPS, i: i / STEPS, ripple: vHi - vLo, iRipple: iHi - iLo, stops: iLo <= 1e-9 };
}

/** Run until the period average stops moving (or `most` periods have gone). */
export function settle(p, duty, most = 20000) {
  const s = start();
  let before = period(s, p, duty);
  const window = 40;
  for (let n = 0; n < most; n += window) {
    let now = before;
    for (let k = 0; k < window; k += 1) now = period(s, p, duty);
    if (Math.abs(now.v - before.v) < 2e-5 * (Math.abs(now.v) + 1e-3)) return { s, last: now };
    before = now;
  }
  return { s, last: before };
}

/** The textbook answer while the inductor current never stops: a second way to the same output. */
export const formula = (p, duty) => (p.topology === "buck" ? duty * p.vin : p.topology === "boost" ? p.vin / (1 - duty) : (duty * p.vin) / (1 - duty));

/** Feedback, once per period: nudge the duty toward the wanted output. Slow enough for every topology. */
export const hold = (duty, target, v, vin) => Math.min(0.9, Math.max(0.05, duty + (0.004 * (target - v)) / Math.max(vin, target)));

/** Games to try. Each is met when the output sits on the target with little ripple. */
export const MISSIONS = [
  { id: "phone", name: "Charge a phone", topology: "buck", target: 5, tol: 0.02, ripple: 0.01, brief: "Get 5 V for the phone from this supply." },
  { id: "strip", name: "Light a 24 V strip", topology: "boost", target: 24, tol: 0.02, ripple: 0.01, brief: "The strip needs 24 V. The supply gives only 12 V." },
  { id: "amp", name: "Feed an amplifier", topology: "buck-boost", target: 9, tol: 0.02, ripple: 0.005, brief: "The amplifier needs −9 V, almost free of ripple." },
];

export const met = (m, topology, reading) => topology === m.topology && Math.abs(reading.v / m.target - 1) <= m.tol && reading.ripple / m.target <= m.ripple;
