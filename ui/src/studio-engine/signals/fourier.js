/** Fourier series, DFT and sampling helpers for the Signals Studio. */

const TWO_PI = 2 * Math.PI;

/**
 * Trigonometric series of a T-periodic x(t):
 *   x(t) ≈ a0 + Σ an·cos(2πn t/T) + bn·sin(2πn t/T),  n = 1..N.
 * Equally spaced samples over one period. That rule is exact for trigonometric
 * polynomials below M/2, and the library puts the mean value on each jump.
 * For jumps, the error in harmonic n is about (πn/M)²/3, so M grows with N.
 */
export function seriesCoeffs(x, T, N, M = Math.max(2048, 64 * N)) {
  const xs = new Array(M);
  for (let k = 0; k < M; k += 1) xs[k] = x((k * T) / M);
  const a0 = xs.reduce((s, v) => s + v, 0) / M;
  const harmonics = [];
  for (let n = 1; n <= N; n += 1) {
    let an = 0;
    let bn = 0;
    for (let k = 0; k < M; k += 1) {
      const th = (TWO_PI * n * k) / M;
      an += xs[k] * Math.cos(th);
      bn += xs[k] * Math.sin(th);
    }
    an = clean((2 * an) / M);
    bn = clean((2 * bn) / M);
    // an·cos + bn·sin = amp·cos(nω0t + phase)
    harmonics.push({ n, an, bn, amp: Math.hypot(an, bn), phase: Math.atan2(-bn, an) });
  }
  return { a0: clean(a0), harmonics, f0: 1 / T };
}

/** Partial sum of the series at time t. */
export function partialSum({ a0, harmonics, f0 }, t) {
  let y = a0;
  for (const { n, an, bn } of harmonics) {
    const th = TWO_PI * n * f0 * t;
    y += an * Math.cos(th) + bn * Math.sin(th);
  }
  return y;
}

/** Same shape as numpy.fft.rfft magnitudes + rfftfreq: bins 0..floor(N/2). */
export function dftMagnitude(samples, fs) {
  const N = samples.length;
  const half = Math.floor(N / 2);
  const re = new Array(half + 1).fill(0);
  const im = new Array(half + 1).fill(0);
  if ((N & (N - 1)) === 0 && N > 1) {
    const [fr, fi] = fft(samples);
    for (let k = 0; k <= half; k += 1) {
      re[k] = fr[k];
      im[k] = fi[k];
    }
  } else {
    // ponytail: O(N²) DFT for non power-of-two lengths; the studio uses power-of-two buffers.
    for (let k = 0; k <= half; k += 1) {
      for (let n = 0; n < N; n += 1) {
        const th = (-TWO_PI * k * n) / N;
        re[k] += samples[n] * Math.cos(th);
        im[k] += samples[n] * Math.sin(th);
      }
    }
  }
  const magnitude = re.map((r, k) => Math.hypot(r, im[k]));
  const freqs = magnitude.map((_, k) => (k * fs) / N);
  let dominantIndex = 0;
  for (let k = 1; k < magnitude.length; k += 1) {
    if (dominantIndex === 0 || magnitude[k] > magnitude[dominantIndex]) dominantIndex = k;
  }
  return { magnitude, freqs, dominantIndex, dominantHz: freqs[dominantIndex] };
}

/** Iterative radix-2 FFT of a real sequence whose length is a power of two. */
function fft(input) {
  const N = input.length;
  const re = input.slice();
  const im = new Array(N).fill(0);
  for (let i = 1, j = 0; i < N; i += 1) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = -TWO_PI / len;
    for (let i = 0; i < N; i += len) {
      for (let k = 0; k < len / 2; k += 1) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  return [re, im];
}

/** Apparent frequency after sampling a tone f at fs (same rule as solvers.signals.sampling_alias). */
export function aliasOf(f, fs) {
  if (!(fs > 0)) return { aliasHz: Math.abs(f), nyquistOk: false };
  return { aliasHz: Math.abs(f - fs * Math.round(f / fs)), nyquistOk: fs >= 2 * Math.abs(f) };
}

/** Samples x(n/fs) for t in [t0, t1]. */
export function sample(x, fs, t0, t1) {
  const ts = [];
  for (let n = Math.ceil(t0 * fs); n / fs <= t1 + 1e-12; n += 1) ts.push(n / fs);
  return { ts, xs: ts.map(x) };
}

function clean(v) {
  return Math.abs(v) < 1e-12 ? 0 : v;
}
