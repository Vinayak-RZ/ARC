import { add, arrow } from "../spinning-arrows/maths.js";

export const PHASES = ["A", "B", "C"];
const FORWARD = [0, -120, 120];
const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const over = ([a, b], [c, d]) => times([a, b], [c / (c * c + d * d), -d / (c * c + d * d)]);
const turned = (v, deg) => times(v, arrow(1, deg));
const minus = ([a, b]) => [-a, -b];

/** The three arrows of each set, from the set's A arrow. */
export const forward = (v) => FORWARD.map((d) => turned(v, d));
export const backward = (v) => FORWARD.map((d) => turned(v, -d));
export const together = (v) => [v, v, v];

/** Three line arrows from the three ingredients. */
export const mix = (one, two, zero) => PHASES.map((_, i) => add(forward(one)[i], backward(two)[i], together(zero)[i]));

/** The three ingredients of any three arrows: [forward, backward, together]. */
export function split([a, b, c]) {
  const third = (v) => [v[0] / 3, v[1] / 3];
  return [third(add(a, turned(b, 120), turned(c, -120))), third(add(a, turned(b, -120), turned(c, 120))), third(add(a, b, c))];
}

/** Currents for three faults on a generator whose own impedance is the same to every set, as a share of the three-line fault. */
export const FAULTS = {
  three: forward([0, -1]),
  pair: [[0, 0], [-Math.sqrt(3) / 2, 0], [Math.sqrt(3) / 2, 0]],
  earth: [[0, -1], [0, 0], [0, 0]],
};

/** An 11 kV system, line A touching earth, with a resistor of `r` ohms between the neutral and earth. */
export const GRID = { volts: 11000 / Math.sqrt(3), x: 0.6 };
export function earthed(r, { volts, x } = GRID) {
  const each = over([volts, 0], [3 * r, 3 * x]); // the same current flows in all three sets
  const drop = [each, each, each].map((i, n) => times(i, n === 2 ? [3 * r, x] : [0, x]));
  const lines = mix(add([volts, 0], minus(drop[0])), minus(drop[1]), minus(drop[2]));
  return { amps: 3 * Math.hypot(...each), lines: lines.map(([p, q]) => [p / volts, q / volts]) };
}
