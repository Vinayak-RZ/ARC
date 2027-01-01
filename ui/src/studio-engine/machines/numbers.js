/* Numbers in a student's notation. */
const minus = (s) => String(s).replace("-", "−");
/** Rounded, without zeros that say nothing: 50, 166.2 */
export const trim = (v, d = 1) => minus(Number(v.toFixed(d)) || 0);
/** Rounded, always with the same number of decimals, so that a live number does not jump about. */
export const fix = (v, d = 0) => minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
