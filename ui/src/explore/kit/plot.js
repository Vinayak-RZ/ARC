// Shared drawing measurements. Every lesson picture uses this frame, so pictures line up side by side.
export const W = 520;
export const H = 330;
export const M = { l: 48, r: 14, t: 14, b: 38 };

export const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
export const toPath = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Evenly spaced samples of f over [a, b], as [x, f(x)]. */
export const sample = (f, a, b, n = 240) => Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, f(x)]; });

export function ticks(min, max, n = 5) {
  const raw = (max - min) / Math.max(n - 1, 1) || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(10));
  return out;
}
