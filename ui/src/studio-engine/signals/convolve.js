/** Convolution for the Signals Studio: exact for sequences, numeric for continuous time. */
import { featureScale, linspace, support } from "./library.js";
import { exprFn } from "./expr.js";

/** y[n] = Σ x[k] h[n−k]. Starts are the index of the first sample. */
export function convDT(x, h, xStart = 0, hStart = 0) {
  if (!x.length || !h.length) return { y: [], start: xStart + hStart };
  const y = new Array(x.length + h.length - 1).fill(0);
  for (let i = 0; i < x.length; i += 1) {
    for (let j = 0; j < h.length; j += 1) y[i + j] += x[i] * h[j];
  }
  return { y, start: xStart + hStart };
}

/**
 * Integrand of y(t) at one instant: x(τ)·h(t−τ) over a τ grid,
 * plus its trapezoid area. This is what the flip-and-slide view draws.
 */
export function overlapAt(x, h, t, taus) {
  const product = taus.map((tau) => x(tau) * h(t - tau));
  return { product, area: trapz(taus, product) };
}

/**
 * y(t) = ∫ x(τ) h(t−τ) dτ on `ts`, integrating over `taus`.
 * ponytail: O(N·M) trapezoid; fine for the ~400-point plots, use FFT convolution if a view needs far more.
 */
export function convCT(x, h, ts, taus) {
  const xs = taus.map(x);
  return ts.map((t) => {
    let acc = 0;
    let prev = xs[0] * h(t - taus[0]);
    for (let i = 1; i < taus.length; i += 1) {
      const cur = xs[i] * h(t - taus[i]);
      acc += 0.5 * (prev + cur) * (taus[i] - taus[i - 1]);
      prev = cur;
    }
    return acc;
  });
}

export function trapz(xs, ys) {
  let acc = 0;
  for (let i = 1; i < xs.length; i += 1) acc += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1]);
  return acc;
}

/**
 * Plot window and grids for x * h, for any widths and shifts.
 * view covers x and y = x * h (y lives on the sum of the two supports); taus also covers x's
 * support, since the integrand is zero outside it. The τ spacing aims at 1/200 of the narrower
 * signal, capped at 20 001 points; `coarse` says when the cap was hit.
 */
export function convGrids(xs, hs) {
  const [xa, xb] = support(xs.shape, xs);
  const [ha, hb] = support(hs.shape, hs);
  const lo = Math.min(xa, xa + ha);
  const hi = Math.max(xb, xb + hb);
  const pad = 0.1 * (hi - lo || 1);
  const view = [lo - pad, hi + pad];
  const ta = Math.min(view[0], xa);
  const tb = Math.max(view[1], xb);
  const want = Math.min(featureScale(xs), featureScale(hs)) / 200;
  // τ on k/m for a whole number m, so t = 0 and round values of t land exactly on grid points.
  // Jumps (u(t), rect edges) usually sit there, and with u(0) = ½ the trapezoid rule is exact across them.
  const m = Math.max(1, Math.ceil(Math.max(3000 / (tb - ta), Math.min(1 / want, 20000 / (tb - ta)))));
  const k0 = Math.floor(ta * m);
  const k1 = Math.ceil(tb * m);
  const taus = Array.from({ length: k1 - k0 + 1 }, (_, i) => (k0 + i) / m);
  return { view, taus, ts: linspace(view[0], view[1], 401), coarse: 1 / m > want * 10 };
}

/**
 * x[k] = g(k) for kLo ≤ k ≤ kHi from a formula in n, zeros trimmed from both ends
 * (formula_sequence in compute.py). Undefined points count as 0; all zeros gives [0] at kLo.
 */
export function sequenceFromFormula(expr, kLo, kHi) {
  const { fn, error } = exprFn(expr, "n");
  if (!fn) return { values: [0], start: kLo, error };
  const vals = [];
  for (let k = kLo; k <= kHi; k += 1) {
    const v = fn(k);
    vals.push(Number.isFinite(v) ? v : 0);
  }
  let a = 0;
  let b = vals.length - 1;
  while (a <= b && vals[a] === 0) a += 1;
  while (b >= a && vals[b] === 0) b -= 1;
  if (a > b) return { values: [0], start: kLo };
  return { values: vals.slice(a, b + 1), start: kLo + a };
}

/** Index window the discrete view draws: both sequences and y, plus two samples each side (dt_window). */
export function dtWindow(x, x0, h, h0, yLen) {
  const start = x0 + h0;
  const end = start + Math.max(0, yLen - 1);
  return [Math.min(x0, h0, start) - 2, Math.max(x0 + x.length, h0 + h.length, end) + 2];
}

/**
 * The exact part of y = x * h that impulses bring: Σ b·x(t − s) + Σ a·h(t − τ) for x's impulses
 * a·δ(t − τ) and h's b·δ(t − s) (x and h being the ordinary parts), and the impulses of y itself,
 * a·b at τ + s. Same as conv_impulse_terms in compute.py.
 */
export function impulseTerms(x, h, xi, hi) {
  const terms = (t) => {
    let acc = 0;
    for (const { t: s, w } of hi) acc += w * x(t - s);
    for (const { t: tau, w } of xi) acc += w * h(t - tau);
    return acc;
  };
  const out = [];
  for (const a of xi) for (const b of hi) out.push({ t: a.t + b.t, w: a.w * b.w });
  return { terms, impulses: out };
}
