import { arrow, size } from "../spinning-arrows/maths.js";

/** Everything as a share of the machine's rating. The grid is 1 at 0°, and x is the synchronous reactance. */
export const X = 0.8;
const RAD = Math.PI / 180;

/** Current when a machine at `e` and `deg` meets the grid: the gap between the two arrows, over x. */
export function meet(e, deg) {
  const [a, b] = arrow(e, deg);
  return { gap: [a - 1, b], amps: size([a - 1, b]) / X };
}

export const limit = (e) => e / X;
/** The angle that carries power `p`, or null when the band cannot hold it. */
export const angleFor = (p, e) => (p > limit(e) ? null : Math.asin(p / limit(e)) / RAD);
export const power = (deg, e) => limit(e) * Math.sin(deg * RAD);

/** Current, power factor and reactive power sent out, at power `p` and field `e`. Null when it has slipped. */
export function feed(p, e) {
  const deg = angleFor(p, e);
  if (deg === null) return null;
  const { amps } = meet(e, deg);
  return { deg, amps, pf: Math.min(1, p / amps), q: (e * Math.cos(deg * RAD) - 1) / X };
}
/** The field that needs the least current for `p`: the grid's 1 and the drop p·x at a right angle. */
export const bestField = (p) => Math.hypot(1, p * X);
