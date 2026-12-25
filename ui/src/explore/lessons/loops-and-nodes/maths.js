/** A 9 V battery, a resistor and a red LED that holds about 2 V once it is lit. Resistance in ohms, current in mA. */
export const LED = { battery: 9, led: 2 };
export const ledCurrent = (ohms) => ((LED.battery - LED.led) / ohms) * 1000;

/** Bulbs of 6 ohms in parallel on a 12 V battery with 0.1 ohms inside it. */
export const SUPPLY = { volts: 12, inside: 0.1, bulb: 6 };
export function bulbs(n) {
  const total = n ? SUPPLY.volts / (SUPPLY.inside + SUPPLY.bulb / n) : 0;
  return { total, each: n ? total / n : 0, volts: SUPPLY.volts - total * SUPPLY.inside };
}

/** One unknown point fed by 10 V through 2 k and 4 V through 1 k, with 4 k to the return wire. Currents into it, in mA. */
export const ARMS = [["from 10 V", 10, 2], ["from 4 V", 4, 1], ["to the return wire", 0, 4]];
export const into = (v) => ARMS.map(([, from, k]) => (from - v) / k);
export const surplus = (v) => into(v).reduce((a, b) => a + b, 0);
export const ANSWER = ARMS.reduce((a, [, from, k]) => a + from / k, 0) / ARMS.reduce((a, [, , k]) => a + 1 / k, 0);
