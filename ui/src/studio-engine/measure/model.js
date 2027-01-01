/** The part you are hunting on each bridge, and how close your knobs are to it. Values are in Ω, H and F. */

/** [lowest, highest] that the knobs can reach with the other parts at their starting values. */
export const RANGES = {
  wheatstone: { r_x: [10, 2000] },
  kelvin: { r_x: [0.001, 0.04] },
  maxwell: { l_x: [0.03, 0.5], r_x: [20, 200] },
  hay: { l_x: [0.03, 0.5], r_x: [2, 20] },
  schering: { c_x: [2e-9, 5e-8], r_x: [50, 1500] },
};

/** What each bridge opens with, so a class sees the same thing. */
export const FIRST = {
  wheatstone: { r_x: 235 },
  kelvin: { r_x: 0.0047 },
  maxwell: { l_x: 0.22, r_x: 47 },
  hay: { l_x: 0.15, r_x: 6.8 },
  schering: { c_x: 2.2e-8, r_x: 330 },
};

export function mystery(kind, random = Math.random) {
  return Object.fromEntries(Object.entries(RANGES[kind]).map(([key, [lo, hi]]) => [key, Number((lo * (hi / lo) ** random()).toPrecision(3))]));
}

/** What the knobs now claim the part is. */
export const claimed = (kind, out) => (kind === "maxwell" || kind === "hay" ? { l_x: out.unknown, r_x: out.rx_ohm } : kind === "schering" ? { c_x: out.unknown, r_x: out.rx_ohm } : { r_x: out.unknown });

/** Balanced means every claim is within this share of the truth. */
export const CLOSE = 0.01;
export const off = (kind, out, truth) => Math.max(...Object.entries(claimed(kind, out)).map(([key, v]) => Math.abs(v / truth[key] - 1)));

/** Needle position, 0 at balance to 1 far off. Each step of the scale is ten times the volts. */
export const deflection = (fraction) => Math.min(1, Math.max(0, (Math.log10(Math.max(fraction, 1e-12)) + 6) / 6));
