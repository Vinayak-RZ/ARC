/**
 * Rational H(s) = gain · Π(s − z) / Π(s − p) for the s-plane view.
 * Roots are complex [re, im]; complex roots must come in conjugate pairs.
 */
import { cDiv, cMul, polyval } from "../math/complex.js";
import { laplaceOf, pfe, pfeAt } from "./sdomain.js";
import { exprFn } from "./expr.js";

const cSub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const cExp = ([re, im]) => {
  const m = Math.exp(re);
  return [m * Math.cos(im), m * Math.sin(im)];
};

/** Real polynomial coefficients, highest power first, from its roots. */
export function polyFromRoots(roots) {
  let c = [[1, 0]];
  for (const r of roots) {
    const next = c.map(() => [0, 0]).concat([[0, 0]]);
    c.forEach((ci, i) => {
      next[i] = [next[i][0] + ci[0], next[i][1] + ci[1]];
      const m = cMul(ci, r);
      next[i + 1] = [next[i + 1][0] - m[0], next[i + 1][1] - m[1]];
    });
    c = next;
  }
  return c.map(([re]) => (Math.abs(re) < 1e-12 ? 0 : re));
}

/** { num, den } coefficient lists, matching scipy.signal / solvers.signals.laplace_inverse_pf. */
export function toCoeffs({ zeros = [], poles = [], gain = 1 }) {
  return { num: polyFromRoots(zeros).map((v) => v * gain), den: polyFromRoots(poles) };
}

/** H evaluated at complex s. */
export function evalH({ zeros = [], poles = [], gain = 1 }, s) {
  const { num, den } = toCoeffs({ zeros, poles, gain });
  return cDiv(polyval(num, s), polyval(den, s));
}

/** |H(jω)| and phase in degrees, i.e. the Fourier transform on the jω axis. */
export function freqResp(sys, w) {
  const [re, im] = evalH(sys, [0, w]);
  return { mag: Math.hypot(re, im), phaseDeg: (Math.atan2(im, re) * 180) / Math.PI };
}

/**
 * Partial fractions for distinct poles: r_i = N(p_i) / Π_{j≠i}(p_i − p_j).
 * `direct` is the constant term when deg N = deg D (it becomes direct·δ(t)).
 */
export function residues({ zeros = [], poles = [], gain = 1 }) {
  if (zeros.length > poles.length) throw new Error("improper H(s): more zeros than poles");
  const ps = separate(poles);
  const res = ps.map((p, i) => {
    let n = [gain, 0];
    for (const z of zeros) n = cMul(n, cSub(p, z));
    let d = [1, 0];
    ps.forEach((q, j) => {
      if (j !== i) d = cMul(d, cSub(p, q));
    });
    return cDiv(n, d);
  });
  return { residues: res, poles: ps, direct: zeros.length === poles.length ? gain : 0 };
}

/** h(t) for t ≥ 0 without the δ(t) term: Σ r_i·e^(p_i t). */
export function impulseAt(sys, t) {
  if (t < 0) return 0;
  const { residues: rs, poles } = residues(sys);
  let acc = 0;
  rs.forEach((r, i) => {
    acc += cMul(r, cExp([poles[i][0] * t, poles[i][1] * t]))[0];
  });
  return acc;
}

/** Step response: the impulse response of H(s)/s, plus the direct term. */
export function stepAt(sys, t) {
  if (t < 0) return 0;
  const withIntegrator = { ...sys, poles: [...(sys.poles || []), [0, 0]] };
  return impulseAt(withIntegrator, t) + residues(withIntegrator).direct;
}

/** stable: all poles in the open left half-plane; unstable: any in the right; else marginal. */
export function stability(poles, eps = 1e-9) {
  if (poles.some(([re]) => re > eps)) return "unstable";
  if (poles.some(([re]) => re >= -eps)) return "marginal";
  return "stable";
}

/** Region of convergence as Re(s) bounds for a right-sided (causal) or left-sided signal. */
export function roc(poles, side = "causal") {
  if (!poles.length) return { from: -Infinity, to: Infinity };
  const res = poles.map(([re]) => re);
  return side === "causal" ? { from: Math.max(...res), to: Infinity } : { from: -Infinity, to: Math.min(...res) };
}

/**
 * ponytail: repeated poles are split by a tiny real offset so the distinct-pole formula still applies.
 * The offset moves the system itself by about 1e-6 relative. Use the repeated-pole residue formula if that ever matters.
 */
function separate(poles) {
  const out = [];
  for (const p of poles) {
    let q = p;
    let k = 0;
    while (out.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1e-9)) {
      k += 1;
      q = [p[0] + k * 1e-6 * Math.max(1, Math.hypot(p[0], p[1])), p[1]];
    }
    out.push(q);
  }
  return out;
}

// --- Typed inputs and responses (#94); compute.py response_system / convolve_at is the twin. ---

/** A typed x(t) as a function; undefined points count as 0, as on the server. */
export function typedFn(text) {
  const { fn } = exprFn(text, "t");
  if (!fn) return () => 0;
  return (t) => {
    const v = fn(t);
    return Number.isFinite(v) ? v : 0;
  };
}

const polymul = (a, b) => {
  const out = new Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
  return out;
};

/**
 * What the response needs for the chosen input: exact partial fractions of Y(s) = H(s)·X(s) when
 * X(s) is a library pair, else h(t)'s partial fractions for a numerical convolution with x(t).
 */
export function responseSystem({ input = "step", x = "exp(-t)*u(t)" }, num, poles) {
  if (input === "impulse") return { kind: "impulse", exact: true, ...pfe(num, poles), num, poles };
  if (input === "typed") {
    const X = laplaceOf(x);
    if (!X.ok) return { kind: "typed", exact: false, ...pfe(num, poles), X };
    const numY = polymul(num, X.num);
    const polesY = [...poles, ...X.poles];
    return { kind: "typed", exact: true, ...pfe(numY, polesY), num: numY, poles: polesY, X };
  }
  const polesY = [...poles, [0, 0]];
  return { kind: "step", exact: true, ...pfe(num, polesY), num, poles: polesY };
}

/** y(t) = ∫₀^t h(τ)·x(t − τ) dτ + D·x(t), trapezoid on n points. */
export function convolveAt(terms, direct, x, t, n = 4001) {
  if (t <= 0) return t === 0 ? direct * x(0) : 0;
  const dt = t / (n - 1);
  let s = 0;
  for (let i = 0; i < n; i += 1) {
    const tau = i * dt;
    const v = pfeAt(terms, tau) * x(t - tau);
    s += i === 0 || i === n - 1 ? v / 2 : v;
  }
  return s * dt + direct * x(t);
}

/** y on a uniform grid starting at t = 0 (trapezoid sums of h[j]·x[i − j]). */
export function convolveGrid(terms, direct, x, ts) {
  const h = ts.map((t) => pfeAt(terms, t));
  const xs = ts.map(x);
  const dt = ts.length > 1 ? ts[1] - ts[0] : 0;
  return ts.map((_, i) => {
    if (!i) return direct * xs[0];
    let s = 0;
    for (let j = 0; j <= i; j += 1) s += h[j] * xs[i - j] * (j === 0 || j === i ? 0.5 : 1);
    return s * dt + direct * xs[i];
  });
}
