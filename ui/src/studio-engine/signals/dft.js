/** N-point DFT of x[0..L−1] with N − L zeros of padding (dft_model in signals_studio/compute.py). */
import { typedFn } from "./lti.js";

const TWO_PI = 2 * Math.PI;

/** { xs, padded, mags, k }: k is the strongest non-DC bin among 1..N/2 (the first, within 1e-12). */
export function dftModel(expr, L, N) {
  const g = typedFn(expr, "n");
  const xs = Array.from({ length: L }, (_, n) => g(n));
  const padded = [...xs, ...new Array(Math.max(0, N - L)).fill(0)];
  const mags = Array.from({ length: N }, (_, k) => {
    let re = 0;
    let im = 0;
    for (let n = 0; n < L; n += 1) {
      re += xs[n] * Math.cos((TWO_PI * k * n) / N);
      im -= xs[n] * Math.sin((TWO_PI * k * n) / N);
    }
    return Math.hypot(re, im);
  });
  let k = N > 1 ? 1 : 0;
  let best = -1;
  for (let i = 1; i <= Math.floor(N / 2); i += 1) {
    if (mags[i] > best + 1e-12) {
      k = i;
      best = mags[i];
    }
  }
  return { xs, padded, mags, k };
}
