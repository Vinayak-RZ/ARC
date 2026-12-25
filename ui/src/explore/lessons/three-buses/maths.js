/** Three buses in a ring. Bus 1 is the big station, bus 2 a smaller one, bus 3 the town. Reactances per unit on 100 MVA. */
export const RING = [{ a: 0, b: 1, x: 0.1 }, { a: 0, b: 2, x: 0.2 }, { a: 1, b: 2, x: 0.1 }];
export const LIMIT = 100; // MW each line can carry
export const TOWN = 180; // MW

/** Solve a small linear system by elimination. */
export function solve(A, b) {
  const m = A.map((r, i) => [...r, b[i]]);
  const n = m.length;
  for (let i = 0; i < n; i += 1) {
    const p = m.slice(i).reduce((best, r, k) => (Math.abs(r[i]) > Math.abs(m[best][i]) ? i + k : best), i);
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = 0; r < n; r += 1) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c <= n; c += 1) m[r][c] -= f * m[i][c]; }
  }
  return m.map((r, i) => r[n] / r[i]);
}

/** DC load flow: megawatts in each line when bus 2 makes `gen` and the town takes `load`. `out` removes one line. */
export function flows(gen, load = TOWN, out = -1) {
  const lines = RING.map((l, i) => ({ ...l, b1: i === out ? 0 : 1 / l.x }));
  const B = [[0, 0], [0, 0]]; // angles of buses 2 and 3, bus 1 held at zero
  for (const { a, b, b1 } of lines) {
    for (const [p, q] of [[a, b], [b, a]]) if (p > 0) { B[p - 1][p - 1] += b1; if (q > 0) B[p - 1][q - 1] -= b1; }
  }
  const angle = [0, ...solve(B, [gen / 100, -load / 100])];
  return { angle, mw: lines.map(({ a, b, b1 }) => (angle[a] - angle[b]) * b1 * 100) };
}

/** Gauss-Seidel for a load of `p` + j`q` fed from 1.0 through reactance `x`. Every guess, as [real, imaginary]. */
export function guesses(count, { p, q, x } = { p: 1, q: 0.4, x: 0.2 }) {
  const list = [[1, 0]];
  for (let k = 0; k < count; k += 1) {
    const [vr, vi] = list[k];
    const d = vr * vr + vi * vi;
    // I = conj(S / V), then V = 1 - jx I
    const ir = (p * vr + q * vi) / d;
    const ii = (p * vi - q * vr) / d;
    list.push([1 + x * ii, -x * ir]);
  }
  return list;
}
export const size = ([a, b]) => Math.hypot(a, b);
/** The exact voltage of the same circuit, from its quadratic. */
export function exact({ p, q, x } = { p: 1, q: 0.4, x: 0.2 }) {
  const h = 0.5 - q * x;
  return Math.sqrt(h + Math.sqrt(h * h - x * x * (p * p + q * q)));
}

/** Fault current in kiloamps on an 11 kV bus fed by transformers of `mva` and `pct` percent reactance, `n` in parallel. */
export const FEED = { kv: 11, mva: 20, pct: 10 };
export const faultKa = (n, reactor = 0, { kv, mva, pct } = FEED) => (n * mva) / (Math.sqrt(3) * kv * ((pct + reactor) / 100));
/** Volts lost across one feed at full load and 0.8 power factor, in percent. */
export const drop = (reactor, { pct } = FEED) => (pct + reactor) * 0.6;
