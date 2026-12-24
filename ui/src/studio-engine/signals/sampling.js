/**
 * Sampling a typed x(t) or a sum of tones (#94); compute.py typed_sampling / tones_sampling is the twin.
 */
import { exprExtent } from "./expr.js";
import { aliasOf, essentialBandwidth, numericTransform, reconstruct, sample } from "./fourier.js";
import { linspace } from "./library.js";
import { bandwidthOf } from "./sdomain.js";
import { typedFn } from "./laplace.js";

export const MAX_SAMPLES = 4000;
const TWO_PI = 2 * Math.PI;

function trapz(xs, ys) {
  let s = 0;
  for (let i = 1; i < xs.length; i += 1) s += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1]);
  return s;
}

/** x after an ideal low-pass at fc, from its spectrum X (returns [re, im]): ∫_{−fc}^{fc} X(f)e^(j2πft) df. */
export function lowpassed(X, fc, n = 801) {
  const fg = linspace(-fc, fc, n);
  const df = fg[1] - fg[0];
  const w = fg.map((f, i) => {
    const [re, im] = X(f);
    const k = (i === 0 || i === n - 1 ? 0.5 : 1) * df;
    return [re * k, im * k];
  });
  return (t) => {
    let s = 0;
    for (let i = 0; i < n; i += 1) {
      const a = TWO_PI * fg[i] * t;
      s += w[i][0] * Math.cos(a) - w[i][1] * Math.sin(a);
    }
    return s;
  };
}

/** Band edge (exact from the formula, or the 99 % energy bandwidth), samples, reconstruction, error. */
export function typedSampling({ expr = "exp(-abs(t))", fs, recon = "ideal", anti_alias: antiAlias = false }) {
  const x = typedFn(expr);
  const {
    extent: [lo, hi],
    endless,
  } = exprExtent(expr);
  const L = hi - lo;
  if (fs * L > MAX_SAMPLES) return { error: `fₛ = ${fs} Hz over a ${L.toFixed(3)} s window is more than ${MAX_SAMPLES} samples; lower fₛ.` };
  const bw = bandwidthOf(expr);
  const tt = linspace(lo, hi, 2001);
  const energy = trapz(tt, tt.map((t) => x(t) ** 2));
  const X = numericTransform(x, lo, hi, 2001);
  const fe = linspace(0, 200 / L, 1001);
  const b99 = essentialBandwidth(fe, fe.map((f) => Math.hypot(...X(f))), energy, 0.99);
  const band = bw.limited ? bw.B : b99;
  const sampled = antiAlias && !(bw.limited && band <= fs / 2) ? lowpassed(X, Math.min(fs / 2, 500 / L)) : x;
  const pad = Math.max(0, Math.min(L / 2, (MAX_SAMPLES / fs - L) / 2));
  const { ts: tn, xs } = sample(sampled, fs, lo - pad, hi + pad);
  const ts = linspace(lo, hi, 801);
  const rebuilt = ts.map((t) => reconstruct(recon, tn, xs, fs, t));
  const xo = ts.map(x);
  let err = 0;
  for (let i = 0; i < ts.length; i += 1) err = Math.max(err, Math.abs(rebuilt[i] - xo[i]));
  return { x, X, lo, hi, endless, bw, b99, band, tn, xs, ts, xo, rebuilt, err };
}

export const tonesSum = (tones) => (t) => tones.reduce((s, { f, amp }) => s + amp * Math.cos(TWO_PI * f * t), 0);

export function tonesSampling({ tones, fs, recon = "ideal", anti_alias: antiAlias = false }) {
  const kept = tones.filter(({ f }) => !(antiAlias && f >= fs / 2));
  const aliases = tones.map(({ f }) => aliasOf(f, fs).aliasHz);
  const fMax = Math.max(...tones.map(({ f }) => f));
  const slowest = Math.min(...tones.map(({ f }, i) => Math.min(f, aliases[i] > 1e-6 ? aliases[i] : f)));
  const T = Math.min(4, Math.max(0.5, 3 / slowest));
  const ts = linspace(0, T, 1201);
  const xo = ts.map(tonesSum(tones));
  let rebuilt;
  if (recon === "ideal") {
    const ideal = tonesSum(kept.map(({ f, amp }) => ({ f: aliasOf(f, fs).aliasHz, amp })));
    rebuilt = ts.map(ideal);
  } else {
    const { ts: tn, xs } = sample(tonesSum(kept), fs, -1 / fs, T);
    rebuilt = ts.map((t) => reconstruct(recon, tn, xs, fs, t));
  }
  const { ts: tn, xs } = sample(tonesSum(kept), fs, 0, T);
  let err = 0;
  for (let i = 0; i < ts.length; i += 1) err = Math.max(err, Math.abs(rebuilt[i] - xo[i]));
  return { tones, kept, aliases, fMax, T, ts, xo, rebuilt, tn, xs, err };
}
