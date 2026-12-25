export const A = [[1.2, 0.9], [0.4, 1.3]];
export const DEG = Math.PI / 180;
export const times = ([[a, b], [c, d]], [x, y]) => [a * x + b * y, c * x + d * y];
export const det = ([[a, b], [c, d]]) => a * d - b * c;
export const arrow = (deg, length = 1) => [length * Math.cos(deg * DEG), length * Math.sin(deg * DEG)];
export const angle = ([x, y]) => Math.atan2(y, x) / DEG;

/** How far the matrix turns an arrow pointing at `deg`, from -180 to 180 degrees, and how much it stretches it. */
export function turn(deg, m = A) {
  const out = times(m, arrow(deg));
  return { by: ((angle(out) - deg + 540) % 360) - 180, stretch: Math.hypot(...out) };
}

/** Eigenvalues and the directions of their eigenvectors, largest first. Real ones only. */
export function eigen([[a, b], [c, d]] = A) {
  const mid = (a + d) / 2;
  const root = Math.sqrt(mid * mid - (a * d - b * c));
  return [mid + root, mid - root].map((value) => ({ value, deg: angle([b, value - a]) }));
}

/** The arrow after 0, 1, 2 … k multiplications, each shrunk back to length 1. */
export function repeated(deg, k, m = A) {
  const list = [arrow(deg)];
  for (let i = 0; i < k; i += 1) {
    const next = times(m, list[i]);
    const size = Math.hypot(...next);
    list.push(next.map((v) => v / size));
  }
  return list;
}

/** Two equations, 1.5x + 0.8y = 2 and 0.6x + ky = 1.2. */
export const pair = (k) => [[1.5, 0.8], [0.6, k]];
export const RIGHT = [2, 1.2];
/** Where the two lines cross, or null when they never do. */
export function crossing(k) {
  const m = pair(k);
  const d = det(m);
  if (Math.abs(d) < 1e-9) return null;
  return [(RIGHT[0] * m[1][1] - m[0][1] * RIGHT[1]) / d, (m[0][0] * RIGHT[1] - m[1][0] * RIGHT[0]) / d];
}
