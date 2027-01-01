/** The values a slider stops at: the ones parts are really sold in, twenty-four to a decade. */
const E24 = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
const decades = (from, to) => Array.from({ length: to - from }, (_, k) => E24.map((m) => Number(`${m}e${from + k}`))).flat();

export const STEPS = {
  resistor: decades(0, 6),
  capacitor: decades(-9, -2),
  inductor: decades(-5, 1),
  source_v: Array.from({ length: 96 }, (_, k) => 0.5 + k / 2),
  source_i: decades(-4, 1),
};

/** The stop nearest to a value. */
export function stopOf(kind, value) {
  const far = (v) => Math.abs(Math.log(v / value));
  return STEPS[kind].reduce((best, v, k, all) => (far(v) < far(all[best]) ? k : best), 0);
}
