const RAD = Math.PI / 180;

/** An arrow [x, y] of a given size at an angle in degrees. */
export const arrow = (size, deg) => [size * Math.cos(deg * RAD), size * Math.sin(deg * RAD)];
export const add = (...arrows) => arrows.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
export const size = ([x, y]) => Math.hypot(x, y);
export const angle = ([x, y]) => Math.atan2(y, x) / RAD;
/** The wave an arrow makes as it spins once per cycle: its height at `turn` (0 to 1). */
export const height = ([x, y], turn) => x * Math.sin(2 * Math.PI * turn) + y * Math.cos(2 * Math.PI * turn);

/** A motor-like load on the mains, with a capacitor of `uF` microfarads across it. */
export const LOAD = { volts: 230, hz: 50, watts: 2000, vars: 2000 };
export function corrected({ volts, hz, watts, vars }, uF) {
  const q = vars - volts ** 2 * 2 * Math.PI * hz * uF * 1e-6;
  const va = Math.hypot(watts, q);
  return { q, va, amps: va / volts, pf: watts / va, lag: Math.atan2(q, watts) / RAD };
}

/** Return current of three loads that draw a, b and c amps, each in step with its own phase. */
export const neutral = (a, b, c) => add(arrow(a, 0), arrow(b, -120), arrow(c, 120));
