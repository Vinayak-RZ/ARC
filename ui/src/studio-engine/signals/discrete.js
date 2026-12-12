/** Discrete-time Fourier analysis (Module 4.2): DTFT of a finite sequence, DTFS of a periodic one. */

const TWO_PI = 2 * Math.PI;

/** X(e^{jΩ}) = Σ x[n] e^{−jΩn} over the given samples, as [re, im]. */
export function dtft(ns, xs, omega) {
  let re = 0;
  let im = 0;
  for (let i = 0; i < ns.length; i += 1) {
    if (!xs[i]) continue;
    re += xs[i] * Math.cos(omega * ns[i]);
    im -= xs[i] * Math.sin(omega * ns[i]);
  }
  return [re, im];
}

/** DTFS of one period x[0..N₀−1]: D_r = (1/N₀) Σ x[n] e^{−j r Ω₀ n}, r = 0..N₀−1, Ω₀ = 2π/N₀. */
export function dtfs(period) {
  const N = period.length;
  return Array.from({ length: N }, (_, r) => {
    let re = 0;
    let im = 0;
    for (let n = 0; n < N; n += 1) {
      re += period[n] * Math.cos((TWO_PI * r * n) / N);
      im -= period[n] * Math.sin((TWO_PI * r * n) / N);
    }
    re /= N;
    im /= N;
    return { r, re: clean(re), im: clean(im), mag: clean(Math.hypot(re, im)) };
  });
}

/**
 * Is cos(Ω₀n) periodic? Only when Ω₀/2π is a ratio m/N₀ of whole numbers; then N₀ (in lowest
 * terms) is the period. Searched up to N₀ = maxN; anything else is reported as not periodic.
 */
export function discretePeriod(omega0, maxN = 1000) {
  const ratio = Math.abs(omega0) / TWO_PI;
  if (ratio < 1e-12) return { periodic: true, N0: 1, m: 0 };
  for (let N = 1; N <= maxN; N += 1) {
    const m = Math.round(ratio * N);
    if (m > 0 && Math.abs(ratio * N - m) < 1e-9 * N) return { periodic: true, N0: N, m };
  }
  return { periodic: false };
}

function clean(v) {
  return Math.abs(v) < 1e-12 ? 0 : v;
}
