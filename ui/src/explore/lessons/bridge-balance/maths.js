// A four-arm bridge. Top node → left middle through `a`, right middle through `b`;
// left middle → bottom through `c`, right middle → bottom through `d`. The detector sits between the middles.
// Impedances are [real, imaginary]; plain resistances are numbers.
const z = (v) => (typeof v === "number" ? [v, 0] : v);
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
const div = (p, q) => {
  const d = q[0] ** 2 + q[1] ** 2;
  return [(p[0] * q[0] + p[1] * q[1]) / d, (p[1] * q[0] - p[0] * q[1]) / d];
};

/** Voltages at the two middles and their difference, with nothing drawn by the detector. */
export function bridge({ a, b, c, d, volts }) {
  const mid = (top, low) => mul([volts, 0], div(z(low), add(z(top), z(low))));
  const left = mid(a, c);
  const right = mid(b, d);
  const gap = [left[0] - right[0], left[1] - right[1]];
  return { left, right, gap, size: Math.hypot(...gap) };
}

/** The unknown lower-right resistor at balance. */
export const balancedResistor = ({ a, b, c }) => (b * c) / a;

/** Maxwell bridge: a coil (R + jωL) opposite a resistor in parallel with a capacitor. */
export function maxwell({ r1, c1, r2, r3, coil, f, volts }) {
  const w = 2 * Math.PI * f;
  const arm1 = div([r1, 0], [1, w * r1 * c1]);
  // Balance needs Z1·Zx = R2·R3, so the coil sits diagonally across from R1 and C1.
  return bridge({ a: arm1, b: r2, c: r3, d: [coil.r, w * coil.l], volts });
}
export const maxwellReading = ({ r1, c1, r2, r3 }) => ({ r: (r2 * r3) / r1, l: r2 * r3 * c1 });
