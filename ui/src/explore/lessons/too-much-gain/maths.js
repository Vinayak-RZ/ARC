/** Everything here is s³ + a s² + b s + K, a motor position loop with gain K. */
export const B = 3;

/** The first column of the Routh table, from the top. */
export const column = (a, k, b = B) => [1, a, (a * b - k) / a, k];
export const flips = (col) => col.slice(1).filter((v, i) => Math.sign(v || 1e-12) !== Math.sign(col[i] || 1e-12)).length;
export const highestGain = (a, b = B) => a * b;

/** The three roots, as [re, im], found together (Durand-Kerner). */
export function roots(a, k, b = B) {
  const mul = ([p, q], [r, s]) => [p * r - q * s, p * s + q * r];
  const sub = ([p, q], [r, s]) => [p - r, q - s];
  const div = (x, [r, s]) => { const d = r * r + s * s; return mul(x, [r / d, -s / d]); };
  const f = (z) => { const z2 = mul(z, z); const z3 = mul(z2, z); return [z3[0] + a * z2[0] + b * z[0] + k, z3[1] + a * z2[1] + b * z[1]]; };
  let z = [[0.4, 0.9], [-0.65, 0.72], [-0.908, -0.297]].map((p) => p.map((v) => v * (1 + Math.cbrt(Math.abs(k)))));
  for (let n = 0; n < 200; n += 1) z = z.map((x, i) => sub(x, div(f(x), mul(sub(x, z[(i + 1) % 3]), sub(x, z[(i + 2) % 3])))));
  return z;
}

/** The output when asked for 1: y''' + a y'' + b y' + K y = K, in small fixed steps. Points are [s, y]. */
export function step(a, k, end = 12, b = B, h = 0.004) {
  const slope = ([y, v, w]) => [v, w, k - a * w - b * v - k * y];
  const go = (s, d, t) => s.map((x, i) => x + d[i] * t);
  let s = [0, 0, 0];
  const pts = [[0, 0]];
  for (let n = 1; n <= Math.round(end / h); n += 1) {
    const p = slope(s); const q = slope(go(s, p, h / 2)); const r = slope(go(s, q, h / 2)); const u = slope(go(s, r, h));
    s = s.map((x, i) => x + (h / 6) * (p[i] + 2 * q[i] + 2 * r[i] + u[i]));
    if (n % 8 === 0) pts.push([n * h, Math.max(-50, Math.min(50, s[0]))]);
    if (Math.abs(s[0]) > 1e6) break;
  }
  return pts;
}
