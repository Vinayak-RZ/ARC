/**
 * Ideal and practical filters (Module 4): the ideal low-pass h(t) = 2W sinc(2W(t − t_d)) starts
 * before t = 0, so it can't be built. Cutting h to a window of length L and delaying it by L/2
 * makes it causal, at the price of ripple in |H(f)|.
 */
import { sinc } from "./library.js";

const TWO_PI = 2 * Math.PI;

/** Ideal |H(f)| (1 in the passband, 0 outside). */
export function idealGain(type, W, f0, f) {
  const a = Math.abs(f);
  if (type === "lowpass") return a < W ? 1 : 0;
  if (type === "highpass") return a > W ? 1 : 0;
  return Math.abs(a - f0) < W ? 1 : 0;
}

/** The continuous part of the ideal h(t) (high-pass adds δ(t − t_d), drawn separately). */
export function idealImpulse(type, W, f0, td) {
  if (type === "lowpass") return (t) => 2 * W * sinc(2 * W * (t - td));
  if (type === "highpass") return (t) => -2 * W * sinc(2 * W * (t - td));
  return (t) => 4 * W * sinc(2 * W * (t - td)) * Math.cos(TWO_PI * f0 * (t - td));
}

/** Window over |t − t_d| ≤ L/2: rectangular (plain truncation) or Hamming (smoother, less ripple). */
export function taperAt(taper, L, td, t) {
  const u = (t - td) / L;
  if (Math.abs(u) > 0.5) return 0;
  return taper === "hamming" ? 0.54 + 0.46 * Math.cos(TWO_PI * u) : 1;
}

/**
 * Practical filter: h(t)·window, and its H(f) by the trapezoid rule.
 * Returns { ts, h, H: (f) => [re, im] }; for a high-pass, H includes the δ term e^(−j2πf t_d).
 */
export function practicalFilter({ type, W, f0, td, L, taper }) {
  const hi = W + (type === "bandpass" ? f0 : 0);
  const n = Math.round(Math.min(4001, Math.max(801, L * hi * 40 + 1)));
  const ideal = idealImpulse(type, W, f0, td);
  const ts = [];
  const h = [];
  for (let i = 0; i < n; i += 1) {
    const t = td - L / 2 + (i * L) / (n - 1);
    ts.push(t);
    h.push(ideal(t) * taperAt(taper, L, td, t));
  }
  const dt = L / (n - 1);
  const H = (f) => {
    let re = 0;
    let im = 0;
    const w = -TWO_PI * f;
    for (let i = 0; i < n; i += 1) {
      const k = i === 0 || i === n - 1 ? 0.5 : 1;
      re += k * h[i] * Math.cos(w * ts[i]);
      im += k * h[i] * Math.sin(w * ts[i]);
    }
    re *= dt;
    im *= dt;
    if (type === "highpass") {
      re += Math.cos(w * td);
      im += Math.sin(w * td);
    }
    return [re, im];
  };
  return { ts, h, H };
}
