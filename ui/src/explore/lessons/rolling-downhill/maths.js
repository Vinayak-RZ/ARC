/** Gradient descent: `steps` moves against the slope from `from`, stopping early if it runs away. */
export function descend(slope, from, rate, steps) {
  const path = [from];
  for (let i = 0; i < steps; i += 1) {
    const w = path.at(-1);
    const g = slope(w);
    const next = Array.isArray(w) ? w.map((v, k) => v - rate * g[k]) : w - rate * g;
    path.push(next);
    if (Math.hypot(...[next].flat()) > 1e3) break;
  }
  return path;
}

/** One bowl, lowest at 3. */
export const bowl = { at: 3, loss: (w) => (w - 3) ** 2 / 2, slope: (w) => w - 3, far: (w) => Math.abs(w - 3) };

/** A valley over two inputs with a curve of `a` along it and `b` across it, lowest at (0, 0). */
export const valley = (a, b) => ({ loss: ([x, y]) => (a * x * x + b * y * y) / 2, slope: ([x, y]) => [a * x, b * y] });

/** Two dips, the left one deeper. */
export const hills = { loss: (w) => (w * w - 4) ** 2 / 16 + 0.3 * w + 1, slope: (w) => (w * (w * w - 4)) / 4 + 0.3 };
/** The top of the ridge between them. */
export const RIDGE = (() => { let [lo, hi] = [0, 1.15]; for (let i = 0; i < 60; i += 1) { const m = (lo + hi) / 2; if (hills.slope(m) > 0) lo = m; else hi = m; } return lo; })();

/** First step at which `far` drops below `share` of where it began, or null. */
export function arrives(path, share, far) {
  const limit = share * far(path[0]);
  const i = path.findIndex((_, k) => path.slice(k).every((w) => far(w) <= limit));
  return i < 0 ? null : i;
}
