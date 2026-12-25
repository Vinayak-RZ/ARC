// Three-phase induction motor, per-phase equivalent circuit with the magnetising branch at the stator terminals side
// replaced by its Thevenin source. Ohms, volts, hertz, newton metres.

export const MOTOR = { volts: 400, poles: 4, hz: 50, r1: 0.6, x1: 1.1, r2: 0.4, x2: 1.1, xm: 40 };

export const syncRpm = (m) => (120 * m.hz) / m.poles;
export const slipAt = (m, rpm) => 1 - rpm / syncRpm(m);

/** The supply and stator as the rotor sees them. */
function thevenin(m) {
  const k = m.hz / 50; // reactances grow with frequency
  const [x1, xm] = [m.x1 * k, m.xm * k];
  const d = m.r1 ** 2 + (x1 + xm) ** 2;
  // j xm (r1 + j x1) / (r1 + j(x1 + xm))
  return { v: ((m.volts / Math.sqrt(3)) * xm) / Math.sqrt(d), r: (m.r1 * xm * xm) / d, x: (xm * (m.r1 ** 2 + x1 * (x1 + xm))) / d, x2: m.x2 * k };
}

/** Rotor current, referred to the stator, at a slip. */
export function rotorAmps(m, slip) {
  if (slip === 0) return 0;
  const t = thevenin(m);
  return t.v / Math.hypot(t.r + m.r2 / Math.abs(slip), t.x + t.x2);
}
/** Air-gap torque at a slip. */
export function torque(m, slip) {
  if (slip === 0) return 0;
  const t = thevenin(m);
  const ws = (2 * Math.PI * syncRpm(m)) / 60;
  return (3 * t.v ** 2 * (m.r2 / slip)) / (ws * ((t.r + m.r2 / slip) ** 2 + (t.x + t.x2) ** 2));
}
/** Slip and size of the largest torque. */
export function breakdown(m) {
  const t = thevenin(m);
  const slip = m.r2 / Math.hypot(t.r, t.x + t.x2);
  return { slip, torque: torque(m, slip) };
}
/** Speed at which the motor carries `load`, or null when it cannot. */
export function runsAt(m, load) {
  const b = breakdown(m);
  if (load > b.torque) return null;
  let [lo, hi] = [0, b.slip];
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (torque(m, mid) < load) lo = mid; else hi = mid;
  }
  return { slip: hi, rpm: syncRpm(m) * (1 - hi) };
}
/** The motor run at another frequency with the voltage changed in step, up to its rating. */
export const atFrequency = (m, hz) => ({ ...m, hz, volts: m.volts * Math.min(1, hz / m.hz) });
