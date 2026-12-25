/** Inside the box, in volts and kilohms: 12 V through r1, with r2 to the return wire, then r3 out to the terminal. */
export const BOX = { volts: 12, r1: 1, r2: 2, r3: 1 / 3 };

/** The terminal voltage when the box feeds `amps` milliamps, found from the circuit itself. */
export function boxVolts(milliamps, { volts, r1, r2, r3 } = BOX) {
  const middle = (volts / r1 - milliamps) / (1 / r1 + 1 / r2);
  return middle - milliamps * r3;
}
/** What the outside sees: the open voltage, and the slope. */
export const outside = (box = BOX) => ({ volts: boxVolts(0, box), ohms: boxVolts(0, box) - boxVolts(1, box) });
export const twin = (volts, ohms, milliamps) => volts - ohms * milliamps;

/** A load of `r` kilohms on a source of 8 V behind 1 kilohm. Power in milliwatts. */
export function loaded(r, { volts, ohms } = outside()) {
  const i = volts / (ohms + r);
  return { milliamps: i, volts: i * r, load: i * i * r, lost: i * i * ohms, share: r / (r + ohms) };
}

/** Two batteries feed one point through 1 and 2 kilohms, and 2 kilohms leads from it to the return wire. */
export const ARMS = { a: 1, b: 2, down: 2 };
export function point(a, b, arms = ARMS) {
  const all = 1 / arms.a + 1 / arms.b + 1 / arms.down;
  return { fromA: a / arms.a / all, fromB: b / arms.b / all, both: (a / arms.a + b / arms.b) / all };
}
