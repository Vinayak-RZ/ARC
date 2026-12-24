/**
 * Reading typed formulas for the Laplace and Sampling views; the twin of
 * src/electrical_engineer/signals_studio/sdomain.py (parity.json checks the two agree).
 *
 * - parseAst: the typed-signal language of expr.js as a tree, so a formula can be read.
 * - parseH: a typed H(s), e.g. (s+1)/(s^2+2s+5) or 10/(s(s+2)) → num, den, poles, zeros, gain, roots.
 *   Implicit products bind tighter than "/" here, so 10/s(s+2) = 10/(s(s+2)).
 * - laplaceOf: a typed x(t) → X(s) for sums of t^k·e^(at), cos, sin, u(t), ramp(t), or why not.
 * - pfe / pfeAt: partial fractions with repeated poles, and the time function they give.
 * - bandwidthOf: the exact band edge of a band-limited formula, or why it has none.
 */
import { FUNCTION_NAMES } from "./expr.js";

const PI = Math.PI;
const MAX_DEGREE = 8;
const MAX_POWER = 6;
const MAX_TERMS = 32;

// --- complex numbers as [re, im] ---
const C = (re, im = 0) => [re, im];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const scale = (a, k) => [a[0] * k, a[1] * k];
const cabs = (a) => Math.hypot(a[0], a[1]);
const cexp = (a) => {
  const m = Math.exp(a[0]);
  return [m * Math.cos(a[1]), m * Math.sin(a[1])];
};

export class SDomainError extends Error {}
export class Unsupported extends Error {}
class NotBandLimited extends Error {}

// --- tree of the expression language (same grammar as expr.js) ---

function normalise(text) {
  return String(text)
    .replace(/π/g, "pi")
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .toLowerCase();
}

function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(src.slice(i));
    if (num) {
      out.push({ type: "num", value: Number(num[0]), at: i });
      i += num[0].length;
      continue;
    }
    const id = /^[a-z_][a-z0-9_]*/.exec(src.slice(i));
    if (id) {
      out.push({ type: "id", value: id[0], at: i });
      i += id[0].length;
      continue;
    }
    if ("+-*/^(),".includes(c)) {
      out.push({ type: c, at: i });
      i += 1;
      continue;
    }
    throw new SyntaxError(`can't read "${c}" at position ${i + 1}`);
  }
  return out;
}

/** Nodes: ["num", v], ["var"], ["call", name, arg], ["neg", a], [op, a, b] for + - * / ^. Throws SyntaxError. */
export function parseAst(text, variable = "t", { tight = false } = {}) {
  const src = normalise(text).trim();
  if (!src) throw new SyntaxError("type a formula");
  const funcs = new Set(variable === "n" ? FUNCTION_NAMES : FUNCTION_NAMES.filter((n) => n !== "delta" && n !== "d"));
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i]?.type;
  const fail = (m) => {
    throw new SyntaxError(m);
  };
  function atom() {
    const tk = toks[i];
    if (!tk) fail("the expression ends too early");
    if (tk.type === "num") {
      i += 1;
      return ["num", tk.value];
    }
    if (tk.type === "(") {
      i += 1;
      const inner = total();
      if (peek() !== ")") fail("a bracket ( is never closed");
      i += 1;
      return inner;
    }
    if (tk.type === "id") {
      i += 1;
      const name = tk.value;
      if (peek() === "(" && funcs.has(name)) {
        i += 1;
        const arg = total();
        if (peek() !== ")") fail(`${name}( is never closed`);
        i += 1;
        return ["call", name, arg];
      }
      if (name === variable) return ["var"];
      if (name === "pi") return ["num", PI];
      if (name === "e") return ["num", Math.E];
      fail(`unknown name "${name}"; use ${variable}, pi, e and numbers`);
    }
    return fail(`unexpected "${tk.type}" at position ${tk.at + 1}`);
  }
  function power() {
    const base = atom();
    if (peek() === "^") {
      i += 1;
      return ["^", base, unary()];
    }
    return base;
  }
  function unary() {
    if (peek() === "-") {
      i += 1;
      return ["neg", unary()];
    }
    if (peek() === "+") {
      i += 1;
      return unary();
    }
    return power();
  }
  const implicit = () => ["num", "id", "("].includes(peek());
  function chain() {
    let left = unary();
    while (tight && implicit()) left = ["*", left, power()];
    return left;
  }
  function product() {
    let left = chain();
    for (;;) {
      const k = peek();
      if (k === "*" || k === "/") {
        i += 1;
        left = [k, left, chain()];
      } else if (implicit()) left = ["*", left, power()];
      else return left;
    }
  }
  function total() {
    let left = product();
    while (peek() === "+" || peek() === "-") {
      const op = peek();
      i += 1;
      left = [op, left, product()];
    }
    return left;
  }
  const out = total();
  if (i < toks.length) fail(`unexpected "${toks[i].type === "id" || toks[i].type === "num" ? toks[i].value : toks[i].type}" at position ${toks[i].at + 1}`);
  return out;
}

const CONST_FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, log: Math.log, ln: Math.log, sqrt: Math.sqrt,
  abs: Math.abs, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
}; // prettier-ignore

/** Value of a subtree without the variable, else null. */
export function constOf(node) {
  const k = node[0];
  if (k === "num") return node[1];
  if (k === "var") return null;
  if (k === "neg") {
    const v = constOf(node[1]);
    return v === null ? null : -v;
  }
  if (k === "call") {
    const v = constOf(node[2]);
    const f = CONST_FUNCS[node[1]];
    if (v === null || !f) return null;
    const r = f(v);
    return Number.isFinite(r) ? r : null;
  }
  const a = constOf(node[1]);
  const b = constOf(node[2]);
  if (a === null || b === null) return null;
  const r = k === "+" ? a + b : k === "-" ? a - b : k === "*" ? a * b : k === "/" ? a / b : a ** b;
  return Number.isFinite(r) ? r : null;
}

// --- polynomials, lowest power first (rational H(s)) ---
const ptrim = (p) => {
  const out = [...p];
  while (out.length > 1 && out[out.length - 1] === 0) out.pop();
  return out;
};
const padd = (a, b, sign = 1) => ptrim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + sign * (b[i] ?? 0)));
const pmul = (a, b) => {
  const out = new Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
  return ptrim(out);
};

function rational(node) {
  const k = node[0];
  if (k === "num") return [[node[1]], [1]];
  if (k === "var") return [[0, 1], [1]];
  if (k === "neg") {
    const [n, d] = rational(node[1]);
    return [n.map((c) => -c), d];
  }
  if (k === "call") throw new SDomainError(`H(s) is a ratio of polynomials in s; ${node[1]}() isn't allowed`);
  if (k === "^") {
    let e = constOf(node[2]);
    if (e === null || !Number.isInteger(e) || Math.abs(e) > MAX_DEGREE) throw new SDomainError(`a power in H(s) must be a whole number from −${MAX_DEGREE} to ${MAX_DEGREE}`);
    let [n, d] = rational(node[1]);
    if (e < 0) [n, d, e] = [d, n, -e];
    let rn = [1];
    let rd = [1];
    for (let j = 0; j < e; j += 1) [rn, rd] = [pmul(rn, n), pmul(rd, d)];
    return [rn, rd];
  }
  const [an, ad] = rational(node[1]);
  const [bn, bd] = rational(node[2]);
  if (k === "*") return [pmul(an, bn), pmul(ad, bd)];
  if (k === "/") {
    if (bn.length === 1 && bn[0] === 0) throw new SDomainError("H(s) divides by zero");
    return [pmul(an, bd), pmul(ad, bn)];
  }
  return [padd(pmul(an, bd), pmul(bn, ad), k === "+" ? 1 : -1), pmul(ad, bd)];
}

/** Monic polynomial with these complex roots, highest power first, complex coefficients. */
export function cpoly(roots) {
  let c = [C(1)];
  for (const r of roots) {
    const next = [...c, C(0)];
    c.forEach((ci, i) => {
      next[i + 1] = sub(next[i + 1], mul(ci, r));
    });
    c = next;
  }
  return c;
}

/** Durand–Kerner on a real polynomial (highest first). */
function rawRoots(p) {
  const n = p.length - 1;
  const a = p.map((c) => c / p[0]);
  const R = 1 + Math.max(...a.slice(1).map(Math.abs));
  let z = Array.from({ length: n }, (_, k) => scale(cexp([0, (2 * PI * k) / n + 0.4]), R));
  const P = (s) => a.reduce((acc, c) => add(mul(acc, s), C(c)), C(0));
  for (let it = 0; it < 5000; it += 1) {
    let move = 0;
    z = z.map((zi, i) => {
      let d = C(1);
      z.forEach((zj, j) => {
        if (j !== i) d = mul(d, sub(zi, zj));
      });
      const step = div(P(zi), d);
      move = Math.max(move, cabs(step) / Math.max(1, cabs(zi)));
      return sub(zi, step);
    });
    if (move < 1e-15) break;
  }
  return z;
}

function tidyRoots(rs, tol) {
  const used = rs.map(() => false);
  const out = [];
  for (let i = 0; i < rs.length; i += 1) {
    if (used[i]) continue;
    const group = [i];
    used[i] = true;
    for (let k = 0; k < group.length; k += 1) {
      const r = rs[group[k]];
      rs.forEach((q, j) => {
        if (!used[j] && cabs(sub(q, r)) < tol * Math.max(1, cabs(r))) {
          used[j] = true;
          group.push(j);
        }
      });
    }
    const mean = scale(group.reduce((s, j) => add(s, rs[j]), C(0)), 1 / group.length);
    for (let k = 0; k < group.length; k += 1) out.push(mean);
  }
  const round = (v) => Math.round(v * 1e12) / 1e12 + 0;
  return out.map(([re, im]) => [round(re), Math.abs(im) < 1e-9 * Math.max(1, Math.hypot(re, im)) ? 0 : round(im)]);
}

/** Roots of a real polynomial (highest first); repeated roots merged while they rebuild it. */
export function polyRoots(high) {
  const p = [...high];
  while (p.length && p[0] === 0) p.shift();
  if (p.length < 2) return [];
  const raw = rawRoots(p);
  const distinct = (rs) => new Set(rs.map((r) => `${r[0]},${r[1]}`)).size;
  let best = polish(p, tidyRoots(raw, 1e-9));
  const big = Math.max(...p.map(Math.abs));
  for (const tol of [1e-3, 3e-3, 1e-2, 3e-2, 6e-2]) {
    const cand = polish(p, tidyRoots(raw, tol));
    const rebuilt = cpoly(cand).map((c) => c[0] * p[0]);
    const err = Math.max(...rebuilt.map((v, i) => Math.abs(v - p[i])));
    if (err <= 1e-7 * big && distinct(cand) <= distinct(best)) best = cand;
  }
  return best;
}

const deriv = (p) => p.slice(0, -1).map((c, i) => c * (p.length - 1 - i));

/**
 * Newton on P^(m−1), which has a simple root where P has one of multiplicity m: Durand–Kerner
 * converges only linearly to repeated roots, so this restores full precision.
 */
function polish(p, rs) {
  const out = [];
  const done = new Map();
  for (const r of rs) {
    const key = `${r[0]},${r[1]}`;
    if (!done.has(key)) {
      const m = rs.filter((q) => q[0] === r[0] && q[1] === r[1]).length;
      let q = p;
      for (let j = 1; j < m; j += 1) q = deriv(q);
      const dq = deriv(q);
      const val = (c, z) => c.reduce((acc, a) => add(mul(acc, z), C(a)), C(0));
      let z = [...r];
      for (let it = 0; it < 30 && dq.length; it += 1) {
        const d = val(dq, z);
        if (cabs(d) === 0) break;
        const step = div(val(q, z), d);
        z = sub(z, step);
        if (cabs(step) < 1e-16 * Math.max(1, cabs(z))) break;
      }
      done.set(key, cabs(sub(z, r)) < 1e-3 * Math.max(1, cabs(r)) ? z : r);
    }
    out.push(done.get(key));
  }
  return tidyRoots(out, 1e-12);
}

const studioRoots = (kind, rs) => rs.filter(([, im]) => im >= 0).map(([re, im]) => ({ kind, re, im }));

/** A typed H(s) → { num, den (highest first), gain, poles, zeros, roots (studio form) }. Throws SDomainError. */
export function parseH(text) {
  if (typeof text !== "string" || !text.trim()) throw new SDomainError("type H(s), e.g. (s+1)/(s^2+2s+5)");
  if (text.length > 200) throw new SDomainError("keep H(s) under 200 characters");
  let tree;
  try {
    tree = parseAst(text.replace(/\*\*/g, "^"), "s", { tight: true });
  } catch (e) {
    throw new SDomainError(e.message);
  }
  const [n, d] = rational(tree);
  if (n.length - 1 > MAX_DEGREE || d.length - 1 > MAX_DEGREE) throw new SDomainError(`H(s) can have degree at most ${MAX_DEGREE} above and below`);
  if (n.every((c) => c === 0)) throw new SDomainError("H(s) is zero everywhere");
  const num = [...ptrim(n)].reverse();
  const den = [...ptrim(d)].reverse();
  if (den.length < 2) throw new SDomainError("H(s) needs at least one pole: put s in the denominator, e.g. 1/(s+1)");
  const poles = polyRoots(den);
  const zeros = polyRoots(num);
  if (zeros.length > poles.length) throw new SDomainError(`H(s) has ${zeros.length} zeros but ${poles.length} poles; it needs no more zeros than poles`);
  return { num, den, gain: num[0] / den[0], poles, zeros, roots: [...studioRoots("zero", zeros), ...studioRoots("pole", poles)] };
}

// --- partial fractions (highest power first) ---

/** [[pole, multiplicity], …] in order of first appearance. */
export function cluster(poles, tol = 1e-6) {
  const groups = [];
  for (const p of poles) {
    const g = groups.find(([q]) => cabs(sub(q, p)) < tol * Math.max(1, cabs(q)));
    if (g) g[1] += 1;
    else groups.push([[p[0], p[1]], 1]);
  }
  return groups;
}

function taylor(poly, p, m) {
  let c = [...poly];
  const out = [];
  for (let k = 0; k < m; k += 1) {
    const q = [];
    let acc = C(0);
    for (const a of c) {
      acc = add(mul(acc, p), a);
      q.push(acc);
    }
    out.push(q.length ? q[q.length - 1] : C(0));
    c = q.length > 1 ? q.slice(0, -1) : [C(0)];
  }
  return out;
}

/** num(s)/Π(s − p) as Σ c/(s − p)^k + direct → { terms: [{ p, k, c }], direct }. Poles are [re, im]. */
export function pfe(num, poles) {
  const nn = [...num];
  while (nn.length > 1 && nn[0] === 0) nn.shift();
  if (nn.length - 1 > poles.length) throw new SDomainError("improper: more zeros than poles");
  let direct = 0;
  let ncx = nn.map((v) => C(v));
  if (nn.length - 1 === poles.length) {
    direct = nn[0];
    const full = cpoly(poles);
    ncx = ncx.map((a, i) => sub(a, scale(full[i], direct))).slice(1);
    if (!ncx.length) ncx = [C(0)];
  }
  const groups = cluster(poles);
  const terms = [];
  groups.forEach(([p, m], gi) => {
    const rest = [];
    groups.forEach(([q, mq], gj) => {
      if (gj !== gi) for (let j = 0; j < mq; j += 1) rest.push(q);
    });
    const N = taylor(ncx, p, m);
    const R = taylor(cpoly(rest), p, m);
    const qs = [];
    for (let k = 0; k < m; k += 1) {
      let v = N[k];
      for (let j = 1; j <= k; j += 1) v = sub(v, mul(R[j], qs[k - j]));
      qs.push(div(v, R[0]));
    }
    for (let k = 0; k < m; k += 1) terms.push({ p, k: m - k, c: qs[k] });
  });
  return { terms, direct };
}

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600, 6227020800, 87178291200, 1307674368000, 20922789888000];

/** Σ c·t^(k−1)/(k−1)!·e^(pt) at t ≥ 0 (0 before): the inverse transform without δ(t). */
export function pfeAt(terms, t) {
  if (t < 0) return 0;
  let acc = 0;
  for (const { p, k, c } of terms) acc += mul(c, cexp([p[0] * t, p[1] * t]))[0] * (t ** (k - 1) / FACT[k - 1]);
  return acc;
}

// --- x(t) → X(s): sums of c·t^n·e^(at) ---

function merge(ms) {
  const out = [];
  for (const m of ms) {
    const o = out.find((q) => q.n === m.n && cabs(sub(q.a, m.a)) < 1e-12);
    if (o) o.c = add(o.c, m.c);
    else out.push({ n: m.n, a: [...m.a], c: [...m.c] });
  }
  const kept = out.filter((m) => cabs(m.c) > 1e-14);
  if (kept.length > MAX_TERMS) throw new Unsupported("the formula expands to too many terms");
  return kept;
}

const mmul = (A, B) => merge(A.flatMap((x) => B.map((y) => ({ n: x.n + y.n, a: add(x.a, y.a), c: mul(x.c, y.c) }))));
const mode = (n, a, c) => ({ n, a, c });

export function linear(node) {
  let ms;
  try {
    ms = modes(node);
  } catch (e) {
    if (e instanceof Unsupported) return null;
    throw e;
  }
  let a = 0;
  let b = 0;
  for (const m of ms) {
    if (m.a[0] !== 0 || m.a[1] !== 0 || m.n > 1 || Math.abs(m.c[1]) > 1e-12) return null;
    if (m.n === 1) a += m.c[0];
    else b += m.c[0];
  }
  return [a, b];
}

const PAIRS = "u(t), e^(at), t^k, sin, cos, sinh, cosh and ramp(t)";
const f4 = (v) => Number(v.toPrecision(4)).toString();

export function modes(node) {
  const k = node[0];
  const cv = constOf(node);
  if (cv !== null) return merge([mode(0, C(0), C(cv))]);
  if (k === "var") return [mode(1, C(0), C(1))];
  if (k === "neg") return modes(node[1]).map((m) => mode(m.n, m.a, scale(m.c, -1)));
  if (k === "+" || k === "-") {
    const s = k === "+" ? 1 : -1;
    return merge([...modes(node[1]), ...modes(node[2]).map((m) => mode(m.n, m.a, scale(m.c, s)))]);
  }
  if (k === "*") return mmul(modes(node[1]), modes(node[2]));
  if (k === "/") {
    const d = constOf(node[2]);
    if (d === null || d === 0) throw new Unsupported("dividing by a function of t has no pair in the library");
    return modes(node[1]).map((m) => mode(m.n, m.a, scale(m.c, 1 / d)));
  }
  if (k === "^") {
    const base = constOf(node[1]);
    const ex = constOf(node[2]);
    if (base !== null) {
      const lin = linear(node[2]);
      if (lin === null || base <= 0) throw new Unsupported("a power with t in the exponent needs a positive base and a linear exponent");
      return [mode(0, C(lin[0] * Math.log(base)), C(base ** lin[1]))];
    }
    if (ex === null || !Number.isInteger(ex) || ex < 0 || ex > MAX_POWER) throw new Unsupported(`a power of t must be a whole number from 0 to ${MAX_POWER}`);
    let out = [mode(0, C(0), C(1))];
    const b = modes(node[1]);
    for (let j = 0; j < ex; j += 1) out = mmul(out, b);
    return out;
  }
  const name = node[1];
  const lin = linear(node[2]);
  if (["exp", "cos", "sin", "cosh", "sinh"].includes(name)) {
    if (lin === null) throw new Unsupported(`${name}() needs an argument a·t + b for a library pair`);
    const [a, b] = lin;
    if (name === "exp") return [mode(0, C(a), C(Math.exp(b)))];
    if (name === "cos" || name === "sin") {
      const e1 = cexp([0, b]);
      const e2 = cexp([0, -b]);
      if (name === "cos") return merge([mode(0, [0, a], scale(e1, 0.5)), mode(0, [0, -a], scale(e2, 0.5))]);
      // e1/(2j) = (e1·(−j))/2;  −e2/(2j) = e2·j/2
      return merge([mode(0, [0, a], scale(mul(e1, [0, -1]), 0.5)), mode(0, [0, -a], scale(mul(e2, [0, 1]), 0.5))]);
    }
    const s = name === "cosh" ? 1 : -1;
    return merge([mode(0, C(a), C(Math.exp(b) / 2)), mode(0, C(-a), C((s * Math.exp(-b)) / 2))]);
  }
  if (["u", "step", "ramp", "r"].includes(name)) {
    if (lin === null || !(lin[0] > 0)) throw new Unsupported(`${name}() needs an argument a·t + b with a > 0`);
    const [a, b] = lin;
    if (b < 0) throw new Unsupported(`${name}(t − ${f4(-b / a)}) is a delay: X(s) gets a factor e^(−${f4(-b / a)}s), which is not rational`);
    return name === "u" || name === "step" ? [mode(0, C(0), C(1))] : merge([mode(1, C(0), C(a)), mode(0, C(0), C(b))]);
  }
  throw new Unsupported(`${name}() is not in the library of Laplace pairs (${PAIRS})`);
}

/** One-sided X(s) of a typed x(t): { ok, num, den (real, highest first), poles } or { ok: false, reason }. */
export function laplaceOf(text) {
  let ms;
  try {
    ms = modes(parseAst(text, "t"));
  } catch (e) {
    if (e instanceof Unsupported || e instanceof SyntaxError) return { ok: false, reason: e.message };
    throw e;
  }
  const groups = [];
  for (const m of ms) {
    const g = groups.find(([a]) => cabs(sub(a, m.a)) < 1e-12);
    if (g) g[1] = Math.max(g[1], m.n + 1);
    else groups.push([m.a, m.n + 1]);
  }
  const order = groups.reduce((s, [, m]) => s + m, 0);
  if (order > MAX_DEGREE) return { ok: false, reason: `X(s) would have ${order} poles; the studio handles at most ${MAX_DEGREE}` };
  const poles = groups.flatMap(([a, m]) => Array.from({ length: m }, () => a));
  const den = cpoly(poles);
  const num = Array.from({ length: Math.max(1, den.length - 1) }, () => C(0));
  for (const m of ms) {
    const rest = groups.flatMap(([b, mb]) => Array.from({ length: mb - (cabs(sub(b, m.a)) < 1e-12 ? m.n + 1 : 0) }, () => b));
    const part = cpoly(rest);
    const kc = scale(m.c, FACT[m.n]);
    const off = num.length - part.length;
    part.forEach((v, i) => {
      num[off + i] = add(num[off + i], mul(kc, v));
    });
  }
  const numR = num.map((v) => (Math.abs(v[0]) > 1e-13 ? v[0] : 0));
  while (numR.length > 1 && numR[0] === 0) numR.shift();
  return { ok: true, num: numR, den: den.map((v) => v[0]), poles };
}

// --- text ---

export function polyText(c, v = "s") {
  const deg = c.length - 1;
  const parts = [];
  c.forEach((x, i) => {
    const k = deg - i;
    if (Math.abs(x) < 1e-12) return;
    const m = Math.abs(x);
    const coef = k > 0 && Math.abs(m - 1) < 1e-12 ? "" : f4(m);
    parts.push(`${x < 0 ? "− " : "+ "}${coef}${k === 0 ? "" : k === 1 ? v : `${v}^${k}`}`);
  });
  if (!parts.length) return "0";
  const s = parts.join(" ");
  return s.startsWith("+ ") ? s.slice(2) : `−${s.slice(2)}`;
}

const wrapSpace = (p) => (p.includes(" ") ? `(${p})` : p);

export function ratioText(num, den) {
  const n = polyText(num);
  const d = polyText(den);
  return d === "1" ? n : `${wrapSpace(n)}/${wrapSpace(d)}`;
}

const cfmt = (z) => `(${f4(z[0])}${z[1] >= 0 ? "+" : "−"}${f4(Math.abs(z[1]))}j)`;

/** Partial fractions, slowest pole first, conjugate pairs folded into (A s + B)/(s² + b s + c). */
export function pfeText(terms, direct) {
  const parts = [];
  if (Math.abs(direct) > 1e-12) parts.push([direct < 0, f4(Math.abs(direct))]);
  const sorted = [...terms].sort((x, y) => -x.p[0] + y.p[0] || -x.p[1] + y.p[1] || x.k - y.k);
  for (const { p, k, c } of sorted) {
    if (p[1] < -1e-12) continue;
    if (p[1] > 1e-12) {
      if (k === 1) {
        const A = 2 * c[0];
        const B = -2 * mul(c, [p[0], -p[1]])[0];
        parts.push([false, `${wrapSpace(polyText([A, B]))}/(${polyText([1, -2 * p[0], p[0] ** 2 + p[1] ** 2])})`]);
      } else parts.push([false, `2·Re[${cfmt(c)}/(s − ${cfmt(p)})^${k}]`]);
      continue;
    }
    if (cabs(c) < 1e-12) continue;
    const lin = polyText([1, -p[0]]);
    parts.push([c[0] < 0, `${f4(Math.abs(c[0]))}/${wrapSpace(lin)}${k > 1 ? `^${k}` : ""}`]);
  }
  if (!parts.length) return "0";
  return parts.reduce((s, [neg, body], i) => (i === 0 ? `${neg ? "−" : ""}${body}` : `${s}${neg ? " − " : " + "}${body}`), "");
}

// --- band edge of a formula ---

function bw(node) {
  const k = node[0];
  if (constOf(node) !== null) return 0;
  if (k === "var") throw new NotBandLimited("t on its own grows without bound");
  if (k === "neg") return bw(node[1]);
  if (k === "+" || k === "-") return Math.max(bw(node[1]), bw(node[2]));
  if (k === "*") return bw(node[1]) + bw(node[2]);
  if (k === "/") {
    if (constOf(node[2]) === null) throw new NotBandLimited("dividing by a function of t spreads the spectrum");
    return bw(node[1]);
  }
  if (k === "^") {
    const ex = constOf(node[2]);
    if (ex === null || !Number.isInteger(ex) || ex < 0) throw new NotBandLimited("an exponential in t is not band-limited");
    return ex * bw(node[1]);
  }
  const name = node[1];
  if (name === "cos" || name === "sin" || name === "sinc") {
    const lin = linear(node[2]);
    if (lin === null) throw new NotBandLimited(`${name}() of a non-linear argument is not band-limited`);
    return name === "sinc" ? Math.abs(lin[0]) / 2 : Math.abs(lin[0]) / (2 * PI);
  }
  throw new NotBandLimited(`${name}() has a spectrum that never ends`);
}

/** { limited: true, B } read from the formula, or { limited: false, reason }. */
export function bandwidthOf(text) {
  try {
    return { limited: true, B: bw(parseAst(text, "t")) };
  } catch (e) {
    if (e instanceof NotBandLimited || e instanceof SyntaxError) return { limited: false, reason: e.message };
    throw e;
  }
}
