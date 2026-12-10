/**
 * Signal library for the Signals Studio.
 *
 * Every signal is a unit shape g(u) transformed as
 *   x(t) = A · g(σ · (t − t0) / w),   σ = −1 when reversed.
 * Aperiodic shapes with a finite Fourier transform also carry G(f), so
 *   X(f) = A · w · G(σ · w · f) · e^(−j2πf·t0).
 * Periodic shapes have period 1 in u, so w is the period T and f0 = 1/w.
 */

const PI = Math.PI;

export function sinc(x) {
  if (Math.abs(x) < 1e-12) return 1;
  return Math.sin(PI * x) / (PI * x);
}

const step = (u) => (u > 0 ? 1 : u === 0 ? 0.5 : 0);
const frac = (u) => u - Math.floor(u);

/** g: unit shape. G: its transform as [re, im], or absent when not a finite function. */
export const SHAPES = {
  rect: {
    label: "Rectangle",
    g: (u) => (Math.abs(u) < 0.5 ? 1 : Math.abs(u) === 0.5 ? 0.5 : 0),
    G: (f) => [sinc(f), 0],
  },
  tri: {
    label: "Triangle pulse",
    g: (u) => Math.max(0, 1 - Math.abs(u)),
    G: (f) => [sinc(f) ** 2, 0],
  },
  gaussian: {
    label: "Gaussian",
    g: (u) => Math.exp(-PI * u * u),
    G: (f) => [Math.exp(-PI * f * f), 0],
  },
  exp: {
    label: "Decaying exponential",
    g: (u) => (u >= 0 ? Math.exp(-u) * (u === 0 ? 0.5 : 1) : 0),
    G: (f) => {
      const w = 2 * PI * f;
      const d = 1 + w * w;
      return [1 / d, -w / d];
    },
  },
  sinc: {
    label: "Sinc",
    g: (u) => sinc(u),
    G: (f) => [Math.abs(f) < 0.5 ? 1 : Math.abs(f) === 0.5 ? 0.5 : 0, 0],
  },
  step: { label: "Unit step", g: step },
  ramp: { label: "Ramp", g: (u) => (u > 0 ? u : 0) },
  sine: { label: "Sine", periodic: true, g: (u) => Math.sin(2 * PI * u) },
  cosine: { label: "Cosine", periodic: true, g: (u) => Math.cos(2 * PI * u) },
  square: {
    label: "Square wave",
    periodic: true,
    g: (u) => {
      const p = frac(u);
      return p === 0 || p === 0.5 ? 0 : p < 0.5 ? 1 : -1;
    },
  },
  triangle: {
    label: "Triangle wave",
    periodic: true,
    g: (u) => (2 / PI) * Math.asin(Math.sin(2 * PI * u)),
  },
  sawtooth: {
    label: "Sawtooth",
    periodic: true,
    g: (u) => {
      const p = frac(u + 0.5);
      return p === 0 ? 0 : 2 * p - 1;
    },
  },
  half_rect_sine: { label: "Half-wave rectified sine", periodic: true, g: (u) => Math.max(0, Math.sin(2 * PI * u)) },
  full_rect_sine: { label: "Full-wave rectified sine", periodic: true, g: (u) => Math.abs(Math.sin(2 * PI * u)) },
};

export const DEFAULT_PARAMS = { amp: 1, width: 1, shift: 0, reverse: false };

/** Build x(t) for a shape id and { amp, width, shift, reverse }. */
export function makeSignal(shape, params = {}) {
  const def = SHAPES[shape];
  if (!def) throw new Error(`unknown signal: ${shape}`);
  const { amp, width, shift, reverse } = { ...DEFAULT_PARAMS, ...params };
  if (!(width > 0)) throw new Error("width must be positive");
  const sigma = reverse ? -1 : 1;
  return (t) => amp * def.g((sigma * (t - shift)) / width);
}

/**
 * Closed-form X(f) as [re, im] for a shape with a finite transform, else null.
 * Time scaling stretches the spectrum by 1/w; a shift adds linear phase.
 */
export function transformOf(shape, params = {}) {
  const def = SHAPES[shape];
  if (!def?.G) return null;
  const { amp, width, shift, reverse } = { ...DEFAULT_PARAMS, ...params };
  const sigma = reverse ? -1 : 1;
  return (f) => {
    const [gr, gi] = def.G(sigma * width * f);
    const k = amp * width;
    const ph = -2 * PI * f * shift;
    const c = Math.cos(ph);
    const s = Math.sin(ph);
    return [k * (gr * c - gi * s), k * (gr * s + gi * c)];
  };
}

// Where each aperiodic unit shape g(u) is worth drawing, in u. Step and ramp never end, so they get a
// few units after the edge; the exponential is below 1e-3 after u = 7.
const EXTENT = { rect: [-0.5, 0.5], tri: [-1, 1], gaussian: [-1.5, 1.5], exp: [0, 7], sinc: [-6, 6], step: [0, 4], ramp: [0, 4] };

/** [t_lo, t_hi] where x(t) is worth drawing, for { shape, width, shift, reverse }. */
export function support(shape, params = {}) {
  const [u0, u1] = EXTENT[shape] || [-1, 1];
  const { width, shift, reverse } = { ...DEFAULT_PARAMS, ...params };
  const ends = [u0, u1].map((u) => shift + (reverse ? -u : u) * width);
  return [Math.min(...ends), Math.max(...ends)];
}

/** Sample f on n points over [a, b]. */
export function linspace(a, b, n) {
  if (n < 2) return [a];
  const out = new Array(n);
  const d = (b - a) / (n - 1);
  for (let i = 0; i < n; i += 1) out[i] = a + i * d;
  return out;
}
