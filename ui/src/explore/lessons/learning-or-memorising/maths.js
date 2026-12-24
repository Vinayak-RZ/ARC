// Fitting curves to noisy dots taken from a known shape, so the truth can be shown beside the fit.

function random(seed) {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const truth = (x) => Math.sin(Math.PI * x);
export const NOISE = 0.25;

/** `n` dots spread over -1 to 1, each off the true curve by noise. The same seed gives the same dots. */
export function dots(n, seed) {
  const r = random(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = -1 + (2 * (i + 0.15 + 0.7 * r())) / n;
    return [x, truth(x) + NOISE * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())];
  });
}

/** Legendre polynomials 0..d at x: the same curves as 1, x, x², ... but safe to solve with. */
function basis(d, x) {
  const p = [1, x];
  for (let k = 1; k < d; k += 1) p.push(((2 * k + 1) * x * p[k] - k * p[k - 1]) / (k + 1));
  return p.slice(0, d + 1);
}

/** Least-squares polynomial of degree d through the dots. Returns a function of x. */
export function fit(data, d) {
  const rows = data.map(([x]) => basis(d, x));
  const n = d + 1;
  const A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)), rows.reduce((s, r, k) => s + r[i] * data[k][1], 0)]);
  for (let c = 0; c < n; c += 1) {
    const p = A.reduce((best, row, i) => (i >= c && Math.abs(row[c]) > Math.abs(A[best][c]) ? i : best), c);
    [A[c], A[p]] = [A[p], A[c]];
    for (let i = 0; i < n; i += 1) if (i !== c) { const f = A[i][c] / A[c][c]; for (let j = c; j <= n; j += 1) A[i][j] -= f * A[c][j]; }
  }
  const w = A.map((row, i) => row[n] / row[i]);
  return (x) => basis(d, x).reduce((s, b, i) => s + b * w[i], 0);
}

/** Typical miss of a curve on a set of dots. */
export const miss = (f, data) => Math.sqrt(data.reduce((s, [x, y]) => s + (f(x) - y) ** 2, 0) / data.length);

/** The perceptron on dots [x, y, side]: one fix per wrong dot, in turn. Returns the line after each fix. */
export function perceptron(data, most = 200) {
  const w = [0, 1, 0]; // starts as the horizontal line y = 0
  const lines = [{ w: [...w], on: null }];
  let clean = 0;
  for (let i = 0; clean < data.length && lines.length <= most; i = (i + 1) % data.length) {
    const [x, y, side] = data[i];
    if (side * (w[0] * x + w[1] * y + w[2]) > 0) clean += 1;
    else { w[0] += side * x; w[1] += side * y; w[2] += side; lines.push({ w: [...w], on: i }); clean = 0; }
  }
  return lines;
}
export const wrong = (w, data) => data.filter(([x, y, s]) => s * (w[0] * x + w[1] * y + w[2]) <= 0).length;

/** Two groups of dots with a gap between them, split by the line y = 1.6x - 0.4. */
export function groups(n = 24, seed = 11) {
  const r = random(seed);
  const out = [];
  while (out.length < n) {
    const [x, y] = [4 * r() - 2, 4 * r() - 2];
    const d = (y - 1.6 * x + 0.4) / Math.hypot(1.6, 1);
    if (Math.abs(d) > 0.25) out.push([x, y, Math.sign(d)]);
  }
  return out;
}
