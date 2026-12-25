/** Megawatts lost as heat when a three-phase line of `ohms` per wire delivers `mw` at `kv` and unity power factor. */
export const lost = ({ mw, ohms }, kv) => (mw / kv) ** 2 * ohms;
/** Current in each wire, in amps. */
export const wireAmps = (mw, kv) => (mw * 1000) / (Math.sqrt(3) * kv);

/** Far end of a line of reactance x fed at 1.0, with heaters of conductance g and a capacitor of susceptance b (all per unit). */
export function farEnd({ x, g, b = 0 }) {
  const volts = 1 / Math.hypot(1 - x * b, x * g);
  return { volts, power: g * volts ** 2, vars: b * volts ** 2 };
}
