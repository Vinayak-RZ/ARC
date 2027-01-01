/**
 * The converter followed through time: an ideal switch and diode, an inductor, a capacitor and a load,
 * stepped a few hundred times per switching period. Change a value mid-run and the real transient follows.
 * For the buck-boost, `v` is the size of the output; its sign is negative.
 */
export const STEPS = 400; // per switching period

export const start = () => ({ i: 0, v: 0, t: 0, phase: 0, on: false, diode: false, vl: 0, pulsed: true });

/** One step, in place. `duty` is passed apart so that a controller can move it. */
export function step(s, p, duty, steps = STEPS) {
  const dt = 1 / (p.fs * steps);
  // The share of this step for which the switch is closed. A step the edge falls in is split, so that
  // the duty moves smoothly and feedback has no steps to hunt between.
  const closed = Math.min(1, Math.max(0, (duty - s.phase) * steps));
  const on = closed > 0.5;
  const open = closed < 1;
  const conducting = open && (p.topology === "boost" ? s.i > 0 || p.vin > s.v : p.topology === "buck" ? s.i > 0 || s.v < 0 : s.i > 0);
  const vlOn = p.topology === "buck" ? p.vin - s.v : p.vin;
  const vlOff = !conducting ? 0 : p.topology === "boost" ? p.vin - s.v : -s.v;
  const vl = closed * vlOn + (1 - closed) * vlOff;
  // A switch-on that finds the coil empty: the current is coming in separate pulses.
  if (on && !s.on) s.pulsed = s.i === 0;
  // Current first, then voltage from the new current: this keeps an LC pair from gaining energy by arithmetic.
  const before = s.i;
  s.i += (vl / p.l) * dt;
  // The diode blocks. If the current ran out part way through the step, only that part delivers charge.
  let last = 0;
  if (open && s.i < 0) {
    last = before > 0 ? (0.5 * before * before) / (before - s.i) : 0;
    s.i = 0;
  }
  if (closed === 0 && !conducting) s.i = 0;
  // A pulse may last only a few steps, so take the middle of each step's ramp; its end alone misses charge.
  // With a current that never stops, the end value is kept: it stops an LC pair gaining energy by arithmetic.
  const flowing = s.pulsed && !last ? (before + s.i) / 2 : s.i;
  const into = (p.topology === "buck" ? flowing : conducting ? flowing * (1 - closed) : 0) + last;
  s.v += ((into - s.v / p.r) / p.c) * dt;
  s.on = on;
  s.diode = conducting && s.i > 0;
  s.vl = vl;
  s.into = into;
  s.t += dt;
  // Counted in whole steps: adding fractions drifts, and after many periods loses a step of on-time.
  s.phase = ((Math.round(s.phase * steps) + 1) % steps) / steps;
  return s;
}

/**
 * Whether a period was a steady one: the coil ends where it began, and the capacitor got as much charge
 * as the load took. Either alone is also true at the top of a slow swing; both together are not.
 */
export const balanced = (p, { iFrom, iTo, into, v }) => Math.abs((iTo - iFrom) * p.l * p.fs) <= 0.004 * p.vin && Math.abs(into - v / p.r) <= 0.006 * Math.abs(v / p.r) + 1e-6;

/** One whole period: the averages and extremes a meter would show. */
export function period(s, p, duty, steps = STEPS) {
  let v = 0, i = 0, into = 0, vLo = Infinity, vHi = -Infinity, iLo = Infinity, iHi = -Infinity;
  const iFrom = s.i;
  for (let k = 0; k < steps; k += 1) {
    step(s, p, duty, steps);
    v += s.v; i += s.i; into += s.into;
    vLo = Math.min(vLo, s.v); vHi = Math.max(vHi, s.v);
    iLo = Math.min(iLo, s.i); iHi = Math.max(iHi, s.i);
  }
  const settled = balanced(p, { iFrom, iTo: s.i, into: into / steps, v: v / steps });
  return { v: v / steps, i: i / steps, ripple: vHi - vLo, iRipple: iHi - iLo, stops: iLo <= 1e-9, settled };
}

/**
 * The steady state, found by running from a good first guess until it stays balanced for long enough to
 * cover a slow swing. Coarser steps than on screen, so that it is quick. Gives up after `most` periods.
 */
export function settle(p, duty, most = 30000) {
  const s = start();
  s.v = Math.min(formula(p, duty), 400);
  s.i = s.v / p.r / (p.topology === "buck" ? 1 : 1 - duty);
  const swing = Math.ceil((2 * Math.PI * Math.sqrt(p.l * p.c) * p.fs) / (1 - duty));
  let calm = 0, last = period(s, p, duty, 100);
  for (let n = 0; n < most && calm < swing; n += 1) {
    last = period(s, p, duty, 100);
    calm = last.settled ? calm + 1 : 0;
  }
  return { s, last };
}

/** The textbook answer while the inductor current never stops: a second way to the same output. */
export const formula = (p, duty) => (p.topology === "buck" ? duty * p.vin : p.topology === "boost" ? p.vin / (1 - duty) : (duty * p.vin) / (1 - duty));

/** The same while the current stops each period: volt-seconds and charge balance, leaving the ripple out. */
export function pulseFormula(p, duty) {
  const k = (2 * p.l * p.fs) / p.r;
  if (p.topology === "buck") return (2 * p.vin) / (1 + Math.sqrt(1 + (4 * k) / duty ** 2));
  if (p.topology === "boost") return (p.vin * (1 + Math.sqrt(1 + (4 * duty ** 2) / k))) / 2;
  return (p.vin * duty) / Math.sqrt(k);
}

/** Feedback, once per period: nudge the duty toward the wanted output. Slow enough for every topology. */
export const hold = (duty, target, v, vin) => Math.min(0.9, Math.max(0.05, duty + (0.004 * (target - v)) / Math.max(vin, target)));

/** Games to try. Each is met when the output sits on the target with little ripple. */
export const MISSIONS = [
  { id: "phone", name: "Charge a phone", topology: "buck", target: 5, tol: 0.02, ripple: 0.01, brief: "Get 5 V for the phone from this supply." },
  { id: "strip", name: "Light a 24 V strip", topology: "boost", target: 24, tol: 0.02, ripple: 0.012, brief: "The strip needs 24 V. The supply gives only 12 V." },
  { id: "amp", name: "Feed an amplifier", topology: "buck-boost", target: 9, tol: 0.02, ripple: 0.005, brief: "The amplifier needs −9 V, almost free of ripple." },
];

export const met = (m, topology, reading) => topology === m.topology && Math.abs(reading.v / m.target - 1) <= m.tol && reading.ripple / m.target <= m.ripple;
