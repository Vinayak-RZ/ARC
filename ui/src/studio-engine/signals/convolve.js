/** Convolution for the Signals Studio: exact for sequences, numeric for continuous time. */
import { linspace, support } from "./library.js";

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
  const want = Math.min(xs.width, hs.width) / 200;
  const n = Math.round(Math.min(20001, Math.max(3001, (tb - ta) / want + 1)));
  return { view, taus: linspace(ta, tb, n), ts: linspace(view[0], view[1], 401), coarse: (tb - ta) / (n - 1) > want * 10 };
}
