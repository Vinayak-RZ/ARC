// The small amount of control theory behind the Explore view. Polynomials are highest power first.

export function polymul(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
  return out;
}

const pad = (p, n) => [...new Array(Math.max(0, n - p.length)).fill(0), ...p];
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const evalAt = (p, s) => p.reduce((acc, c) => { const m = cmul(acc, s); return [m[0] + c, m[1]]; }, [0, 0]);

/** All roots of a polynomial (Durand-Kerner), as [real, imaginary]. */
export function roots(p) {
  const c = p.map((x) => x / p[0]);
  const n = c.length - 1;
  const size = 1 + Math.max(...c.slice(1).map(Math.abs));
  let z = Array.from({ length: n }, (_, i) => [size * Math.cos((2 * Math.PI * i) / n + 0.4), size * Math.sin((2 * Math.PI * i) / n + 0.4)]);
  for (let it = 0; it < 500; it += 1) {
    let moved = 0;
    z = z.map((zi, i) => {
      const den = z.reduce((acc, zj, j) => (j === i ? acc : cmul(acc, [zi[0] - zj[0], zi[1] - zj[1]])), [1, 0]);
      const d = cdiv(evalAt(c, zi), den);
      moved = Math.max(moved, Math.hypot(...d));
      return [zi[0] - d[0], zi[1] - d[1]];
    });
    if (moved < 1e-12) break;
  }
  return z.map(([re, im]) => [re, Math.abs(im) < 1e-6 ? 0 : im]);
}

/** Poles of the loop once feedback is closed: den + K num = 0. */
export function closedLoopPoles({ num, den }, K) {
  const n = pad(num, den.length);
  return roots(den.map((d, i) => d + K * n[i]));
}

/** Step response of unity feedback around K num/den, with an exact delay in the loop. */
export function closedLoopStep({ num, den }, K, { delay = 0, tEnd = 10, points = 400 } = {}) {
  const n = den.length - 1;
  const a = den.slice(1).map((x) => x / den[0]);
  const b = pad(num, n).map((x) => (x * K) / den[0]);
  const sub = 8;
  const h = tEnd / (points * sub);
  const out = (x) => b.reduce((s, bi, i) => s + bi * x[n - 1 - i], 0);
  const past = [];
  const outputAt = (t) => {
    if (t <= 0) return 0;
    const i = Math.min(past.length - 1, Math.floor(t / h));
    const next = past[Math.min(past.length - 1, i + 1)];
    return past[i] + (next - past[i]) * (t / h - i);
  };
  const deriv = (x, t) => {
    const u = delay > 0 ? (t < delay ? 0 : 1 - outputAt(t - delay)) : 1 - out(x);
    const dx = x.slice(1);
    dx.push(u - a.reduce((s, ai, i) => s + ai * x[n - 1 - i], 0));
    return dx;
  };
  const step = (x, k, f) => x.map((v, i) => v + k[i] * f);
  let x = new Array(n).fill(0);
  const series = [[0, 0]];
  for (let i = 0; i < points * sub; i += 1) {
    past.push(out(x));
    const t = i * h;
    const k1 = deriv(x, t);
    const k2 = deriv(step(x, k1, h / 2), t + h / 2);
    const k3 = deriv(step(x, k2, h / 2), t + h / 2);
    const k4 = deriv(step(x, k3, h), t + h);
    x = x.map((v, j) => v + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    const y = out(x);
    if ((i + 1) % sub === 0) series.push([(i + 1) * h, y]);
    if (!Number.isFinite(y) || Math.abs(y) > 1e4) break;
  }
  return series;
}

/** Step response of a pole pair at re ± j im, scaled to settle at 1. */
export function pairStep(re, im, { tEnd = 6, points = 400 } = {}) {
  return Array.from({ length: points + 1 }, (_, i) => {
    const t = (tEnd * i) / points;
    const swing = im > 1e-6 ? (re / im) * Math.sin(im * t) : re * t;
    return [t, 1 - Math.exp(re * t) * (Math.cos(im * t) - swing)];
  });
}

/** Overshoot (percent of the final value) and 2 percent settling time (null if still moving at the end). */
export function measure(series, final) {
  const peak = series.reduce((m, p) => (p[1] > m[1] ? p : m), series[0]);
  let settle = 0;
  for (let i = series.length - 1; i >= 0; i -= 1) {
    if (Math.abs(series[i][1] - final) > 0.02 * Math.abs(final)) {
      settle = i === series.length - 1 ? null : series[i + 1][0];
      break;
    }
  }
  return { overshoot: Math.max(0, (peak[1] / final - 1) * 100), peak, settle };
}

/** Gain (dB) and phase (degrees, unwrapped) of K num/den with a delay. */
export function bode({ num, den }, K, { delay = 0, from = -1, to = 2, points = 600 } = {}) {
  let last = null;
  return Array.from({ length: points + 1 }, (_, i) => {
    const w = 10 ** (from + ((to - from) * i) / points);
    const v = cdiv(evalAt(num, [0, w]), evalAt(den, [0, w]));
    let ph = (Math.atan2(v[1], v[0]) * 180) / Math.PI;
    if (last === null) { if (ph > 0) ph -= 360; } else ph += 360 * Math.round((last - ph) / 360);
    last = ph;
    return { w, db: 20 * Math.log10(K * Math.hypot(...v)), phase: ph - (w * delay * 180) / Math.PI };
  });
}

/** Phase to spare (degrees) and how many times the gain could grow, read off the curves. */
export function margins(curve) {
  const cross = (key, level) => {
    for (let i = 1; i < curve.length; i += 1) {
      const [p, q] = [curve[i - 1], curve[i]];
      if (p[key] >= level && q[key] < level) {
        const f = (p[key] - level) / (p[key] - q[key]);
        const mix = (k) => p[k] + f * (q[k] - p[k]);
        return { w: 10 ** (Math.log10(p.w) + f * (Math.log10(q.w) - Math.log10(p.w))), db: mix("db"), phase: mix("phase") };
      }
    }
    return null;
  };
  const g = cross("db", 0);
  const p = cross("phase", -180);
  return { wg: g?.w ?? null, pm: g ? 180 + g.phase : null, wp: p?.w ?? null, gm: p ? 10 ** (-p.db / 20) : null };
}

/** Lead (Ts+1)/(aTs+1) that adds `degrees` of phase at frequency w. */
export function lead(degrees, w) {
  const s = Math.sin((degrees * Math.PI) / 180);
  const a = (1 - s) / (1 + s);
  const T = 1 / (w * Math.sqrt(a));
  return { num: [T, 1], den: [a * T, 1], a, T };
}

export const series = (g, d) => ({ num: polymul(g.num, d.num), den: polymul(g.den, d.den) });
