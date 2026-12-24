/**
 * Exact answers for signals that never end; the twin of
 * src/electrical_engineer/signals_studio/exact.py (parity.json checks the two agree).
 *
 * A window cuts a signal such as u(t) short, and every number read off the cut signal is then wrong.
 * Most typed signals are, between their breakpoints, sums of c·t^n·e^(σt), so nothing needs cutting:
 * - pieces: a formula as [{ a, b, ms }] over the whole time axis, or null outside that library.
 * - transform / dtft: X(jω) and X(e^jΩ) in closed form (the finite part, for a signal that stays bounded).
 * - filterOutput: the output of H(s) with simple poles: values, peak and energy over all time.
 * Endless says, in words a student can use, why there is no finite answer.
 */
import { Unsupported, constOf, linear, modes, parseAst } from "./sdomain.js";

const TINY = 1e-12;
const LINE = 1e-9; // closer than this to a spectral line counts as on it

export class Endless extends Error {}

export const whyGrows = (name) => `${name} grows without limit, so it has no Fourier transform.`;
export const whyLine = (name) => `${name} never ends, and part of it sits at exactly this frequency: the spectrum has an impulse here, not a finite value.`;
export const whyCut = (name) => `${name} never ends and the studio has no exact formula for it. Cutting it short would give a wrong number, so none is shown.`;

// --- complex numbers as [re, im] ---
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
const comb = (n, k) => {
  let c = 1;
  for (let j = 1; j <= k; j += 1) c = (c * (n - k + j)) / j;
  return Math.round(c);
};

// --- formula → pieces ---

// Where each piecewise function changes formula, in its own argument.
const BREAKS = { u: [0], step: [0], ramp: [0], r: [0], abs: [0], sgn: [0], sign: [0], rect: [-0.5, 0.5], tri: [-1, 0, 1], delta: [0], d: [0] };
const needsLinear = (name) => new Unsupported(`${name}() needs an argument a·t + b`);

function breaks(node, out) {
  if (node[0] === "call" && BREAKS[node[1]] && constOf(node[2]) === null) {
    const inner = [];
    breaks(node[2], inner);
    const lin = linear(node[2]);
    if (inner.length || lin === null || lin[0] === 0) throw needsLinear(node[1]);
    for (const b of BREAKS[node[1]]) out.push((b - lin[1]) / lin[0]);
    return;
  }
  for (const child of node.slice(1)) if (Array.isArray(child)) breaks(child, out);
}

const num = (v) => ["num", v];
const isZero = (n) => n[0] === "num" && n[1] === 0;

/** The formula that holds around t = at, with no piecewise function left in it. */
function resolve(node, at, discrete) {
  const k = node[0];
  if (k === "num" || k === "var") return node;
  if (k === "neg") return ["neg", resolve(node[1], at, discrete)];
  if (k === "call") {
    const name = node[1];
    const arg = resolve(node[2], at, discrete);
    if (!BREAKS[name]) return ["call", name, arg];
    const c = constOf(arg);
    const lin = c !== null ? [0, c] : linear(arg);
    if (lin === null) throw needsLinear(name);
    const v = c !== null ? c : lin[0] * at + lin[1];
    if (name === "u" || name === "step") return num(v > 0 || (discrete && v === 0) ? 1 : v === 0 ? 0.5 : 0);
    if (name === "sgn" || name === "sign") return num(Math.sign(v) || 0);
    if (name === "ramp" || name === "r") return v > 0 ? arg : num(0);
    if (name === "abs") return v > 0 ? arg : ["neg", arg];
    if (name === "rect") return num(Math.abs(v) < 0.5 ? 1 : Math.abs(v) === 0.5 ? 0.5 : 0);
    if (name === "tri") return Math.abs(v) >= 1 ? num(0) : v > 0 ? ["-", num(1), arg] : ["+", num(1), arg];
    return num(c === 0 ? 1 : 0); // delta[n], between its samples
  }
  const a = resolve(node[1], at, discrete);
  const b = resolve(node[2], at, discrete);
  if (k === "*" && (isZero(a) || isZero(b))) return num(0);
  if (k === "/" && isZero(a)) return a;
  if (k === "^" && discrete) {
    const base = constOf(a);
    // (−r)^n = r^n·cos(πn) at whole n
    if (base !== null && base < 0 && constOf(b) === null) return ["*", ["^", num(-base), b], ["call", "cos", ["*", num(Math.PI), b]]];
  }
  return [k, a, b];
}

/** The formula on every interval between its breakpoints, over the whole axis; null outside the library. */
export function pieces(text, variable = "t") {
  try {
    const tree = parseAst(text, variable);
    const found = [];
    breaks(tree, found);
    found.sort((p, q) => p - q);
    const edges = [-Infinity];
    for (const b of found) {
      const last = edges[edges.length - 1];
      if (last === -Infinity || b - last > 1e-9 * Math.max(1, Math.abs(b))) edges.push(b);
    }
    edges.push(Infinity);
    return edges.slice(1).map((b, i) => {
      const a = edges[i];
      const mid = a === -Infinity ? (b === Infinity ? 0 : b - 1) : b === Infinity ? a + 1 : (a + b) / 2;
      return { a, b, ms: modes(resolve(tree, mid, variable === "n")) };
    });
  } catch (e) {
    if (e instanceof Unsupported || e instanceof SyntaxError) return null;
    throw e;
  }
}

/** Does this last piece go on without dying out? */
export const forever = (ms) => ms.some((m) => m.a[0] > -TINY);

// --- integrals of t^n·e^(st) ---

/** Antiderivative of t^n·e^(st), s ≠ 0. */
function anti(n, s, t) {
  let acc = [0, 0];
  let f = 1;
  let sk = s;
  for (let k = 0; k <= n; k += 1) {
    acc = add(acc, div([(k % 2 ? -1 : 1) * f * t ** (n - k), 0], sk));
    f *= n - k;
    sk = mul(sk, s);
  }
  return mul(acc, cexp([s[0] * t, s[1] * t]));
}

/** ∫_a^b t^n·e^(st) dt; an infinite end adds nothing (the caller has checked it dies out or only oscillates). */
export function integral(n, s, a, b) {
  if (a !== -Infinity && b !== Infinity && cabs(s) * Math.max(Math.abs(a), Math.abs(b)) < 1) {
    let acc = [0, 0];
    let sj = [1, 0];
    for (let j = 0; j < 24; j += 1) {
      const m = n + j + 1;
      acc = add(acc, scale(sj, (b ** m - a ** m) / m));
      sj = scale(mul(sj, s), 1 / (j + 1));
    }
    return acc;
  }
  return sub(b === Infinity ? [0, 0] : anti(n, s, b), a === -Infinity ? [0, 0] : anti(n, s, a));
}

/** X(jω) = ∫ x(t)·e^(−jωt) dt in closed form, as [re, im]. */
export function transform(ps, w, name = "x(t)") {
  let acc = [0, 0];
  for (const { a, b, ms } of ps) {
    for (const { n, a: sig, c } of ms) {
      if ((b === Infinity && sig[0] > TINY) || (a === -Infinity && sig[0] < -TINY)) throw new Endless(whyGrows(name));
      const s = [sig[0], sig[1] - w];
      if ((b === Infinity || a === -Infinity) && cabs(s) < LINE) throw new Endless(whyLine(name));
      acc = add(acc, mul(c, integral(n, s, a, b)));
    }
  }
  return acc;
}

// --- discrete time ---

/** Σ_{n ≥ start} n^k·q^n (|q| ≤ 1, q ≠ 1). */
function geometric(k, q, start) {
  const one = sub([1, 0], q);
  const sums = [div([1, 0], one)];
  for (let j = 1; j <= k; j += 1) {
    let acc = [0, 0];
    for (let i = 0; i < j; i += 1) acc = add(acc, scale(sums[i], comb(j, i)));
    sums.push(mul(div(q, one), acc));
  }
  let acc = [0, 0];
  for (let j = 0; j <= k; j += 1) acc = add(acc, scale(sums[j], comb(k, j) * start ** (k - j)));
  const r = Math.log(cabs(q));
  const th = Math.atan2(q[1], q[0]);
  return mul(cexp([r * start, th * start]), acc);
}

const MAX_HEAD = 5000;

/** Σ_{n ≥ n0} x[n]·e^(−jΩn): the samples up to the last breakpoint, then the endless tail in closed form. */
export function dtft(ps, x, n0, n1, omega, name = "x[n]") {
  let stop;
  let ms = [];
  if (ps === null) {
    for (let n = n1 + 1; n <= n1 + 400; n += 1) if (Math.abs(x(n)) > 1e-12) throw new Endless(whyCut(name));
    stop = n1 + 1;
  } else {
    const last = ps[ps.length - 1];
    ms = last.ms;
    stop = last.a === -Infinity ? n0 : Math.max(n0, Math.floor(last.a) + 1);
    if (stop - n0 > MAX_HEAD) throw new Endless(whyCut(name));
  }
  let acc = [0, 0];
  for (let n = n0; n < stop; n += 1) acc = add(acc, scale(cexp([0, -omega * n]), x(n)));
  for (const { n: k, a: sig, c } of ms) {
    if (sig[0] > TINY) throw new Endless(whyGrows(name));
    const q = cexp([sig[0], sig[1] - omega]);
    if (cabs(sub([1, 0], q)) < LINE) throw new Endless(whyLine(name));
    acc = add(acc, mul(c, geometric(k, q, stop)));
  }
  return acc;
}

// --- the output of a filter ---

/** Poles made distinct: m equal ones are spread evenly about where they were, by 1e-4 (relative). */
function split(poles) {
  return poles.map((p, i) => {
    const same = [];
    poles.forEach((q, j) => {
      if (cabs(sub(q, p)) < 1e-9 * Math.max(1, cabs(p))) same.push(j);
    });
    return same.length > 1 ? [p[0] + (same.indexOf(i) - (same.length - 1) / 2) * 1e-4 * cabs(p), p[1]] : p;
  });
}

/** Add up terms with the same n and σ. */
function combine(ms) {
  const out = new Map();
  for (const m of ms) {
    const a = m.a.map((v) => Number(v.toFixed(12)));
    const key = `${m.n},${a}`;
    const o = out.get(key);
    if (o) o.c = add(o.c, m.c);
    else out.set(key, { n: m.n, a, c: m.c });
  }
  return [...out.values()].filter((m) => m.c[0] !== 0 || m.c[1] !== 0);
}

/** The same sum written in t' = t − a. */
function local(ms, a) {
  const out = [];
  for (const { n, a: sig, c } of ms) {
    const e = mul(c, cexp(scale(sig, a)));
    for (let k = 0; k <= n; k += 1) out.push({ n: k, a: sig, c: scale(e, comb(n, k) * a ** (n - k)) });
  }
  return combine(out);
}

function value(ms, t) {
  let acc = 0;
  for (const { n, a, c } of ms) {
    const m = Math.exp(a[0] * t) * (n ? t ** n : 1);
    acc += m * (c[0] * Math.cos(a[1] * t) - c[1] * Math.sin(a[1] * t));
  }
  return acc;
}

/**
 * y = h * x for H(s) = d + Σ r_i/(s − p_i), every p_i in the left half-plane, exactly (FilterOutput in
 * exact.py). Returns { at(t), energy(), peak(), starts }.
 */
export function filterOutput({ zeros, poles, gain }, ps) {
  const qs = split(poles);
  const rs = qs.map((q, i) => {
    let nu = [gain, 0];
    for (const z of zeros) nu = mul(nu, sub(q, z));
    let de = [1, 0];
    qs.forEach((o, j) => {
      if (j !== i) de = mul(de, sub(q, o));
    });
    return div(nu, de);
  });
  const d = zeros.length === poles.length ? gain : 0;
  const state = qs.map(() => [0, 0]);
  const out = ps.map(({ a, b, ms }) => {
    const origin = a !== -Infinity ? a : b !== Infinity ? b : 0;
    const x = local(ms, origin);
    const own = [];
    const forced = d ? x.map((m) => ({ n: m.n, a: m.a, c: scale(m.c, d) })) : [];
    qs.forEach((q, i) => {
      const part = [];
      for (const { n, a: sig, c } of x) {
        const s = sub(sig, q);
        if (a === -Infinity && s[0] <= TINY) throw new Endless("x(t) was already so large before the window that the output is not finite.");
        if (cabs(s) < 1e-7 * Math.max(1, cabs(q))) {
          part.push({ n: n + 1, a: q, c: scale(c, 1 / (n + 1)) });
          continue;
        }
        let f = 1;
        let sk = s;
        for (let k = 0; k <= n; k += 1) {
          part.push({ n: n - k, a: sig, c: div(scale(c, (k % 2 ? -1 : 1) * f), sk) });
          f *= n - k;
          sk = mul(sk, s);
        }
      }
      const at0 = part.reduce((acc, m) => (m.n === 0 ? add(acc, m.c) : acc), [0, 0]);
      for (const m of part) forced.push({ n: m.n, a: m.a, c: mul(rs[i], m.c) });
      const z = a !== -Infinity ? sub(state[i], at0) : [0, 0];
      if (z[0] || z[1]) own.push({ n: 0, a: q, c: mul(rs[i], z) });
      if (b !== Infinity) {
        const L = b - origin;
        state[i] = part.reduce((acc, m) => add(acc, scale(mul(m.c, cexp(scale(m.a, L))), m.n ? L ** m.n : 1)), mul(z, cexp(scale(q, L))));
      }
    });
    return { a, b, origin, own, forced: combine(forced) };
  });

  // What cancels to rounding error, e.g. a step's level behind a high-pass.
  const nil = 1e-9 * Math.max(0, ...out.flatMap((p) => [...p.own, ...p.forced]).map((m) => cabs(m.c)));
  // [never dies, grows without limit] at one end of time.
  const growth = (piece, sign) => {
    const stays = piece.forced.filter((m) => sign * m.a[0] > -TINY && cabs(m.c) > nil);
    return [stays.length > 0, stays.some((m) => m.n > 0 || sign * m.a[0] > TINY)];
  };
  const ends = () => [growth(out[out.length - 1], 1), growth(out[0], -1)];

  return {
    starts: ps[0].ms.length === 0,
    at(t) {
      const p = out.find((q) => t >= q.a && t < q.b);
      return value(p.own, t - p.origin) + value(p.forced, t - p.origin);
    },
    /** ∫ y² dt over all time; Infinity when y never dies out. */
    energy() {
      if (ends().some(([stays]) => stays)) return Infinity;
      let acc = 0;
      for (const { a, b, origin, own, forced } of out) {
        const ms = combine([...own, ...forced]).filter((m) => cabs(m.c) > nil || Math.abs(m.a[0]) > TINY);
        const lo = a === -Infinity ? a : a - origin;
        const hi = b === Infinity ? b : b - origin;
        for (let i = 0; i < ms.length; i += 1) {
          for (let j = i; j < ms.length; j += 1) {
            acc += (i === j ? 1 : 2) * mul(mul(ms[i].c, ms[j].c), integral(ms[i].n + ms[j].n, add(ms[i].a, ms[j].a), lo, hi))[0];
          }
        }
      }
      return Math.max(0, acc);
    },
    /** The largest |y| over all time (the level it settles to counts); Infinity when y grows without limit. */
    peak() {
      if (ends().some(([, grows]) => grows)) return Infinity;
      let best = 0;
      for (const { a, b, origin, own, forced } of out) {
        const before = a === -Infinity;
        const length = before || b === Infinity ? Infinity : b - origin;
        const all = [...own, ...forced];
        const spans = [];
        for (const group of [own, all]) {
          if (!group.length) continue;
          const rates = group.map((m) => Math.abs(m.a[0])).filter((r) => r > TINY);
          const span = rates.length ? 14 / Math.min(...rates) : 0;
          const fast = Math.max(...group.map((m) => Math.abs(m.a[1])));
          spans.push([Math.min(length, Math.max(span, fast ? (4 * Math.PI) / fast : 0, 1e-9)), fast]);
        }
        // the filter's own modes are spent after their span; the rest moves at the input's pace
        if (spans.length === 2) spans[1][1] = Math.max(0, ...forced.map((m) => Math.abs(m.a[1])));
        for (const [span, fast] of spans) {
          const count = Math.round(Math.min(20000, Math.max(400, (40 * span * fast) / (2 * Math.PI))));
          const step = ((before ? -1 : 1) * span) / count;
          let k = 0;
          let top = -1;
          for (let i = 0; i <= count; i += 1) {
            const v = Math.abs(value(all, i * step));
            if (v > top) [k, top] = [i, v];
          }
          best = Math.max(best, top);
          let [l0, h0] = [Math.max(0, k - 1) * step, Math.min(count, k + 1) * step].sort((p, q) => p - q);
          for (let i = 0; i < 40; i += 1) {
            const m1 = l0 + (h0 - l0) / 3;
            const m2 = h0 - (h0 - l0) / 3;
            if (Math.abs(value(all, m1)) < Math.abs(value(all, m2))) l0 = m1;
            else h0 = m2;
          }
          best = Math.max(best, Math.abs(value(all, (l0 + h0) / 2)));
        }
        if (b === Infinity || before) {
          const steady = forced.filter((m) => Math.abs(m.a[0]) <= TINY && cabs(m.c) > nil);
          const tones = new Set(steady.map((m) => Math.abs(m.a[1]).toFixed(9)));
          tones.delete((0).toFixed(9));
          if (tones.size > 1) throw new Endless("x(t) never ends and mixes several frequencies, so the largest |y| is only approached, at no fixed time.");
          best = Math.max(best, steady.reduce((acc, m) => acc + cabs(m.c), 0));
        }
      }
      return best;
    },
  };
}
