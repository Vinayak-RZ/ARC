// Series circuits on a step of `v` volts, starting empty. Seconds, ohms, henries, farads.

export const rcCharge = ({ v, r, c }, t) => v * (1 - Math.exp(-t / (r * c)));

/** Natural frequency (rad/s), damping ratio, and the resistance at which ringing just stops. */
export function rlcFacts({ r, l, c }) {
  const wn = 1 / Math.sqrt(l * c);
  return { wn, zeta: (r / 2) * Math.sqrt(c / l), critical: 2 * Math.sqrt(l / c) };
}

/** Capacitor voltage in a series RLC circuit after the step. */
export function rlcStep({ v, r, l, c }, t) {
  const { wn, zeta } = rlcFacts({ r, l, c });
  const a = zeta * wn;
  if (Math.abs(zeta - 1) < 1e-6) return v * (1 - Math.exp(-wn * t) * (1 + wn * t));
  if (zeta < 1) {
    const wd = wn * Math.sqrt(1 - zeta * zeta);
    return v * (1 - Math.exp(-a * t) * (Math.cos(wd * t) + (a / wd) * Math.sin(wd * t)));
  }
  const q = wn * Math.sqrt(zeta * zeta - 1);
  const [s1, s2] = [-a + q, -a - q];
  return v * (1 - (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s2 - s1));
}

/** Last moment the voltage is more than 2 percent away from `v`, searched over [0, end]. */
export function settleTime(parts, end, n = 4000) {
  for (let i = n; i > 0; i -= 1) {
    const t = (end * i) / n;
    if (Math.abs(rlcStep(parts, t) - parts.v) > 0.02 * parts.v) return i === n ? null : t;
  }
  return 0;
}

/** Steady current in a series RLC circuit driven at `f` hertz: peak amps and how far it leads the source (degrees). */
export function rlcDrive({ v, r, l, c }, f) {
  const w = 2 * Math.PI * f;
  const x = w * l - 1 / (w * c);
  return { amps: v / Math.hypot(r, x), leads: (-Math.atan2(x, r) * 180) / Math.PI };
}
export const resonance = ({ l, c }) => 1 / (2 * Math.PI * Math.sqrt(l * c));
