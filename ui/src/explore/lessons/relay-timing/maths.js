// Overcurrent relays on a feeder fed from one end. Currents are line amperes, times are seconds, distances are km.
// Every impedance is taken at the same angle, so sizes simply add.

const CURVES = { normal: [0.14, 0.02], very: [13.5, 1], extreme: [80, 2] }; // IEC k and α

/** Three-phase fault current x km from the source end. f = { kV, source, perKm }: line voltage and ohms. */
export const faultCurrent = (f, x) => (f.kV * 1000) / Math.sqrt(3) / (f.source + f.perKm * x);

/** How long a relay waits, or Infinity when the current does not reach its pickup. */
export function tripTime({ pickup, dial, curve = "normal" }, amps) {
  const [k, a] = CURVES[curve];
  const m = amps / pickup;
  return m > 1 ? (k * dial) / (m ** a - 1) : Infinity;
}

/** Dial that makes a relay take `time` at `amps`. */
export const dialFor = ({ pickup, curve = "normal" }, amps, time) => (time * ((amps / pickup) ** CURVES[curve][1] - 1)) / CURVES[curve][0];

/**
 * Two relays watch the same fault, B nearest to it. Each breaker needs `breaker` seconds to open once told,
 * and each relay coasts for `coast` seconds after the current stops.
 * Returns when each relay finishes its count, when the current stops, and which breakers were told to open.
 */
export function race({ tA, tB, breaker, coast }) {
  const stop = Math.min(tA, tB) + breaker;
  return { tA, tB, stop, tripA: tA <= stop + coast, tripB: tB <= stop + coast };
}
