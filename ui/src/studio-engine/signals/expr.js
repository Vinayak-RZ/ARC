/**
 * Signals a student (or an MCP agent) types, such as exp(-2t)*u(t) or 0.8^n*u(n).
 *
 * A small parser that builds a tree and compiles it to a closure: no eval, no access to anything
 * but the functions below. src/electrical_engineer/signals_studio/expr.py accepts exactly the same
 * language, so the server refuses what the studio would refuse, with the same message;
 * expr_cases.json holds the cases both test suites check.
 *
 * Grammar: numbers (2, 0.5, 1e-3), pi or π, e, the variable (t, n for sequences, s or z for
 * rational H(s)/H(z)), named parameters given in `vars` (exp(-a t) u(t) with { a: 2 }),
 * + − * / ^, brackets, implicit products (2t, 3(t+1), 2pi, sin(t)cos(t), s(s+2)), comparisons
 * < <= > >= (1 when true, 0 when false), pw(cond1, v1, cond2, v2, …, else), min and max.
 * In continuous time delta(t − t0) is an impulse when the caller asks for impulses: it is kept
 * apart from the ordinary part ({ fn, impulses }) so convolution and transforms treat it exactly.
 * Every error names its position (1-based, in the text as typed) and comes with `at`.
 */

const PI = Math.PI;
const sinc = (x) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(PI * x) / (PI * x));

/** Functions of one argument. `discrete` overrides apply to sequences x[n]. */
const FUNCS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  sqrt: Math.sqrt,
  abs: Math.abs,
  sgn: Math.sign,
  sign: Math.sign,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  floor: Math.floor,
  // Signals of the course. u(0) = ½ in continuous time (the Fourier convention), 1 for u[n].
  u: (x) => (x > 0 ? 1 : x === 0 ? 0.5 : 0),
  step: (x) => (x > 0 ? 1 : x === 0 ? 0.5 : 0),
  rect: (x) => (Math.abs(x) < 0.5 ? 1 : Math.abs(x) === 0.5 ? 0.5 : 0),
  tri: (x) => Math.max(0, 1 - Math.abs(x)),
  sinc,
  ramp: (x) => (x > 0 ? x : 0),
  r: (x) => (x > 0 ? x : 0),
  gauss: (x) => Math.exp(-PI * x * x),
};
const DISCRETE = {
  u: (x) => (x >= 0 ? 1 : 0),
  step: (x) => (x >= 0 ? 1 : 0),
  delta: (x) => (x === 0 ? 1 : 0),
  d: (x) => (x === 0 ? 1 : 0),
};
const MULTI = ["min", "max", "pw"];
const IMPULSE = ["delta", "d"];
const VARIABLES = ["t", "n", "s", "z"];
const CMP = ["<", "<=", ">", ">="];

export const FUNCTION_NAMES = [...new Set([...Object.keys(FUNCS), ...Object.keys(DISCRETE), ...MULTI])].sort();
export const MAX_EXPR = 200;
export const MAX_VARS = 6;
const SIGNAL_NAMES = ["x", "y"]; // names of signals in the views, never parameters
const RESERVED = new Set([...FUNCTION_NAMES, ...VARIABLES, ...SIGNAL_NAMES, "pi", "e"]);
const VAR_NAME = /^[a-z][a-z0-9_]*$/;

const SUBS = { "π": "pi", "−": "-", "–": "-", "×": "*", "·": "*", "²": "^2", "³": "^3" };

/** Characters (code points, as Python counts them) with π, −, × … spelled out, and where each came from. */
function normalise(text) {
  const chars = [];
  const where = [];
  const input = Array.from(String(text));
  input.forEach((ch, i) => {
    let piece = SUBS[ch];
    if (piece === undefined) {
      piece = ch.toLowerCase();
      if (Array.from(piece).length !== 1) piece = ch;
    }
    for (const c of piece) {
      chars.push(c);
      where.push(i);
    }
  });
  where.push(input.length);
  return { chars, where };
}

class Fail extends Error {
  constructor(message, at) {
    super(message);
    this.at = at; // index into the normalised characters, or null
  }
}

function tokenize(chars) {
  const out = [];
  let i = 0;
  while (i < chars.length) {
    const c = chars[i];
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    const rest = chars.slice(i).join("");
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(rest);
    if (num) {
      out.push({ type: "num", value: Number(num[0]), at: i });
      i += num[0].length;
      continue;
    }
    const id = /^[a-z_][a-z0-9_]*/.exec(rest);
    if (id) {
      out.push({ type: "id", value: id[0], at: i });
      i += id[0].length;
      continue;
    }
    if ((c === "<" || c === ">") && chars[i + 1] === "=") {
      out.push({ type: `${c}=`, at: i });
      i += 2;
      continue;
    }
    if ("+-*/^(),<>".includes(c)) {
      out.push({ type: c, at: i });
      i += 1;
      continue;
    }
    throw new Fail(`can't read "${c}" at position {at}`, i);
  }
  return out;
}

function trimmedLength(chars) {
  let n = chars.length;
  while (n > 0 && /\s/.test(chars[n - 1])) n -= 1;
  return n;
}

/**
 * Tree nodes: {k:"num",v} {k:"var",at} {k:"const",v} {k:"neg",a} {k:"add"|"sub"|"mul"|"div",a,b}
 * {k:"pow",a,b,at} {k:"cmp",op,a,b,at} {k:"call",name,args,at}.
 */
function parse(chars, variable, vars, funcs) {
  const toks = tokenize(chars);
  let i = 0;
  const hint = { n: "u(n), delta(n), cos(n)", t: "u(t), rect(t), exp(t)" }[variable] || "sqrt(2), exp(1)";
  const callable = (name) => Object.hasOwn(funcs, name) || MULTI.includes(name) || IMPULSE.includes(name);
  const peek = () => toks[i]?.type;
  const fail = (msg, at) => {
    throw new Fail(msg, at);
  };

  function atom() {
    const tk = toks[i];
    if (!tk) fail("the expression ends too early at position {at}", trimmedLength(chars));
    if (tk.type === "num") {
      i += 1;
      return { k: "num", v: tk.value };
    }
    if (tk.type === "(") {
      i += 1;
      const inner = full();
      if (peek() !== ")") fail("a bracket ( opened at position {at} is never closed", tk.at);
      i += 1;
      return inner;
    }
    if (tk.type === "id") {
      i += 1;
      const name = tk.value;
      const at = tk.at;
      if (peek() === "(" && callable(name)) {
        i += 1;
        const args = [full()];
        while (peek() === ",") {
          if (!MULTI.includes(name)) fail(`${name}() takes one argument; the comma at position {at} starts a second`, toks[i].at);
          i += 1;
          args.push(full());
        }
        if (peek() !== ")") fail(`the bracket of ${name}( at position {at} is never closed`, at);
        i += 1;
        if ((name === "min" || name === "max") && args.length < 2) fail(`${name}() at position {at} needs at least two values, e.g. ${name}(${variable}, 1)`, at);
        if (name === "pw" && args.length < 2) fail(`pw() at position {at} needs a condition and a value, e.g. pw(${variable}<0, 0, ${variable}<1, ${variable}, 1)`, at);
        return { k: "call", name, args, at };
      }
      if (name === variable) return { k: "var", at };
      if (name === "pi") return { k: "const", v: PI };
      if (name === "e") return { k: "const", v: Math.E };
      if (vars && Object.hasOwn(vars, name)) return { k: "const", v: Number(vars[name]) };
      if (callable(name)) {
        const example = name === "pw" ? `pw(${variable}<0, 0, 1)` : MULTI.includes(name) ? `${name}(${variable}, 1)` : `${name}(${variable})`;
        fail(`${name} needs brackets at position {at}, e.g. ${example}`, at);
      }
      if (VARIABLES.includes(name)) fail(`use ${variable} as the variable here, not ${name} (position {at})`, at);
      if (SIGNAL_NAMES.includes(name)) fail(`unknown name "${name}" at position {at}; the variable here is ${variable} (${name} names a signal, not a parameter)`, at);
      if (name.length > 1 && name.endsWith(variable) && VAR_NAME.test(name.slice(0, -1))) {
        const p = name.slice(0, -1);
        fail(`unknown name "${name}" at position {at}; to multiply, write ${p}*${variable} or ${p} ${variable}`, at);
      }
      const extra = vars ? `; or give "${name}" a value in vars` : "";
      fail(`unknown name "${name}" at position {at}; use ${variable}, pi, e or a function such as ${hint}${extra}`, at);
    }
    fail(`unexpected "${tk.type}" at position {at}`, tk.at);
    return null;
  }

  function power() {
    const base = atom();
    if (peek() === "^") {
      const at = toks[i].at;
      i += 1;
      return { k: "pow", a: base, b: unary(), at };
    }
    return base;
  }

  function unary() {
    if (peek() === "-") {
      i += 1;
      return { k: "neg", a: unary() };
    }
    if (peek() === "+") {
      i += 1;
      return unary();
    }
    return power();
  }

  function product() {
    let left = unary();
    for (;;) {
      const t = peek();
      if (t === "*" || t === "/") {
        i += 1;
        left = { k: t === "*" ? "mul" : "div", a: left, b: unary() };
      } else if (t === "num" || t === "id" || t === "(") {
        left = { k: "mul", a: left, b: power() }; // implicit product: 2t, 3(t+1), sin(t)cos(t), s(s+2)
      } else {
        return left;
      }
    }
  }

  function total() {
    let left = product();
    while (peek() === "+" || peek() === "-") {
      const op = peek();
      i += 1;
      left = { k: op === "+" ? "add" : "sub", a: left, b: product() };
    }
    return left;
  }

  function full() {
    let left = total();
    if (CMP.includes(peek())) {
      const { type: op, at } = toks[i];
      i += 1;
      left = { k: "cmp", op, a: left, b: total(), at };
      if (CMP.includes(peek())) {
        const v = variable;
        fail(`compare one pair at a time (position {at}); write 0<${v}<1 as (${v}>0)*(${v}<1)`, toks[i].at);
      }
    }
    return left;
  }

  const tree = full();
  if (i < toks.length) {
    const tk = toks[i];
    fail(`unexpected "${tk.type === "id" || tk.type === "num" ? tk.value : tk.type}" at position {at}`, tk.at);
  }
  return tree;
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith(".") ? "" : ".");
}

/** A Fail as { error, at }: the message with its 1-based position, and that position. */
function failure(e, where) {
  if (!(e instanceof Fail)) throw e;
  const at = e.at === null || e.at === undefined ? null : where[Math.min(e.at, where.length - 1)] + 1;
  return { error: cap(at === null ? e.message : e.message.replace("{at}", String(at))), at };
}

/** Named parameters: at most six lower-case names that aren't functions, variables, pi or e; finite values. Returns an error or "". */
export function checkVars(vars) {
  if (!vars || typeof vars !== "object" || Array.isArray(vars)) return cap('vars must be an object of names and numbers, e.g. {"a": 2}');
  const names = Object.keys(vars);
  if (names.length > MAX_VARS) return cap(`use at most ${MAX_VARS} parameters; got ${names.length}`);
  for (const name of names) {
    if (!VAR_NAME.test(name)) return cap(`parameter name "${name}" must be a lower-case letter followed by letters, digits or _`);
    if (RESERVED.has(name)) return cap(`"${name}" is taken (a function, a variable, a signal name, pi or e); pick another parameter name`);
    const v = vars[name];
    if (typeof v !== "number" || !Number.isFinite(v)) return cap(`parameter "${name}" must be a finite number`);
  }
  return "";
}

function prepare(text, vars) {
  if (typeof text !== "string") return { error: cap("type a signal as text, e.g. exp(-2t)*u(t)"), at: null };
  const { chars, where } = normalise(text);
  const trimmed = chars.join("").trim();
  if (!trimmed) return { error: cap("type a signal, e.g. exp(-2t)*u(t)"), at: null };
  if (Array.from(trimmed).length > MAX_EXPR) return { error: cap(`keep it under ${MAX_EXPR} characters`), at: null };
  if (vars) {
    const bad = checkVars(vars);
    if (bad) return { error: bad, at: null };
  }
  return { chars, where };
}

// --- evaluate ---

const num = (fn, x) => {
  const v = fn(x);
  return typeof v === "number" ? v : NaN;
};
const quot = (w, d) => (d === 0 ? NaN : w / d);
const neg = (imps) => imps.map((p) => ({ ...p, w: -p.w }));

function affine(fn, at) {
  const b = num(fn, 0);
  const a = num(fn, 1) - b;
  let ok = Number.isFinite(a) && Number.isFinite(b) && a !== 0;
  for (const x of [-1.7, 2.3, 7.1]) {
    if (!ok) break;
    const v = num(fn, x);
    ok = Number.isFinite(v) && Math.abs(v - (a * x + b)) <= 1e-9 * Math.max(1, Math.abs(v), Math.abs(a * x), Math.abs(b));
  }
  if (!ok) throw new Fail("delta() at position {at} needs a straight-line argument such as t - 1 or 2t + 1", at);
  return [a, b];
}

function noImpulse(imps) {
  if (imps.length) throw new Fail("the impulse δ(t) at position {at} can only be added, scaled or shifted, e.g. 2*delta(t-1) or exp(-t)*delta(t-1)", imps[0].at);
}

/** [closure for the ordinary part, impulses [{t, w, at}]] for one node. */
function build(node, funcs, impulses) {
  switch (node.k) {
    case "num":
    case "const": {
      const v = node.v;
      return [() => v, []];
    }
    case "var":
      return [(x) => x, []];
    case "neg": {
      const [f, imps] = build(node.a, funcs, impulses);
      return [(x) => -f(x), neg(imps)];
    }
    case "add":
    case "sub":
    case "mul":
    case "div": {
      const [fa, ia] = build(node.a, funcs, impulses);
      const [fb, ib] = build(node.b, funcs, impulses);
      if (node.k === "add") return [(x) => fa(x) + fb(x), [...ia, ...ib]];
      if (node.k === "sub") return [(x) => fa(x) - fb(x), [...ia, ...neg(ib)]];
      if (node.k === "div") {
        if (ib.length) throw new Fail("can't divide by δ(t) (position {at})", ib[0].at);
        return [(x) => fa(x) / fb(x), ia.map((p) => ({ ...p, w: quot(p.w, num(fb, p.t)) }))];
      }
      if (ia.length && ib.length) throw new Fail("two impulses can't be multiplied (position {at})", ib[0].at);
      // Sifting: g(t)·δ(t − t0) = g(t0)·δ(t − t0).
      const imps = [...ia.map((p) => ({ ...p, w: p.w * num(fb, p.t) })), ...ib.map((p) => ({ ...p, w: p.w * num(fa, p.t) }))];
      return [(x) => fa(x) * fb(x), imps];
    }
    case "pow": {
      const [fa, ia] = build(node.a, funcs, impulses);
      const [fb, ib] = build(node.b, funcs, impulses);
      noImpulse([...ia, ...ib]);
      return [(x) => fa(x) ** fb(x), []];
    }
    case "cmp": {
      const [fa, ia] = build(node.a, funcs, impulses);
      const [fb, ib] = build(node.b, funcs, impulses);
      noImpulse([...ia, ...ib]);
      const cmp = { "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, ">=": (a, b) => a >= b }[node.op];
      return [(x) => (cmp(fa(x), fb(x)) ? 1 : 0), []];
    }
    default: {
      const { name, args, at } = node;
      if (IMPULSE.includes(name) && !Object.hasOwn(funcs, name)) {
        if (!impulses) throw new Fail("the impulse δ(t) at position {at} is not a function you can draw here; use a narrow rect, e.g. rect(t/0.01)/0.01", at);
        const [fa, ia] = build(args[0], funcs, impulses);
        if (ia.length) throw new Fail("the impulse δ(t) at position {at} can't take another impulse as its argument", at);
        const [a, b] = affine(fa, at);
        return [() => 0, [{ t: -b / a, w: 1 / Math.abs(a), at }]];
      }
      const built = args.map((a) => build(a, funcs, impulses));
      for (const [, imps] of built) noImpulse(imps);
      const fs = built.map(([f]) => f);
      if (name === "min" || name === "max") {
        const pick = name === "min" ? Math.min : Math.max;
        return [(x) => pick(...fs.map((f) => f(x))), []];
      }
      if (name === "pw") {
        const pairs = [];
        for (let j = 0; j + 1 < fs.length; j += 2) pairs.push([fs[j], fs[j + 1]]);
        const rest = fs.length % 2 ? fs[fs.length - 1] : null;
        return [
          (x) => {
            for (const [c, v] of pairs) {
              const cv = c(x);
              if (cv !== 0 && !Number.isNaN(cv)) return v(x);
            }
            return rest ? rest(x) : 0;
          },
          [],
        ];
      }
      const f = funcs[name];
      const g = fs[0];
      return [(x) => f(g(x)), []];
    }
  }
}

/**
 * Compile `text` into a function of `variable` ("t", "n", "s" or "z").
 * opts.vars: named parameters and their values (absent: no parameters allowed).
 * opts.impulses: keep a continuous delta(at + b) as an impulse.
 * Returns { fn, impulses: [{ t, w }] } — x(t) = fn(t) + Σ w·δ(t − t₀) — or { error, at } with a
 * message a student can act on and its 1-based position (null when it has none).
 * fn returns NaN where the expression is undefined (log of a negative number, 1/0).
 */
export function compileExpr(text, variable = "t", opts = {}) {
  const { vars, impulses = false } = opts || {};
  const prep = prepare(text, vars);
  if (prep.error) return prep;
  const funcs = variable === "n" ? { ...FUNCS, ...DISCRETE } : FUNCS;
  try {
    const tree = parse(prep.chars, variable, vars || null, funcs);
    const [fn, imps] = build(tree, funcs, impulses && variable === "t");
    return { fn, impulses: imps.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.w) && p.w !== 0).map(({ t, w }) => ({ t, w })) };
  } catch (e) {
    return failure(e, prep.where);
  }
}

/**
 * Names in `text` that would be parameters: identifiers that aren't functions, variables, pi or e.
 * A name ending in the variable ("at" in exp(-at)) is left out: it almost always means a·t.
 */
export function exprNames(text, variable = "t") {
  let toks;
  try {
    toks = tokenize(normalise(typeof text === "string" ? text : "").chars);
  } catch {
    return [];
  }
  const out = [];
  for (const tk of toks) {
    const name = tk.value;
    if (tk.type !== "id" || RESERVED.has(name) || out.includes(name) || !VAR_NAME.test(name)) continue;
    if (name.length > 1 && name.endsWith(variable)) continue;
    out.push(name);
  }
  return out;
}

const cache = new Map();
/** compileExpr with a small cache, since views rebuild signals on every render. */
export function exprFn(text, variable = "t", opts = {}) {
  const key = `${variable}|${opts?.impulses ? 1 : 0}|${opts?.vars ? JSON.stringify(opts.vars) : "-"}|${text}`;
  if (!cache.has(key)) {
    if (cache.size > 200) cache.clear();
    cache.set(key, compileExpr(text, variable, opts));
  }
  return cache.get(key);
}

const scans = new Map();

/** Where |g| is above 0.1% of its peak over [−50, 50]: [lo, hi], or null where it is zero throughout. */
function scan(text, opts) {
  const key = JSON.stringify([text, opts]);
  if (!scans.has(key)) {
    const { fn } = exprFn(text, "t", opts);
    const N = 10001;
    let peak = 0;
    const vals = new Array(N).fill(0);
    if (fn) {
      for (let k = 0; k < N; k += 1) {
        const v = fn(-50 + k / 100);
        vals[k] = Number.isFinite(v) ? Math.abs(v) : 0;
        peak = Math.max(peak, vals[k]);
      }
    }
    let a = 0;
    let b = N - 1;
    if (peak > 0) {
      while (vals[a] <= 1e-3 * peak) a += 1;
      while (vals[b] <= 1e-3 * peak) b -= 1;
    }
    if (scans.size > 100) scans.clear();
    scans.set(key, peak > 0 ? [-50 + a / 100, -50 + b / 100] : null);
  }
  return scans.get(key);
}

/** How far a typed signal really goes: lo, hi uncut, and which sides never end (reach in compute.py). */
export function exprReach(text, opts = {}) {
  const s = scan(text, opts);
  return s ? { lo: s[0], hi: s[1], left: s[0] <= -49.9, right: s[1] >= 49.9 } : { lo: -1, hi: 1, left: false, right: false };
}

/**
 * Where a typed continuous signal is worth drawing, in its own variable: where |g| is above
 * 0.1% of its peak over [−50, 50], stretched to hold its impulses. A signal that never dies out
 * gets at most 20 units from where it starts, with `endless` set so the view can say so.
 * Same as expr_extent in compute.py.
 */
export function exprExtent(text, opts = {}) {
  const { fn, impulses = [] } = exprFn(text, "t", opts);
  if (!fn) return { extent: [-1, 1], endless: false };
  const at = impulses.map((p) => p.t);
  const s = scan(text, opts);
  if (!s && !at.length) return { extent: [-1, 1], endless: false };
  let [lo, hi] = s || [Infinity, -Infinity];
  const endless = hi - lo > 20;
  if (endless) {
    if (lo <= -49.9 && hi >= 49.9) [lo, hi] = [-10, 10];
    else if (lo <= -49.9) lo = hi - 20;
    else hi = lo + 20;
  }
  for (const t of at) {
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  if (hi - lo < 0.02) [lo, hi] = [lo - 0.5, hi + 0.5];
  return { extent: [lo, hi], endless };
}

// --- rational H(s), H(z) ---

/** Polynomials as ascending coefficient arrays. */
function ptrim(p) {
  const q = [...p];
  while (q.length > 1 && q[q.length - 1] === 0) q.pop();
  return q.length ? q : [0];
}
function padd(a, b, sign) {
  const n = Math.max(a.length, b.length);
  return ptrim(Array.from({ length: n }, (_, i) => (i < a.length ? a[i] : 0) + sign * (i < b.length ? b[i] : 0)));
}
function pmul(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
  return ptrim(out);
}
const pEqual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const isZero = (p) => {
  const q = ptrim(p);
  return q.length === 1 && q[0] === 0;
};

function hasVar(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(hasVar);
  if (node.k === "var") return true;
  return [node.a, node.b, node.args].some(hasVar);
}

function rat(node, v) {
  switch (node.k) {
    case "num":
    case "const":
      return [[node.v], [1]];
    case "var":
      return [[0, 1], [1]];
    case "neg": {
      const [n, d] = rat(node.a, v);
      return [n.map((c) => -c), d];
    }
    case "add":
    case "sub":
    case "mul":
    case "div": {
      const [n1, d1] = rat(node.a, v);
      const [n2, d2] = rat(node.b, v);
      if (node.k === "add" || node.k === "sub") {
        const sign = node.k === "add" ? 1 : -1;
        if (pEqual(d1, d2)) return [padd(n1, n2, sign), d1];
        return [padd(pmul(n1, d2), pmul(n2, d1), sign), pmul(d1, d2)];
      }
      if (node.k === "mul") return [pmul(n1, n2), pmul(d1, d2)];
      if (isZero(n2)) throw new Fail("this divides by zero", null);
      return [pmul(n1, d2), pmul(d1, n2)];
    }
    case "pow": {
      const { at } = node;
      if (hasVar(node.b)) throw new Fail(`H(${v}) must be a ratio of polynomials in ${v}; the power at position {at} has ${v} in it`, at);
      const [nb, db] = rat(node.a, v);
      const [ne, de] = rat(node.b, v);
      const ex = ne[0] / de[0];
      if (!hasVar(node.a)) {
        const val = (nb[0] / db[0]) ** ex;
        if (!Number.isFinite(val)) throw new Fail("the power at position {at} has no real value", at);
        return [[val], [1]];
      }
      if (!Number.isInteger(ex) || Math.abs(ex) > 20) throw new Fail(`the power at position {at} must be a whole number from -20 to 20, e.g. ${v}^2 or ${v}^-1`, at);
      let n = [1];
      let d = [1];
      for (let j = 0; j < Math.abs(ex); j += 1) {
        n = pmul(n, nb);
        d = pmul(d, db);
      }
      return ex >= 0 ? [n, d] : [d, n];
    }
    default: {
      // A comparison or a function: only of numbers.
      if (hasVar(node)) {
        const what = node.k === "cmp" ? "a comparison" : `${node.name}()`;
        throw new Fail(`H(${v}) must be a ratio of polynomials in ${v}; ${what} at position {at} has ${v} in it`, node.at);
      }
      const [f] = build(node, FUNCS, false);
      const val = num(f, 0);
      if (!Number.isFinite(val)) throw new Fail("the value at position {at} is undefined", node.at);
      return [[val], [1]];
    }
  }
}

/**
 * H(s) or H(z) typed as a ratio of polynomials, e.g. (s+1)/(s^2+2s+5), 10/(s(s+2)) or 1/(1 - 0.5z^-1).
 * Returns { num, den, cancelled }: coefficients in descending powers of the variable, the
 * denominator scaled to lead with 1 (the numerator's lead is then the gain). Powers of the
 * variable common to both sides (from z^-1 forms) are cancelled and counted; nothing else is,
 * so a pole-zero pair the student typed stays visible. A leading "H(s) =" is ignored.
 * Or { error, at }, in the server's words (parse_rational in expr.py).
 */
export function parseRational(text, variable = "s", vars) {
  if (variable !== "s" && variable !== "z") throw new Error("variable must be s or z");
  let src = text;
  if (typeof src === "string") {
    const m = /^\s*[a-z][a-z0-9_]*\s*\(\s*[sz]\s*\)\s*=/.exec(src.toLowerCase());
    if (m) src = " ".repeat(m[0].length) + src.slice(m[0].length);
  }
  const prep = prepare(src, vars);
  if (prep.error) return prep;
  let n;
  let d;
  try {
    [n, d] = rat(parse(prep.chars, variable, vars || null, FUNCS), variable);
    n = ptrim(n);
    d = ptrim(d);
    if (isZero(d)) throw new Fail("the denominator is zero", null);
  } catch (e) {
    return failure(e, prep.where);
  }
  let cancelled = 0;
  while (n.length > 1 && d.length > 1 && n[0] === 0 && d[0] === 0) {
    n = n.slice(1);
    d = d.slice(1);
    cancelled += 1;
  }
  if (isZero(n)) d = [1];
  const lead = d[d.length - 1];
  const numer = [...n].reverse().map((c) => c / lead + 0);
  const den = [...d].reverse().map((c) => c / lead + 0);
  if (![...numer, ...den].every(Number.isFinite)) return { error: cap(`the coefficients of H(${variable}) are not finite numbers`), at: null };
  return { num: numer, den, cancelled };
}
