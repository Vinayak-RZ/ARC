/** A power station at 11 kV, a transformer to 132 kV, and a line that loses 5% of the voltage on the way. */
export const PLACES = [["station", 11, 11], ["transformer", 132, 132], ["far end", 132 * 0.95, 132]];
/** Volts along the way, as [kV, share of the base], when the high side uses `base` kV. */
export const alongTheWay = (base) => PLACES.map(([name, kv], i) => ({ name, kv, share: kv / (i === 0 ? 11 : base) }));

/** Two transformers side by side feed `load` MVA. Each has a rating and an impedance in percent of its own rating. */
export function shares(load, a, b) {
  const pull = (t) => t.mva / t.percent; // a low impedance and a big rating both draw more
  const all = pull(a) + pull(b);
  return [a, b].map((t) => { const mva = (load * pull(t)) / all; return { mva, used: mva / t.mva }; });
}

/** Percent impedance decides two things: current into a short circuit, and voltage lost at full load (power factor 0.8). */
export const shortCircuit = (percent) => 100 / percent;
export const drop = (percent) => 100 * (Math.hypot(1 + (percent / 100) * 0.6, (percent / 100) * 0.8) - 1);
/** The change of base: the same part, written against another rating. */
export const rebase = (percent, from, to) => (percent * to) / from;
