/** A 220 V, 10 kW motor with a separate field. `k` is volts per rad/s at full field, `load` is torque in N·m. */
export const MOTOR = { volts: 220, ra: 0.4, k: 1.35, inertia: 0.5, rated: 50, most: 1800 };
export const RPM = 60 / (2 * Math.PI);

/** Steady running with torque `t` at terminal voltage `volts` and field strength `field` (1 is full). */
export function steady(t, { volts = MOTOR.volts, field = 1, extra = 0 } = {}, m = MOTOR) {
  const k = m.k * field;
  const amps = t / k;
  const back = volts - amps * (m.ra + extra);
  return { amps, back, rpm: (back / k) * RPM, watts: back * amps, heat: amps ** 2 * (m.ra + extra), taken: volts * amps };
}

/** Starting from rest with a resistor of `extra` ohms, taken out at `cut` seconds. Points are [s, rpm, A]. */
export function start(extra, load = 30, end = 3, cut = Infinity, m = MOTOR, h = 0.002) {
  const pts = [];
  let w = 0;
  for (let i = 0; i <= Math.round(end / h); i += 1) {
    const r = m.ra + (i * h < cut ? extra : 0);
    const amps = (m.volts - m.k * w) / r;
    if (i % 5 === 0) pts.push([i * h, w * RPM, amps]);
    // the exact step for a straight-line slope: speed heads for its resting value
    const rest = (m.volts - (load * r) / m.k) / m.k;
    w = Math.max(0, rest + (w - rest) * Math.exp((-m.k * m.k * h) / (r * m.inertia)));
  }
  return pts;
}
