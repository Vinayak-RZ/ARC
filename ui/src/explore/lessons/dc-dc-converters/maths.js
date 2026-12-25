// Ideal buck and boost converters in steady state. Volts, amps, henry, hertz; duty is 0 to 1.

export const buckOut = (vin, duty) => vin * duty;
export const boostOut = (vin, duty) => vin / (1 - duty);

/** Peak-to-peak inductor current: volts across it × time ÷ inductance. */
export const ripple = (volts, duty, L, f) => (volts * duty) / (L * f);
export const buckRipple = (vin, duty, L, f) => ripple(vin - buckOut(vin, duty), duty, L, f);

/** The load current at which the bottom of the buck's inductor current just touches zero. */
export const touchLoad = (vin, duty, L, f) => buckRipple(vin, duty, L, f) / 2;

/**
 * Buck at any load current. Below the touching point the inductor current stops for part of each cycle and the output rises.
 * `low` and `peak` are the ends of the inductor current, `rest` is the fraction of the cycle with no current.
 */
export function buckAtLoad(vin, duty, L, f, amps) {
  if (amps >= touchLoad(vin, duty, L, f)) {
    const swing = buckRipple(vin, duty, L, f);
    return { vout: buckOut(vin, duty), low: amps - swing / 2, peak: amps + swing / 2, fall: 1 - duty, rest: 0 };
  }
  const vout = vin / (1 + (2 * L * f * amps) / (duty * duty * vin));
  const fall = (duty * (vin - vout)) / vout;
  return { vout, low: 0, peak: ripple(vin - vout, duty, L, f), fall, rest: 1 - duty - fall };
}

/** Corner points of the inductor current from 0 to tEnd (seconds). */
export function currentPoints({ low, peak, fall }, duty, f, tEnd) {
  const out = [];
  for (let n = 0; n / f < tEnd; n += 1) out.push([n, low], [n + duty, peak], [n + duty + fall, low], [n + 1, low]);
  return out.map(([x, i]) => [x / f, i]);
}

/** Corner points of a wave that is `a` while the switch is closed and `b` while it is open. */
export function squarePoints(a, b, duty, f, tEnd) {
  const out = [];
  for (let n = 0; n / f < tEnd; n += 1) out.push([n, a], [n + duty, a], [n + duty, b], [n + 1, b]);
  return out.map(([x, v]) => [x / f, v]);
}

export const isClosed = (t, duty, f) => (t * f) % 1 < duty;
