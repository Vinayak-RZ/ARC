/**
 * One LTI story (the LTI system view): an input, a system (h(t), H(s) or a difference equation),
 * and the output in time (convolution) and frequency (X·H). Same grids as lti_ct_model /
 * lti_dt_model in src/electrical_engineer/signals_studio/compute.py; parity proves they agree.
 */
import { Endless, dtft, pieces, transform, whyCut } from "./exact.js";
import { exprExtent, exprFn, exprReach } from "./expr.js";
import { impulseAt, stability } from "./laplace.js";
import { dcGainZ, freqS, freqZ, lfilter, radius, roots, sSystemFromText, zSystemFromText } from "./zdomain.js";

const STEPS = [1000, 500, 200, 100, 50, 20, 10, 5];
export const LTI_N0 = -5;

/** A typed signal as a function that reads 0 where it is undefined. */
export function typedFn(text, variable = "t") {
  const { fn } = exprFn(text, variable);
  return fn ? (x) => (Number.isFinite(fn(x)) ? fn(x) : 0) : () => 0;
}

export const UNSTABLE_Y = "The system is unstable, so y(t) grows without limit and has no Fourier transform.";
export const DT_PAST = "x[n] was already on before n = −5, where the studio starts it, so its past is missing here. Multiply it by u(n) to start it at 0.";

/** X(jω) of a typed signal as a function of ω: closed form when the formula allows it, else a sum over
 *  the whole of a signal that ends. Throws Endless with the reason when there is no finite answer. */
export function signalFt(text, name) {
  const ps = pieces(text);
  if (ps) return (w) => transform(ps, w, name);
  const r = exprReach(text);
  if (r.left || r.right) {
    return () => {
      throw new Endless(whyCut(name));
    };
  }
  const m = STEPS.find((s) => (r.hi - r.lo) * s <= 6000) ?? STEPS[STEPS.length - 1];
  const f = typedFn(text);
  const k0 = Math.floor(r.lo * m);
  const vals = Array.from({ length: Math.ceil(r.hi * m) - k0 + 1 }, (_, i) => f((k0 + i) / m));
  return (w) => ftNodes(vals, k0, m, w);
}

/**
 * Continuous model: x and h on the node grid t = k/m, ready for y = x * h. [q0, q1]/m is what is
 * drawn and stretches to hold the cursor p.t; the grids reach as far as y needs anywhere on it, so a
 * signal that never ends is not cut short. `why` is set when no grid can. Same as lti_ct_model.
 */
export function ltiCtModel(p) {
  const x = typedFn(p.x);
  const [xa, xb] = exprExtent(p.x).extent;
  const rx = exprReach(p.x);
  let ha;
  let hb;
  let h;
  let rh;
  let sys = null;
  let zeros = [];
  let poles = [];
  let direct = 0;
  let hEndless = false;
  let unstable = false;
  if (p.system === "h") {
    h = typedFn(p.h);
    const e = exprExtent(p.h);
    [ha, hb] = e.extent;
    hEndless = e.endless;
    rh = exprReach(p.h);
  } else {
    sys = sSystemFromText(p.hs);
    zeros = roots(sys.num);
    poles = roots(sys.den);
    const s = { zeros, poles, gain: sys.gain };
    direct = sys.num.length === sys.den.length ? sys.gain : 0;
    const decays = poles.map(([re]) => -re).filter((d) => d > 1e-6);
    const kind = stability(poles);
    unstable = kind === "unstable";
    ha = 0;
    hb = kind === "stable" ? Math.min(30, Math.max(1, 7 / Math.min(...decays))) : Math.min(30, 12 / Math.max(0.5, ...poles.map(([a, b]) => Math.hypot(a, b))));
    rh = { lo: 0, hi: hb, left: false, right: kind !== "stable" || 7 / Math.min(...decays) > 30 };
    h = (t) => (t === 0 ? 0.5 * impulseAt(s, t) : impulseAt(s, t));
  }
  const lo = Math.min(xa, xa + ha);
  let hi = Math.max(xb, xb + hb);
  if (unstable) hi = Math.min(hi, xa + 2 * hb); // it only grows: draw one h(t) window of it
  hi = Math.min(hi, lo + 40);
  hi = Math.max(hi, Math.min(p.t ?? 0, lo + 400));
  const why =
    (rx.left && rh.right) || (rx.right && rh.left)
      ? "x(t) and h(t) overlap over an endless stretch of the past, so y(t) can't be added up on any window."
      : "";
  const m = STEPS.find((s) => (hi - lo) * s <= 6000) ?? STEPS[STEPS.length - 1];
  // x is needed for τ from lo − (end of h) to hi − (start of h), and h likewise.
  const x0 = rx.left ? lo - rh.hi : Math.min(xa, rx.lo);
  const x1 = Math.max(hi, rh.left ? rx.hi : hi - ha);
  const h0 = rh.left ? lo - rx.hi : Math.min(ha, rh.lo);
  const h1 = Math.max(hi, rx.left ? rh.hi : hi - xa);
  const kx0 = Math.floor(x0 * m);
  const kx1 = Math.ceil(x1 * m);
  const kh0 = Math.floor(h0 * m);
  const kh1 = Math.ceil(h1 * m);
  const xk = Array.from({ length: kx1 - kx0 + 1 }, (_, i) => x((kx0 + i) / m));
  const hk = Array.from({ length: kh1 - kh0 + 1 }, (_, i) => h((kh0 + i) / m));
  const xFt = signalFt(p.x, "x(t)");
  const hFt = sys ? null : signalFt(p.h, "h(t)");
  return { m, kx0, kx1, kh0, kh1, xk, hk, q0: Math.floor(lo * m), q1: Math.ceil(hi * m), span: xb - xa, direct, sys, zeros, poles, hEndless, why, xFt, hFt };
}

/** y at node q (t = q/m): (1/m)·Σ x_k h_(q−k), plus the direct term of a biproper H(s). */
export function ltiY(md, q) {
  const { xk, hk, kx0, kh0, m } = md;
  let acc = 0;
  const lo = Math.max(0, q - kh0 - (hk.length - 1) - kx0);
  const hi = Math.min(xk.length - 1, q - kh0 - kx0);
  for (let i = lo; i <= hi; i += 1) acc += xk[i] * hk[q - kh0 - kx0 - i];
  let y = acc / m;
  const ix = q - kx0;
  if (md.direct && ix >= 0 && ix < xk.length) y += md.direct * xk[ix];
  return y;
}

function ftNodes(vals, k0, m, w) {
  let re = 0;
  let im = 0;
  for (let i = 0; i < vals.length; i += 1) {
    if (!vals[i]) continue;
    const t = (k0 + i) / m;
    re += vals[i] * Math.cos(w * t);
    im -= vals[i] * Math.sin(w * t);
  }
  return [re / m, im / m];
}

/** H(jω): the typed H(s) on the jω axis, or the transform of a typed h(t). */
export function ltiH(md, w) {
  if (!md.sys) return md.hFt(w);
  if (md.poles.some(([re, im]) => Math.hypot(re, w - im) < 1e-9)) throw new Endless("H(s) has a pole at exactly this frequency, so |H| is infinite here.");
  return freqS(md.sys.num, md.sys.den, w);
}

/** fn(), or NaNs where there is no finite answer (a gap in a plot). */
export function finite(fn) {
  try {
    return fn();
  } catch (e) {
    if (e instanceof Endless) return [NaN, NaN];
    throw e;
  }
}

/** X(jω) and H(jω) as [re, im], NaN where there is no finite value. */
export const ltiSpectra = (md, w) => ({ X: finite(() => md.xFt(w)), H: finite(() => ltiH(md, w)) });

/** X(e^jΩ) of the whole input, not only of the samples drawn. */
export function ltiDtX(md, omega) {
  if (md.past) throw new Endless(DT_PAST);
  return dtft(md.pieces, md.xfn, LTI_N0, md.n1, omega);
}

export function ltiDtH(md, omega) {
  if (md.poles.some(([re, im]) => Math.hypot(re - Math.cos(omega), im - Math.sin(omega)) < 1e-9)) {
    throw new Endless("H(z) has a pole at exactly this frequency, so |H| is infinite here.");
  }
  return freqZ(md.b, md.a, omega);
}

/**
 * |X|, |H| and |Y| = |X|·|H| rows: a finite value with its check, or a dash with the reason
 * (_spectrum_rows in compute.py).
 */
export function spectrumRows(labels, X, H, unstable, checks) {
  const got = [X, H].map((fn) => {
    try {
      return { v: Math.hypot(...fn()), why: "" };
    } catch (e) {
      if (e instanceof Endless) return { v: null, why: e.message };
      throw e;
    }
  });
  const both = got[0].v !== null && got[1].v !== null && !unstable;
  got.push({ v: both ? got[0].v * got[1].v : null, why: unstable ? UNSTABLE_Y : got[0].why || got[1].why });
  return got.map(({ v, why }, i) => ({ id: ["xw", "hw", "yw"][i], label: labels[i], ...(v !== null ? { value: v, ...checks[i] } : { value: NaN, text: "—", reason: why }) }));
}

/** Discrete model: x[n] from n = −5, y = lfilter, h = impulse response, poles of H(z). */
export function ltiDtModel(p) {
  const sys = zSystemFromText("diff", p.diff_eq);
  const ns = Array.from({ length: p.n1 - LTI_N0 + 1 }, (_, i) => LTI_N0 + i);
  const g = typedFn(p.xn, "n");
  const x = ns.map(g);
  let past = false;
  for (let n = LTI_N0 - 100; n < LTI_N0; n += 1) past ||= g(n) !== 0;
  const poles = roots(sys.den);
  return {
    ...sys,
    ns,
    x,
    y: lfilter(sys.b, sys.a, x),
    h: lfilter(sys.b, sys.a, ns.map((n) => (n === 0 ? 1 : 0))),
    poles,
    rmax: radius(poles),
    dc: dcGainZ(sys.b, sys.a),
    past,
    xfn: g,
    pieces: pieces(p.xn, "n"),
    n1: p.n1,
  };
}

/** Σ x[n] e^(−jΩn) as [re, im]. */
export function dtftAt(ns, xs, omega) {
  let re = 0;
  let im = 0;
  for (let i = 0; i < ns.length; i += 1) {
    re += xs[i] * Math.cos(omega * ns[i]);
    im -= xs[i] * Math.sin(omega * ns[i]);
  }
  return [re, im];
}

export const stabZ = (rmax) => (rmax < 1 - 1e-9 ? "stable" : rmax <= 1 + 1e-9 ? "marginal" : "unstable");
