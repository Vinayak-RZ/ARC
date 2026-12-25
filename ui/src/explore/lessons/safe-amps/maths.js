/** A 400 to 5 A current transformer, class 1 at 15 VA. Its own winding is 0.2 ohms, the meter 0.1 ohms, the leads 2.5 mm² copper. */
export const CT = { ratio: 80, amps: 5, own: 0.2, meter: 0.1, perMetre: 2 * 0.0072 };
export const outside = (metres) => CT.meter + metres * CT.perMetre;
/** Current the iron keeps for itself. It grows with the voltage the winding must make: 0.05 A at 4 V. */
export const kept = (metres) => 0.05 * ((CT.amps * (CT.own + outside(metres))) / 4);
export const error = (metres) => (-100 * kept(metres)) / CT.amps;

/** The iron fills up at LIMIT times the normal current, with 0.8 ohms connected. Angles in radians. */
export const LIMIT = 10;
/** What comes out at `angle`, in times normal peak: a perfect copy until the iron is full, then nothing until the current turns round. */
export function copy(times, angle) {
  const half = angle % Math.PI;
  return times * (1 - Math.cos(half)) <= 2 * LIMIT ? times * Math.sin(angle) : 0;
}
/** Effective value of the copy as a share of the real one. */
export function seen(times) {
  if (times <= LIMIT) return 1;
  const stop = Math.acos(1 - (2 * LIMIT) / times); // the angle at which the iron is full
  return Math.sqrt((stop - Math.sin(stop) * Math.cos(stop)) / Math.PI);
}

/** Highest voltage across the wires with `amps` in the main conductor. Open wires leave all of it to magnetise the iron, which snaps over twice a cycle. */
export const KNEE = { volts: 40, amps: 0.5 };
export function terminal(state, amps) {
  const peak = (Math.SQRT2 * amps) / CT.ratio;
  if (state === "open") return Math.SQRT2 * KNEE.volts * (peak / KNEE.amps);
  return peak * (state === "meter" ? outside(20) : 0.02);
}
/** The same open voltage through a cycle: the iron's magnetism follows a tanh of the current, and voltage is how fast it changes. */
export function openWave(amps, angle) {
  const k = (Math.SQRT2 * amps) / CT.ratio / KNEE.amps;
  return (Math.SQRT2 * KNEE.volts * k * Math.cos(angle)) / Math.cosh(k * Math.sin(angle)) ** 2;
}
