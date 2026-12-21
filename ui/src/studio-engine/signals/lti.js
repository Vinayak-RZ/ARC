/**
 * One LTI story (the LTI system view): an input, a system (h(t), H(s) or a difference equation),
 * and the output in time (convolution) and frequency (X·H). Same grids as lti_ct_model /
 * lti_dt_model in src/electrical_engineer/signals_studio/compute.py; parity proves they agree.
 */
import { exprExtent, exprFn } from "./expr.js";
import { impulseAt, stability } from "./laplace.js";
import { dcGainZ, freqS, lfilter, radius, roots, sSystemFromText, zSystemFromText } from "./zdomain.js";

const STEPS = [1000, 500, 200, 100, 50, 20, 10, 5];
export const LTI_N0 = -5;

/** A typed signal as a function that reads 0 where it is undefined. */
export function typedFn(text, variable = "t") {
  const { fn } = exprFn(text, variable);
  return fn ? (x) => (Number.isFinite(fn(x)) ? fn(x) : 0) : () => 0;
}

/** Continuous model: x and h on the node grid t = k/m, ready for y = x * h. */
export function ltiCtModel(p) {
  const x = typedFn(p.x);
  const [xa, xb] = exprExtent(p.x).extent;
  let ha;
  let hb;
  let h;
  let sys = null;
  let zeros = [];
  let poles = [];
  let direct = 0;
  let hEndless = false;
  if (p.system === "h") {
    h = typedFn(p.h);
    const e = exprExtent(p.h);
    [ha, hb] = e.extent;
    hEndless = e.endless;
  } else {
    sys = sSystemFromText(p.hs);
    zeros = roots(sys.num);
    poles = roots(sys.den);
    const s = { zeros, poles, gain: sys.gain };
    direct = sys.num.length === sys.den.length ? sys.gain : 0;
    const decays = poles.map(([re]) => -re).filter((d) => d > 1e-6);
    ha = 0;
    hb = stability(poles) === "stable" ? Math.min(30, Math.max(1, 7 / Math.min(...decays))) : Math.min(30, 12 / Math.max(0.5, ...poles.map(([a, b]) => Math.hypot(a, b))));
    h = (t) => (t === 0 ? 0.5 * impulseAt(s, t) : impulseAt(s, t));
  }
  const lo = Math.min(xa, xa + ha);
  const hi = Math.min(Math.max(xb, xb + hb), lo + 40);
  const m = STEPS.find((s) => (hi - lo) * s <= 6000) ?? STEPS[STEPS.length - 1];
  const kx0 = Math.floor(xa * m);
  const kx1 = Math.ceil(xb * m);
  const kh0 = Math.floor(ha * m);
  const kh1 = Math.ceil(hb * m);
  const xk = Array.from({ length: kx1 - kx0 + 1 }, (_, i) => x((kx0 + i) / m));
  const hk = Array.from({ length: kh1 - kh0 + 1 }, (_, i) => h((kh0 + i) / m));
  return { m, kx0, kx1, kh0, kh1, xk, hk, q0: Math.floor(lo * m), q1: Math.ceil(hi * m), direct, sys, zeros, poles, hEndless };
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

/** X(jω) and H(jω) as [re, im] (H exact for a typed H(s)). */
export function ltiSpectra(md, w) {
  const X = ftNodes(md.xk, md.kx0, md.m, w);
  const H = md.sys ? freqS(md.sys.num, md.sys.den, w) : ftNodes(md.hk, md.kh0, md.m, w);
  return { X, H };
}

/** Discrete model: x[n] from n = −5, y = lfilter, h = impulse response, poles of H(z). */
export function ltiDtModel(p) {
  const sys = zSystemFromText("diff", p.diff_eq);
  const ns = Array.from({ length: p.n1 - LTI_N0 + 1 }, (_, i) => LTI_N0 + i);
  const g = typedFn(p.xn, "n");
  const x = ns.map(g);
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
