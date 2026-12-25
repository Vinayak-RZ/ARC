/**
 * Typed systems for the Discrete and LTI views: rational H(z) or H(s), difference equations, roots.
 *
 * src/electrical_engineer/signals_studio/zdomain.py is the server twin: the same parser and
 * messages, the same polynomial arithmetic and the same Aberth root finder, so browser and server
 * agree to rounding. Complex numbers are [re, im].
 */

export const MAX_TEXT = 200;
export const MAX_ORDER = 12;
const MAX_POWER = 20;
const MAX_DELAY = 12;

class ZError extends Error {}

function normalise(text) {
  return String(text)
    .replace(/π/g, "pi")
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/⁻¹/g, "^-1")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .toLowerCase();
}

function tokens(src) {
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
      out.push(["num", Number(num[0]), i]);
      i += num[0].length;
      continue;
    }
    const id = /^[a-z_][a-z0-9_]*/.exec(src.slice(i));
    if (id) {
      out.push(["id", id[0], i]);
      i += id[0].length;
      continue;
    }
    if ("+-*/^()[]=".includes(c)) {
      out.push([c, null, i]);
      i += 1;
      continue;
    }
    throw new ZError(`can't read "${c}" at position ${i + 1}`);
  }
  return out;
}

function reader(toks, end) {
  let i = 0;
  const rd = {
    peek: () => (i < toks.length ? toks[i] : null),
    kind: () => (i < toks.length ? toks[i][0] : null),
    take: () => toks[i++],
    at: () => (i < toks.length ? toks[i][2] : end) + 1,
    expect(kind, what) {
      if (rd.kind() !== kind) throw new ZError(`expected ${what} at position ${rd.at()}`);
      return rd.take();
    },
    leftover() {
      const t = rd.peek();
      if (t) {
        const shown = t[0] === "num" || t[0] === "id" ? String(t[1]) : t[0];
        throw new ZError(`unexpected "${shown}" at position ${t[2] + 1}`);
      }
    },
  };
  return rd;
}

function source(text, empty) {
  if (typeof text !== "string") throw new ZError(empty);
  const src = normalise(text).trim();
  if (!src) throw new ZError(empty);
  if (src.length > MAX_TEXT) throw new ZError(`keep it under ${MAX_TEXT} characters`);
  return src;
}

// --- Polynomials (lowest power first) ---

function clean(p) {
  const big = Math.max(0, ...p.map(Math.abs));
  const out = p.map((c) => (Math.abs(c) <= 1e-13 * big ? 0 : c));
  while (out.length > 1 && out[out.length - 1] === 0) out.pop();
  return out.length ? out : [0];
}

function padd(a, b) {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (i < a.length ? a[i] : 0) + (i < b.length ? b[i] : 0));
}

function pmul(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  a.forEach((ai, i) => b.forEach((bj, j) => (out[i + j] += ai * bj)));
  return out;
}

const isZero = (p) => p.every((c) => c === 0);
const same = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);

function norm([n, d]) {
  let num = clean(n);
  let den = clean(d);
  while (num.length > 1 && den.length > 1 && num[0] === 0 && den[0] === 0) {
    num = num.slice(1);
    den = den.slice(1);
  }
  if (num.length > 2 * MAX_POWER + 1 || den.length > 2 * MAX_POWER + 1) throw new ZError(`the order is too high; keep it to ${MAX_ORDER} poles`);
  return [num, den];
}

const radd = (a, b) => (same(a[1], b[1]) ? norm([padd(a[0], b[0]), a[1]]) : norm([padd(pmul(a[0], b[1]), pmul(b[0], a[1])), pmul(a[1], b[1])]));
const rneg = (a) => [a[0].map((c) => -c), a[1]];
const rmul = (a, b) => norm([pmul(a[0], b[0]), pmul(a[1], b[1])]);
function rdiv(a, b, at) {
  if (isZero(b[0])) throw new ZError(`division by zero at position ${at}`);
  return norm([pmul(a[0], b[1]), pmul(a[1], b[0])]);
}
function rpow(a, k, at) {
  if (k < 0) {
    if (isZero(a[0])) throw new ZError(`division by zero at position ${at}`);
    a = [a[1], a[0]];
    k = -k;
  }
  let out = [[1], [1]];
  for (let i = 0; i < k; i += 1) out = rmul(out, a);
  return out;
}

function rational(rd, v) {
  function total() {
    let left = product();
    while (rd.kind() === "+" || rd.kind() === "-") {
      const op = rd.take()[0];
      const right = product();
      left = radd(left, op === "+" ? right : rneg(right));
    }
    return left;
  }
  function product() {
    let left = unary();
    for (;;) {
      const k = rd.kind();
      if (k === "*" || k === "/") {
        const at = rd.take()[2] + 1;
        const right = unary();
        left = k === "*" ? rmul(left, right) : rdiv(left, right, at);
      } else if (k === "num" || k === "id" || k === "(") {
        left = rmul(left, power());
      } else return left;
    }
  }
  function unary() {
    if (rd.kind() === "-") {
      rd.take();
      return rneg(unary());
    }
    if (rd.kind() === "+") {
      rd.take();
      return unary();
    }
    return power();
  }
  function power() {
    const base = atom();
    if (rd.kind() === "^") {
      const at = rd.take()[2] + 1;
      const k = exponent(at);
      if (Math.abs(k) > MAX_POWER) throw new ZError(`powers go up to ${MAX_POWER} (position ${at})`);
      return rpow(base, k, at);
    }
    return base;
  }
  function exponent(at) {
    const bracket = rd.kind() === "(";
    if (bracket) rd.take();
    let sign = 1;
    while (rd.kind() === "-" || rd.kind() === "+") sign = rd.take()[0] === "-" ? -sign : sign;
    if (rd.kind() !== "num") throw new ZError(`expected a whole-number power, like ${v}^-1 or ${v}^2, at position ${rd.at()}`);
    const k = sign * rd.take()[1];
    if (bracket) rd.expect(")", '")"');
    if (!Number.isInteger(k)) throw new ZError(`powers must be whole numbers, like ${v}^-1 or ${v}^2 (position ${at})`);
    return k;
  }
  function atom() {
    const t = rd.peek();
    if (!t) throw new ZError("the expression ends too early");
    const [kind, val, pos] = t;
    if (kind === "num") {
      rd.take();
      return [[val], [1]];
    }
    if (kind === "id") {
      rd.take();
      if (val === v) return [[0, 1], [1]];
      if (val === "pi") return [[Math.PI], [1]];
      throw new ZError(`unknown name "${val}" at position ${pos + 1}: H(${v}) is a ratio of polynomials in ${v}`);
    }
    if (kind === "(") {
      rd.take();
      const inner = total();
      rd.expect(")", '")"');
      return inner;
    }
    throw new ZError(`unexpected "${kind}" at position ${pos + 1}`);
  }
  const out = total();
  rd.leftover();
  return out;
}

/** H(v) as { num, den }, highest power first. Throws with a student-facing message. */
export function parseRational(text, variable = "z") {
  const src = source(text, `Type a system, e.g. ${variable === "z" ? "1/(1-0.5z^-1)" : "1/(s+1)"}.`);
  const [num, den] = rational(reader(tokens(src), src.length), variable);
  if (isZero(num)) throw new ZError(`H(${variable}) is zero everywhere`);
  return { num: [...num].reverse(), den: [...den].reverse() };
}

// --- Difference equations ---

function ladd(a, b, sign = 1) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + sign * v;
  return out;
}
const lscale = (a, s) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v * s]));
const lconst = (a) => (Object.entries(a).every(([k, v]) => k === "c" || v === 0) ? a.c ?? 0 : null);

function linear(rd) {
  function total() {
    let left = product();
    while (rd.kind() === "+" || rd.kind() === "-") {
      const op = rd.take()[0];
      left = ladd(left, product(), op === "+" ? 1 : -1);
    }
    return left;
  }
  function product() {
    let left = unary();
    for (;;) {
      const k = rd.kind();
      let at;
      let right;
      if (k === "*" || k === "/") {
        at = rd.take()[2] + 1;
        right = unary();
      } else if (k === "num" || k === "id" || k === "(") {
        at = rd.at();
        right = atom();
      } else return left;
      if (k === "/") {
        const c = lconst(right);
        if (c === null) throw new ZError(`divide only by numbers (position ${at})`);
        if (c === 0) throw new ZError(`division by zero at position ${at}`);
        left = lscale(left, 1 / c);
      } else {
        const ca = lconst(left);
        const cb = lconst(right);
        if (ca === null && cb === null) throw new ZError(`y and x terms can only be multiplied by numbers (position ${at})`);
        left = ca !== null ? lscale(right, ca) : lscale(left, cb);
      }
    }
  }
  function unary() {
    if (rd.kind() === "-") {
      rd.take();
      return lscale(unary(), -1);
    }
    if (rd.kind() === "+") {
      rd.take();
      return unary();
    }
    return atom();
  }
  function atom() {
    const t = rd.peek();
    if (!t) throw new ZError("the equation ends too early");
    const [kind, val, pos] = t;
    if (kind === "num") {
      rd.take();
      return { c: val };
    }
    if (kind === "id" && val === "pi") {
      rd.take();
      return { c: Math.PI };
    }
    if (kind === "id" && (val === "y" || val === "x")) {
      rd.take();
      if (rd.kind() !== "[" && rd.kind() !== "(") throw new ZError(`write ${val}[n], ${val}[n-1], … (position ${pos + 1})`);
      const close = rd.take()[0] === "[" ? "]" : ")";
      const n = rd.peek();
      if (!n || n[0] !== "id" || n[1] !== "n") throw new ZError(`the index of ${val} must be n, n-1, n-2, … (position ${rd.at()})`);
      rd.take();
      let off = 0;
      if (rd.kind() === "+" || rd.kind() === "-") {
        const sign = rd.take()[0] === "+" ? 1 : -1;
        const k = rd.expect("num", "a whole number")[1];
        if (!Number.isInteger(k)) throw new ZError(`delays must be whole numbers (position ${pos + 1})`);
        off = sign * k;
      }
      rd.expect(close, `"${close}"`);
      return { [`${val}:${off}`]: 1 };
    }
    if (kind === "id") throw new ZError(`unknown name "${val}" at position ${pos + 1}: use y[n-k], x[n-k] and numbers`);
    if (kind === "(") {
      rd.take();
      const inner = total();
      rd.expect(")", '")"');
      return inner;
    }
    throw new ZError(`unexpected "${kind}" at position ${pos + 1}`);
  }
  return total();
}

/** { b, a } (a[0] = 1, same length) of Σ a_k y[n−k] = Σ b_k x[n−k]. */
export function parseDifference(text) {
  const src = source(text, "Type a difference equation, e.g. y[n] = 0.5y[n-1] + x[n].");
  const toks = tokens(src);
  if (toks.filter((t) => t[0] === "=").length !== 1) throw new ZError("write one equation with a single =, e.g. y[n] = 0.5y[n-1] + x[n]");
  const rd = reader(toks, src.length);
  const left = linear(rd);
  rd.expect("=", '"="');
  const right = linear(rd);
  rd.leftover();
  const lin = ladd(left, right, -1);
  if (Math.abs(lin.c ?? 0) > 1e-12) throw new ZError("a constant term is not part of an LTI system; use only y[n-k] and x[n-k]");
  const pick = (p) => new Map(Object.entries(lin).filter(([k, v]) => k.startsWith(p) && v !== 0).map(([k, v]) => [Number(k.slice(2)), v]));
  const ys = pick("y:");
  const xs = pick("x:");
  if (!ys.size) throw new ZError("the equation needs the output y[n]");
  if (!xs.size) throw new ZError("the equation needs the input x[n]");
  const newest = Math.max(...ys.keys());
  if (Math.max(...xs.keys()) > newest) throw new ZError("x is ahead of the newest y: the system would need future inputs (not causal)");
  const delays = [...ys.keys(), ...xs.keys()].map((k) => newest - k);
  if (Math.max(...delays) > MAX_DELAY) throw new ZError(`delays go up to ${MAX_DELAY} samples`);
  const size = Math.max(...delays) + 1;
  const a = new Array(size).fill(0);
  const b = new Array(size).fill(0);
  for (const [k, v] of ys) a[newest - k] = v;
  for (const [k, v] of xs) b[newest - k] = -v;
  const a0 = a[0];
  return { b: b.map((c) => c / a0), a: a.map((c) => c / a0) };
}

// --- Systems ---

function stripLead(p) {
  const big = Math.max(0, ...p.map(Math.abs));
  let out = p.map((c) => (Math.abs(c) <= 1e-13 * big ? 0 : c));
  while (out.length > 1 && out[0] === 0) out = out.slice(1);
  return out.length ? out : [0];
}

/** A proper rational system from coefficients (highest power first): { num, den, b, a, gain }. */
export function system(numIn, denIn, variable = "z") {
  let num = stripLead(numIn);
  let den = stripLead(denIn);
  if (isZero(num)) throw new ZError(`H(${variable}) is zero everywhere`);
  if (isZero(den)) throw new ZError("the denominator is zero");
  while (num.length > 1 && den.length > 1 && num[num.length - 1] === 0 && den[den.length - 1] === 0) {
    num = num.slice(0, -1);
    den = den.slice(0, -1);
  }
  const m = num.length - 1;
  const n = den.length - 1;
  if (m > n) {
    if (variable === "z")
      throw new ZError(
        `H(z) has ${m} zeros but ${n} poles, so a causal h[n] would start before n = 0; multiply by z^-1 (a delay) until the numerator's degree is at most the denominator's`,
      );
    throw new ZError(`H(s) has ${m} zeros but ${n} poles; a physical system needs no more zeros than poles`);
  }
  if (n > MAX_ORDER) throw new ZError(`keep it to ${MAX_ORDER} poles; this has ${n}`);
  const lead = den[0];
  return { num, den, a: den.map((c) => c / lead), b: [...new Array(n - m).fill(0), ...num.map((c) => c / lead)], gain: num[0] / lead };
}

export function zSystemFromText(src, text) {
  if (src === "diff") {
    const { b, a } = parseDifference(text);
    return system(b, a, "z");
  }
  const { num, den } = parseRational(text, "z");
  return system(num, den, "z");
}

export function sSystemFromText(text) {
  const { num, den } = parseRational(text, "s");
  const sys = system(num, den, "s");
  if (sys.den.length < 2) throw new ZError("H(s) needs at least one pole, e.g. 1/(s+1)");
  return sys;
}

/** { sys } or { error } for an input box. */
export function tryParse(fn, ...args) {
  try {
    return { sys: fn(...args) };
  } catch (e) {
    if (e instanceof ZError) return { error: e.message };
    throw e;
  }
}

// --- Complex helpers and roots (Aberth–Ehrlich, as zdomain.py) ---

const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const csub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
function cdiv(a, b) {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
}
const cabs = (a) => Math.hypot(a[0], a[1]);
const cIsZero = (a) => a[0] === 0 && a[1] === 0;

function horner(a, z) {
  let p = [a[0], 0];
  let dp = [0, 0];
  for (let i = 1; i < a.length; i += 1) {
    dp = cadd(cmul(dp, z), p);
    p = cadd(cmul(p, z), [a[i], 0]);
  }
  return [p, dp];
}

/** Roots of a real polynomial (highest power first) as [re, im], sorted by real then imaginary part. */
export function roots(coeffs) {
  let c = stripLead(coeffs);
  const out = [];
  while (c.length > 1 && c[c.length - 1] === 0) {
    c = c.slice(0, -1);
    out.push([0, 0]);
  }
  const n = c.length - 1;
  if (n === 1) out.push([-c[1] / c[0], 0]);
  else if (n > 1) {
    const a = c.map((x) => x / c[0]);
    let r = 0;
    for (let k = 1; k <= n; k += 1) r = Math.max(r, Math.abs(a[k]) ** (1 / k));
    const zs = Array.from({ length: n }, (_, k) => [r * Math.cos((2 * Math.PI * k) / n + 0.4), r * Math.sin((2 * Math.PI * k) / n + 0.4)]);
    for (let it = 0; it < 500; it += 1) {
      let biggest = 0;
      for (let k = 0; k < n; k += 1) {
        const [p, dp] = horner(a, zs[k]);
        if (cIsZero(p)) continue;
        let s = [0, 0];
        for (let j = 0; j < n; j += 1) {
          if (j !== k && (zs[k][0] !== zs[j][0] || zs[k][1] !== zs[j][1])) s = cadd(s, cdiv([1, 0], csub(zs[k], zs[j])));
        }
        const ratio = cIsZero(dp) ? p : cdiv(p, dp);
        const w = cdiv(ratio, csub([1, 0], cmul(ratio, s)));
        zs[k] = csub(zs[k], w);
        biggest = Math.max(biggest, cabs(w) / (1 + cabs(zs[k])));
      }
      if (biggest < 1e-15) break;
    }
    for (let k = 0; k < n; k += 1) {
      for (let i = 0; i < 3; i += 1) {
        const [p, dp] = horner(a, zs[k]);
        if (cIsZero(dp) || cIsZero(p)) break;
        zs[k] = csub(zs[k], cdiv(p, dp));
      }
    }
    out.push(...zs);
  }
  const tidy = out.map((z) => (Math.abs(z[1]) < 1e-9 * (1 + cabs(z)) ? [z[0], 0] : z));
  return tidy.sort((p, q) => Math.round(p[0] * 1e9) - Math.round(q[0] * 1e9) || p[1] - q[1]);
}

export const radius = (rs) => rs.reduce((m, z) => Math.max(m, cabs(z)), 0);

// --- Responses ---

/** y[n] = Σ b_k x[n−k] − Σ_{k≥1} a_k y[n−k] (a[0] = 1), zero state before the first sample. */
export function lfilter(b, a, x) {
  const y = [];
  for (let n = 0; n < x.length; n += 1) {
    let acc = 0;
    for (let k = 0; k < Math.min(b.length, n + 1); k += 1) acc += b[k] * x[n - k];
    for (let k = 1; k < Math.min(a.length, n + 1); k += 1) acc -= a[k] * y[n - k];
    y.push(acc);
  }
  return y;
}

export const impulseZ = (b, a, count) => lfilter(b, a, Array.from({ length: count }, (_, i) => (i === 0 ? 1 : 0)));

/** H(e^jΩ) as [re, im]. */
export function freqZ(b, a, omega) {
  let nr = 0;
  let ni = 0;
  let dr = 0;
  let di = 0;
  b.forEach((c, k) => {
    nr += c * Math.cos(omega * k);
    ni -= c * Math.sin(omega * k);
  });
  a.forEach((c, k) => {
    dr += c * Math.cos(omega * k);
    di -= c * Math.sin(omega * k);
  });
  const d = dr * dr + di * di;
  if (d === 0) return [Infinity, 0];
  return [(nr * dr + ni * di) / d, (ni * dr - nr * di) / d];
}

export function polyvalC(c, s) {
  let acc = [0, 0];
  for (const x of c) acc = cadd(cmul(acc, s), [x, 0]);
  return acc;
}

/** H(jω) as [re, im]. */
export function freqS(num, den, w) {
  const d = polyvalC(den, [0, w]);
  if (cIsZero(d)) return [Infinity, 0];
  return cdiv(polyvalC(num, [0, w]), d);
}

export function dcGainZ(b, a) {
  const sa = a.reduce((s, c) => s + c, 0);
  return Math.abs(sa) > 1e-12 ? b.reduce((s, c) => s + c, 0) / sa : Infinity;
}

function g3(v) {
  return Math.abs(v) < 5e-13 ? "0" : String(Number(v.toPrecision(3)));
}

/** "0.5, 0.3 ± 0.2j": conjugate pairs once. */
export function rootsText(rs) {
  const parts = rs.filter((z) => z[1] >= 0).map((z) => (z[1] === 0 ? g3(z[0]) : `${g3(z[0])} ± ${g3(Math.abs(z[1]))}j`));
  return parts.length ? parts.join(", ") : "none";
}
