/**
 * The page's own small model of a DC motor with steady magnets, so that a drag answers at once and the run-up and the
 * rush of current can be seen. Arc's Python model gives the settled numbers and their marks; dc.test.js holds this to it.
 *
 * A "motor" here is what the small studio always asked for: { v, ra, kt, t_load }. Speeds are in turns a minute.
 */
export const RPM = 30 / Math.PI;
export const START = { v: 220, ra: 0.5, kt: 1.2, t_load: 50 };
export const LIMITS = { v: [1, 100000], ra: [0.01, 10000], kt: [0.001, 1000], t_load: [0, 1000000] };
/** As much as the rope takes. */
export const ROPE = 250;

/** Everything at one speed. Turning in its magnets it makes a voltage against the supply; what is left drives the current. */
export function at({ v, ra, kt }, rpm) {
  const w = rpm / RPM, back = kt * w, amps = (v - back) / ra, torque = kt * amps;
  const taken = v * amps, heat = amps * amps * ra, given = torque * w;
  return { rpm, back, amps, torque, taken, heat, given, efficiency: amps > 1e-9 && w >= 0 ? (100 * given) / taken : null };
}
/** Speed with nothing to lift, and the pull and current at standstill. */
export const free = (m) => (m.v / m.kt) * RPM;
export const rush = (m) => m.v / m.ra;
export const most = (m) => m.kt * rush(m);

/** Where a load lets it settle: on a straight line, or at standstill when that line is used up. */
export const settle = (m, load) => Math.max(0, ((m.v - (load / m.kt) * m.ra) / m.kt) * RPM);
export const holds = (m, load) => load < most(m);

/** kg·m²: armature and drum, plus the hanging weight on a drum of 10 cm radius. */
export const inertia = (load) => 1 + (load / 0.981) * 0.01;

/** The speed `dt` seconds later. J dω/dt = kt·I − load is a straight line in ω, so this step is exact. The load cannot drag it backwards. */
export function advance(m, rpm, load, dt) {
  const goal = ((m.v - (load / m.kt) * m.ra) / m.kt) * RPM, tau = (inertia(load) * m.ra) / (m.kt * m.kt);
  const n = Math.max(0, goal + (rpm - goal) * Math.exp(-dt / tau)), rest = settle(m, load);
  return Math.abs(n - rest) < Math.max(0.5, 0.003 * rest) ? rest : n; // the last 0.3% would take for ever
}

/** Values another page sent. What it leaves out is what Arc's model assumes, and that is a load of 20 N·m. */
export function sentDc(values = {}) {
  const out = { ...START, t_load: 20 };
  for (const key of Object.keys(START)) {
    const v = values[key], [lo, hi] = LIMITS[key];
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) out[key] = Math.min(hi, Math.max(lo, Number(v)));
  }
  return out;
}
