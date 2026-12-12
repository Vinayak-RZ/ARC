/**
 * Signals a student (or an MCP agent) types, such as exp(-2t)*u(t) or 0.8^n*u(n).
 *
 * A small parser that compiles to a closure: no eval, no access to anything but the
 * functions below. src/electrical_engineer/signals_studio/expr.py accepts exactly the same
 * language, so the server refuses what the studio would refuse, with the same message.
 *
 * Grammar: numbers (2, 0.5, 1e-3), pi or π, e, the variable (t, or n for sequences),
 * + − * / ^, brackets, and implicit products (2t, 3(t+1), 2pi, sin(t)cos(t)).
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

export const FUNCTION_NAMES = [...new Set([...Object.keys(FUNCS), ...Object.keys(DISCRETE)])];
export const MAX_EXPR = 200;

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

/**
 * Compile `text` into a function of `variable` ("t" or "n").
 * Returns { fn } or { error } with a message a student can act on.
 * fn returns NaN where the expression is undefined (log of a negative number, 1/0).
 */
export function compileExpr(text, variable = "t") {
  const src = normalise(text).trim();
  if (!src) return { error: "Type a signal, e.g. exp(-2t)*u(t)." };
  if (src.length > MAX_EXPR) return { error: `Keep it under ${MAX_EXPR} characters.` };
  const discrete = variable === "n";
  const funcs = discrete ? { ...FUNCS, ...DISCRETE } : FUNCS;
  let toks;
  try {
    toks = tokenize(src);
  } catch (e) {
    return { error: cap(e.message) };
  }
  let i = 0;
  const peek = () => toks[i];
  const fail = (msg) => {
    throw new SyntaxError(msg);
  };

  function atom() {
    const tk = toks[i];
    if (!tk) fail("the expression ends too early");
    if (tk.type === "num") {
      i += 1;
      const v = tk.value;
      return () => v;
    }
    if (tk.type === "(") {
      i += 1;
      const inner = sum();
      if (peek()?.type !== ")") fail("a bracket ( is never closed");
      i += 1;
      return inner;
    }
    if (tk.type === "id") {
      i += 1;
      const name = tk.value;
      if (peek()?.type === "(" && funcs[name]) {
        i += 1;
        const arg = sum();
        if (peek()?.type === ",") fail(`${name}() takes one argument`);
        if (peek()?.type !== ")") fail(`${name}( is never closed`);
        i += 1;
        const f = funcs[name];
        return (x) => f(arg(x));
      }
      if (name === variable) return (x) => x;
      if (name === "pi") return () => PI;
      if (name === "e") return () => Math.E;
      if (name === "delta" || name === "d") fail("δ(t) is not a function you can draw; use a narrow rect, e.g. rect(t/0.01)/0.01");
      if (funcs[name]) fail(`${name} needs brackets, e.g. ${name}(${variable})`);
      if (name === "t" || name === "n") fail(`use ${variable} as the variable here, not ${name}`);
      fail(`unknown name "${name}"; use ${variable}, pi, e or a function such as ${discrete ? "u(n), delta(n), cos(n)" : "u(t), rect(t), exp(t)"}`);
    }
    fail(`unexpected "${tk.type}" at position ${tk.at + 1}`);
    return null;
  }

  function power() {
    const base = atom();
    if (peek()?.type === "^") {
      i += 1;
      const ex = unary();
      return (x) => base(x) ** ex(x);
    }
    return base;
  }

  function unary() {
    const tk = peek();
    if (tk?.type === "-") {
      i += 1;
      const v = unary();
      return (x) => -v(x);
    }
    if (tk?.type === "+") {
      i += 1;
      return unary();
    }
    return power();
  }

  function product() {
    let left = unary();
    for (;;) {
      const tk = peek();
      if (tk?.type === "*" || tk?.type === "/") {
        i += 1;
        const right = unary();
        const l = left;
        left = tk.type === "*" ? (x) => l(x) * right(x) : (x) => l(x) / right(x);
      } else if (tk && (tk.type === "num" || tk.type === "id" || tk.type === "(")) {
        const right = power(); // implicit product: 2t, 3(t+1), sin(t)cos(t)
        const l = left;
        left = (x) => l(x) * right(x);
      } else {
        return left;
      }
    }
  }

  function sum() {
    let left = product();
    while (peek()?.type === "+" || peek()?.type === "-") {
      const op = toks[i].type;
      i += 1;
      const right = product();
      const l = left;
      left = op === "+" ? (x) => l(x) + right(x) : (x) => l(x) - right(x);
    }
    return left;
  }

  try {
    const fn = sum();
    if (i < toks.length) fail(`unexpected "${toks[i].type === "id" || toks[i].type === "num" ? toks[i].value : toks[i].type}" at position ${toks[i].at + 1}`);
    return { fn };
  } catch (e) {
    return { error: cap(e.message) };
  }
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith(".") ? "" : ".");
}

const cache = new Map();
/** compileExpr with a small cache, since views rebuild signals on every render. */
export function exprFn(text, variable = "t") {
  const key = `${variable}|${text}`;
  if (!cache.has(key)) {
    if (cache.size > 200) cache.clear();
    cache.set(key, compileExpr(text, variable));
  }
  return cache.get(key);
}

/**
 * Where a typed continuous signal is worth drawing, in its own variable: where |g| is above
 * 0.1% of its peak over [−50, 50]. A signal that never dies out gets at most 20 units from where
 * it starts, with `endless` set so the view can say so.
 */
export function exprExtent(text) {
  const { fn } = exprFn(text, "t");
  if (!fn) return { extent: [-1, 1], endless: false };
  const N = 10001;
  let peak = 0;
  const vals = new Array(N);
  for (let k = 0; k < N; k += 1) {
    const v = fn(-50 + k / 100);
    vals[k] = Number.isFinite(v) ? Math.abs(v) : 0;
    peak = Math.max(peak, vals[k]);
  }
  if (!(peak > 0)) return { extent: [-1, 1], endless: false };
  let a = 0;
  let b = N - 1;
  while (vals[a] <= 1e-3 * peak) a += 1;
  while (vals[b] <= 1e-3 * peak) b -= 1;
  let lo = -50 + a / 100;
  let hi = -50 + b / 100;
  const endless = hi - lo > 20;
  if (endless) {
    if (lo <= -49.9 && hi >= 49.9) [lo, hi] = [-10, 10];
    else if (lo <= -49.9) lo = hi - 20;
    else hi = lo + 20;
  }
  if (hi - lo < 0.02) [lo, hi] = [lo - 0.5, hi + 0.5];
  return { extent: [lo, hi], endless };
}
