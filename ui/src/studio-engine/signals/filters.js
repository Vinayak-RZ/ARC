/**
 * Ideal and practical filters (Module 4): the ideal low-pass h(t) = 2W sinc(2W(t − t_d)) starts
 * before t = 0, so it can't be built. Cutting h to a window of length L and delaying it by L/2
 * makes it causal, at the price of ripple in |H(f)|.
 */
import { Endless, filterOutput, forever, pieces, whyCut } from "./exact.js";
import { exprExtent, exprReach } from "./expr.js";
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

// ---------------------------------------------------------------------------------------------
// Typed input through the filter, and practical analog filters (Butterworth, Chebyshev I, RC, RLC).
// Same maths as compute.py (ideal_output, analog_design, analog_output); parity.json proves it.
// ---------------------------------------------------------------------------------------------

/** y = x * ĥ for the windowed ideal filter, both sampled on one Δt (trapezoid in τ). High-pass adds x(t − t_d). */
export function idealOutput({ type, W, f0, td, L, taper }, x, extent) {
  const hi = W + (type === "bandpass" ? f0 : 0);
  const n = Math.round(Math.min(4001, Math.max(801, L * hi * 40 + 1)));
  const [xa, xb] = extent;
  const dt = Math.min(L, Math.max(L / (n - 1), (xb - xa) / 3000));
  const m = Math.floor(L / dt + 1e-9) + 1;
  const ideal = idealImpulse(type, W, f0, td);
  const wts = new Array(m);
  let tau0 = 0;
  for (let i = 0; i < m; i += 1) {
    const tau = td - L / 2 + i * dt;
    if (i === 0) tau0 = tau;
    wts[i] = ideal(tau) * taperAt(taper, L, td, tau) * (i === 0 || i === m - 1 ? 0.5 : 1) * dt;
  }
  const nx = Math.floor((xb - xa) / dt + 1e-9) + 1;
  const tx = new Array(nx);
  const xs = new Array(nx);
  for (let j = 0; j < nx; j += 1) {
    tx[j] = xa + j * dt;
    xs[j] = x(tx[j]);
  }
  const ny = nx + m - 1;
  const y = new Array(ny).fill(0);
  for (let j = 0; j < nx; j += 1) {
    const v = xs[j];
    if (!v) continue;
    for (let i = 0; i < m; i += 1) y[i + j] += v * wts[i];
  }
  const ty = new Array(ny);
  for (let k = 0; k < ny; k += 1) {
    ty[k] = tx[0] + tau0 + k * dt;
    if (type === "highpass") y[k] += x(ty[k] - td);
  }
  return { tx, x: xs, ty, y };
}

// Complex numbers as [re, im].
const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cd = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const cs = (a, b) => [a[0] - b[0], a[1] - b[1]];
const ca = (a, b) => [a[0] + b[0], a[1] + b[1]];
const cprod = (vals) => vals.reduce((acc, v) => cm(acc, v), [1, 0]);

/** Principal square root, spelled out as in compute.csqrt. */
export function csqrt([re, im]) {
  const r = Math.hypot(re, im);
  const a = Math.sqrt(Math.max(0, (r + re) / 2));
  const b = Math.sqrt(Math.max(0, (r - re) / 2));
  return [a, im < 0 ? -b : b];
}

/** Low-pass prototype poles for a 1 rad/s cutoff, and the gain that sets |H(0)|. */
export function protoPoles(design, N, rippleDb) {
  if (design === "butterworth") {
    const ps = [];
    for (let k = 1; k <= N; k += 1) {
      const a = (Math.PI * (2 * k + N - 1)) / (2 * N);
      ps.push([Math.cos(a), Math.sin(a)]);
    }
    return { poles: ps, k0: 1 };
  }
  const eps = Math.sqrt(10 ** (rippleDb / 10) - 1);
  const mu = Math.asinh(1 / eps) / N;
  const ps = [];
  for (let k = 1; k <= N; k += 1) {
    const th = (Math.PI * (2 * k - 1)) / (2 * N);
    ps.push([-Math.sinh(mu) * Math.sin(th), Math.cosh(mu) * Math.cos(th)]);
  }
  let k0 = cprod(ps.map(([a, b]) => [-a, -b]))[0];
  if (N % 2 === 0) k0 /= Math.sqrt(1 + eps * eps);
  return { poles: ps, k0 };
}

export const FILTER_DESIGNS = ["ideal", "butterworth", "chebyshev1", "rc", "rlc"];

/** H(s) = k·Π(s − z)/Π(s − p) and the frequency its |H| readout uses (analog_design in compute.py). */
export function analogDesign(p) {
  const { design, type: kind } = p;
  const W = Number(p.W);
  const f0 = Number(p.f0);
  if (design === "butterworth" || design === "chebyshev1") {
    const N = p.order;
    const { poles: proto, k0 } = protoPoles(design, N, p.ripple_db);
    if (kind === "lowpass") {
      const wc = TWO_PI * W;
      return { zeros: [], poles: proto.map((q) => cm(q, [wc, 0])), gain: k0 * wc ** N, fRef: W };
    }
    if (kind === "highpass") {
      const wc = TWO_PI * W;
      const zeros = Array.from({ length: N }, () => [0, 0]);
      return { zeros, poles: proto.map((q) => cd([wc, 0], q)), gain: k0 / cprod(proto.map(([a, b]) => [-a, -b]))[0], fRef: W };
    }
    if (!(W < f0)) throw new Error(`band-pass edges are f0 ± W, so W (${W}) must be below f0 (${f0})`);
    const w1 = TWO_PI * (f0 - W);
    const w2 = TWO_PI * (f0 + W);
    const w0sq = w1 * w2;
    const bw = w2 - w1;
    const poles = [];
    for (const q of proto) {
      const a = [q[0] * (bw / 2), q[1] * (bw / 2)];
      const d = csqrt(cs(cm(a, a), [w0sq, 0]));
      poles.push(ca(a, d), cs(a, d));
    }
    return { zeros: Array.from({ length: N }, () => [0, 0]), poles, gain: k0 * bw ** N, fRef: f0 + W };
  }
  if (design === "rc") {
    if (kind === "bandpass") throw new Error("a first-order RC has no band-pass; use rlc");
    const wc = p.by === "fc" ? TWO_PI * W : 1 / (p.R_ohm * p.C_farad);
    return { zeros: kind === "lowpass" ? [] : [[0, 0]], poles: [[-wc, 0]], gain: kind === "lowpass" ? wc : 1, fRef: wc / TWO_PI };
  }
  let w0;
  let Q;
  if (p.by === "fc") {
    w0 = TWO_PI * (kind === "bandpass" ? f0 : W);
    Q = p.Q;
  } else {
    w0 = 1 / Math.sqrt(p.L_henry * p.C_farad);
    Q = Math.sqrt(p.L_henry / p.C_farad) / p.R_ohm;
  }
  const a = w0 / Q;
  const disc = (a * a) / 4 - w0 * w0;
  let poles;
  if (disc >= 0) {
    const r = Math.sqrt(disc);
    poles = [[-a / 2 + r, 0], [-a / 2 - r, 0]];
  } else {
    const r = Math.sqrt(-disc);
    poles = [[-a / 2, r], [-a / 2, -r]];
  }
  const zg = { lowpass: [[], w0 * w0], highpass: [[[0, 0], [0, 0]], 1], bandpass: [[[0, 0]], a] }[kind];
  return { zeros: zg[0], poles, gain: zg[1], fRef: w0 / TWO_PI, w0, Q };
}

/** H(j2πf) as [re, im]. */
export function zpkAt({ zeros, poles, gain }, f) {
  const s = [0, TWO_PI * f];
  let num = [gain, 0];
  for (const z of zeros) num = cm(num, cs(s, z));
  let den = [1, 0];
  for (const q of poles) den = cm(den, cs(s, q));
  return cd(num, den);
}

/** Group delay τ = −dφ/dω = Σ_p Re 1/(jω − p) − Σ_z Re 1/(jω − z); zeros at s = 0 add no delay. */
export function groupDelay({ zeros, poles }, f) {
  const w = TWO_PI * f;
  let tau = 0;
  for (const [re, im] of poles) tau += -re / (re * re + (w - im) ** 2);
  for (const [re, im] of zeros) if (re !== 0 || im !== 0) tau -= -re / (re * re + (w - im) ** 2);
  return tau;
}

function distinct(poles) {
  const out = [];
  for (const q0 of poles) {
    let q = q0;
    let k = 0;
    const big = Math.max(1, Math.hypot(q0[0], q0[1]));
    while (out.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1e-9 * big)) {
      k += 1;
      q = [q0[0] + k * 1e-6 * big, q0[1]];
    }
    out.push(q);
  }
  return out;
}

/** H(s) = d + Σ r_i/(s − p_i); a repeated pole is split by 1e-6 relative. */
export function modal({ zeros, poles, gain }) {
  const ps = distinct(poles);
  const rs = ps.map((q, i) => {
    const num = cm([gain, 0], cprod(zeros.map((z) => cs(q, z))));
    const den = cprod(ps.filter((_, j) => j !== i).map((o) => cs(q, o)));
    return cd(num, den);
  });
  return { residues: rs, poles: ps, direct: zeros.length === poles.length ? gain : 0 };
}

/** h(t) without the direct term d·δ(t). */
export function analogImpulse(sys, t) {
  if (t < 0) return 0;
  const { residues: rs, poles } = modal(sys);
  let acc = 0;
  rs.forEach((r, i) => {
    const [pr, pi] = poles[i];
    const m = Math.exp(pr * t);
    acc += cm(r, [m * Math.cos(pi * t), m * Math.sin(pi * t)])[0];
  });
  return acc;
}

function foh(q, h) {
  const x = [q[0] * h, q[1] * h];
  const m = Math.exp(x[0]);
  const E = [m * Math.cos(x[1]), m * Math.sin(x[1])];
  if (Math.hypot(x[0], x[1]) < 1e-3) {
    const x2 = cm(x, x);
    const x3 = cm(x2, x);
    const I0 = [h * (1 + x[0] / 2 + x2[0] / 6 + x3[0] / 24), h * (x[1] / 2 + x2[1] / 6 + x3[1] / 24)];
    const I1 = [h * h * (0.5 + x[0] / 6 + x2[0] / 24 + x3[0] / 120), h * h * (x[1] / 6 + x2[1] / 24 + x3[1] / 120)];
    return { E, I0, I1 };
  }
  const em1 = [E[0] - 1, E[1]];
  return { E, I0: cd(em1, q), I1: cd(cs(em1, x), cm(q, q)) };
}

/** y = h * x on a uniform grid, exact for x drawn straight between samples, from rest at ts[0]. */
export function analogOutput(sys, ts, xs) {
  const n = xs.length;
  const dt = ts[1] - ts[0];
  const { residues: rs, poles, direct } = modal(sys);
  const y = xs.map((v) => direct * v);
  rs.forEach((r, i) => {
    const { E, I0, I1 } = foh(poles[i], dt);
    const c1 = [I1[0] / dt, I1[1] / dt];
    const c0 = cs(I0, c1);
    let s = [0, 0];
    for (let k = 1; k < n; k += 1) {
      const u = [c0[0] * xs[k - 1] + c1[0] * xs[k], c0[1] * xs[k - 1] + c1[1] * xs[k]];
      s = ca(cm(E, s), u);
      y[k] += r[0] * s[0] - r[1] * s[1];
    }
  });
  return y;
}

export const ANALOG_N = 4001;

/** Time grid for x and y: from before the input starts until the slowest pole has died out (capped). */
export function analogWindow(sys, extent) {
  const [xa, xb] = extent;
  const slow = Math.min(...sys.poles.map(([re]) => -re));
  const settle = Math.min(8 / slow, 3 * (xb - xa) + 10 / sys.fRef);
  let ta = Math.min(xa, 0);
  const tb = Math.max(xb, 0) + settle;
  ta -= 0.05 * (tb - ta);
  const step = (tb - ta) / (ANALOG_N - 1);
  return Array.from({ length: ANALOG_N }, (_, i) => ta + i * step);
}

/** Label of the |H| readout (gain_label in compute.py). */
export function gainLabel({ design, type }) {
  if (design === "rc") return "|H| at f_c";
  if (design === "rlc") return "|H| at f₀";
  if (type === "bandpass") return "|H| at the upper edge f₀ + W";
  return design === "chebyshev1" ? "|H| at the ripple edge W" : "|H| at the cutoff W";
}

export const ENERGY_ENDLESS = "This signal never ends, so its energy is infinite.";
export const PEAK_GROWS = "x(t) grows without limit and so does y(t): it has no largest value.";

/** The exact output for a typed input: { out } (exact.js), { why } when it has none, {} outside the library. */
export function exactOutput(sys, input) {
  const ps = pieces(input);
  if (!ps) return {};
  try {
    return { out: filterOutput(sys, ps) };
  } catch (e) {
    if (e instanceof Endless) return { why: e.message };
    throw e;
  }
}

/**
 * Peak and energy of y over all time, never of the part that fits the plot (_output_readouts in
 * compute.py). `check` holds the solver's parameters; null for the windowed ideal filter.
 */
export function outputReadouts({ y, ty, out, why }, input, check) {
  const label = { ypk: "Output peak |y|", ey: "Output energy ∫y² dt" };
  const row = (id, value, extra) => ({ id, label: label[id], value, ...extra });
  const dash = (id, reason) => row(id, NaN, { text: "—", reason });
  const peakOf = () => y.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (!check) {
    const r = exprReach(input);
    if (r.left || r.right) {
      const top = row("ypk", peakOf(), { reason: "x(t) never ends; this is the largest |y| in the part of it that is drawn. No solver checks it." });
      const ps = pieces(input);
      if (ps && (forever(ps[ps.length - 1].ms) || ps[0].ms.some((m) => m.a[0] < 1e-12))) return [top, row("ey", NaN, { text: "∞", reason: ENERGY_ENDLESS })];
      return [top, dash("ey", whyCut("x(t)"))];
    }
    const reason = "Trapezoid convolution of x(t) with the truncated h(t); no solver covers the windowed filter's output.";
    return [row("ypk", peakOf(), { reason }), row("ey", trapzSq(ty, y), { reason })];
  }
  if (why) return [dash("ypk", why), dash("ey", why)];
  let solver = { solver: "analog_filter_response", params: check, rel_tol: 1e-3 };
  if (!out) {
    if (exprExtent(input).endless) return [dash("ypk", whyCut("x(t)")), dash("ey", whyCut("x(t)"))];
    return [row("ypk", peakOf(), { ...solver, key: "y_peak" }), row("ey", trapzSq(ty, y), { ...solver, key: "y_energy" })];
  }
  if (!out.starts) solver = { reason: "Exact, from the formula. No solver checks it: x(t) was already on before t = 0." };
  let top;
  try {
    const peak = out.peak();
    top = Number.isFinite(peak) ? row("ypk", peak, { ...solver, key: "y_peak" }) : row("ypk", NaN, { text: "∞", reason: PEAK_GROWS });
  } catch (e) {
    if (!(e instanceof Endless)) throw e;
    top = dash("ypk", e.message);
  }
  const energy = out.energy();
  return [top, Number.isFinite(energy) ? row("ey", energy, { ...solver, key: "y_energy" }) : row("ey", NaN, { text: "∞", reason: ENERGY_ENDLESS })];
}

export function trapzSq(ts, ys) {
  let acc = 0;
  for (let i = 1; i < ts.length; i += 1) acc += 0.5 * (ys[i] * ys[i] + ys[i - 1] * ys[i - 1]) * (ts[i] - ts[i - 1]);
  return acc;
}
