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

/**
 * X(f) of a signal with no closed form, by the trapezoid rule over n points of [a, b]:
 * X(f) ≈ Σ x(tᵢ) e^(−j2πf tᵢ) Δt. Good while x is smooth on the grid and ~0 outside [a, b].
 */
export function numericTransform(x, a, b, n = 2001) {
  const dt = (b - a) / (n - 1);
  const ts = new Array(n);
  const xs = new Array(n);
  for (let i = 0; i < n; i += 1) {
    ts[i] = a + i * dt;
    xs[i] = x(ts[i]) * (i === 0 || i === n - 1 ? 0.5 : 1);
  }
  return (f) => {
    let re = 0;
    let im = 0;
    const w = -TWO_PI * f;
    for (let i = 0; i < n; i += 1) {
      if (!xs[i]) continue;
      re += xs[i] * Math.cos(w * ts[i]);
      im += xs[i] * Math.sin(w * ts[i]);
    }
    return [re * dt, im * dt];
  };
}

/**
 * Symmetries of a T-periodic x, tested on M points of one period:
 * even (bₙ = 0), odd (aₙ = 0 and a₀ = 0), half-wave x(t + T/2) = −x(t) (even harmonics vanish).
 */
export function symmetry(x, T, M = 1024) {
  let peak = 0;
  let even = 0;
  let odd = 0;
  let half = 0;
  for (let k = 0; k < M; k += 1) {
    const t = (k * T) / M;
    const v = x(t);
    const m = x(-t);
    peak = Math.max(peak, Math.abs(v));
    even = Math.max(even, Math.abs(v - m));
    odd = Math.max(odd, Math.abs(v + m));
    half = Math.max(half, Math.abs(x(t + T / 2) + v));
  }
  const tol = 1e-6 * (peak || 1);
  return { even: even < tol, odd: odd < tol, halfWave: half < tol };
}

/** H(jω) of a first-order RC filter with cutoff fc Hz, at f Hz, as [re, im]. */
export function firstOrder(kind, fc, f) {
  if (kind === "none") return [1, 0];
  const r = f / fc;
  const d = 1 + r * r;
  // Low-pass 1/(1 + jr); high-pass jr/(1 + jr).
  return kind === "lowpass" ? [1 / d, -r / d] : [(r * r) / d, r / d];
}

/** A series after the filter: each harmonic scaled by |H(jnω₀)| and turned by ∠H. */
export function filterSeries({ a0, harmonics, f0 }, kind, fc) {
  if (kind === "none") return { a0, harmonics, f0 };
  return {
    a0: a0 * firstOrder(kind, fc, 0)[0],
    f0,
    harmonics: harmonics.map((h) => {
      const [hr, hi] = firstOrder(kind, fc, h.n * f0);
      // (an − j bn) is the phasor of an·cos + bn·sin; multiply it by H.
      const re = h.an * hr + h.bn * hi;
      const im = -h.bn * hr + h.an * hi;
      const an = clean(re);
      const bn = clean(-im);
      return { n: h.n, an, bn, amp: Math.hypot(an, bn), phase: Math.atan2(-bn, an) };
    }),
  };
}

/** Smallest B with ∫₋B^B |X|² df ≥ share·total, from a symmetric |X(f)| sampled on fs. */
export function essentialBandwidth(fs, mags, total, share = 0.95) {
  const mid = fs.findIndex((f) => f >= 0);
  if (mid < 0 || !(total > 0)) return NaN;
  let acc = 0;
  for (let k = mid + 1; k < fs.length; k += 1) {
    const df = fs[k] - fs[k - 1];
    // Both sides of 0: |X(−f)| = |X(f)| for a real signal.
    acc += 2 * 0.5 * (mags[k] ** 2 + mags[k - 1] ** 2) * df;
    if (acc >= share * total) return fs[k];
  }
  return NaN;
}

/**
 * Rebuild x(t) from samples xs at times ts (spacing 1/fs):
 * "zoh" holds each sample for Tₛ, "foh" joins them with straight lines, "ideal" uses sinc interpolation.
 */
export function reconstruct(method, tn, xs, fs, t) {
  if (!tn.length) return 0;
  const k = Math.floor((t - tn[0]) * fs + 1e-9);
  if (method === "zoh") return k < 0 || k >= xs.length ? 0 : xs[k];
  if (method === "foh") {
    if (k < 0 || k >= xs.length - 1) return k === xs.length - 1 ? xs[k] : 0;
    const p = (t - tn[k]) * fs;
    return xs[k] + p * (xs[k + 1] - xs[k]);
  }
  let s = 0;
  for (let i = 0; i < xs.length; i += 1) s += xs[i] * sincN(fs * (t - tn[i]));
  return s;
}

/** |H(f)| of the hold, relative to the ideal reconstruction filter's gain Tₛ: |sinc(f/fₛ)|, squared for first order. */
export function holdResponse(method, f, fs) {
  if (method === "ideal") return Math.abs(f) < fs / 2 ? 1 : 0;
  const s = Math.abs(sincN(f / fs));
  return method === "zoh" ? s : s * s;
}

function sincN(x) {
  return Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

/**
 * Add the exact coefficients of impulses w·δ(t − t₀) in one period (0 ≤ t₀ < T) to a series:
 * a₀ += w/T, aₙ += (2w/T)·cos(2πn t₀/T), bₙ += (2w/T)·sin(2πn t₀/T). add_series_impulses in compute.py.
 */
export function addSeriesImpulses(c, imps, T) {
  if (!imps.length) return c;
  const a0 = c.a0 + imps.reduce((s, p) => s + p.w, 0) / T;
  const harmonics = c.harmonics.map(({ n, an, bn }) => {
    let a = an;
    let b = bn;
    for (const { t, w } of imps) {
      a += ((2 * w) / T) * Math.cos((TWO_PI * n * t) / T);
      b += ((2 * w) / T) * Math.sin((TWO_PI * n * t) / T);
    }
    a = clean(a);
    b = clean(b);
    return { n, an: a, bn: b, amp: Math.hypot(a, b), phase: Math.atan2(-b, a) };
  });
  return { ...c, a0: clean(a0), harmonics };
}

/** Σ w·e^(−j2πf t₀) as [re, im]: the exact transform of impulses w·δ(t − t₀). */
export function impulseTransform(imps) {
  return (f) => {
    let re = 0;
    let im = 0;
    for (const { t, w } of imps) {
      re += w * Math.cos(-TWO_PI * f * t);
      im += w * Math.sin(-TWO_PI * f * t);
    }
    return [re, im];
  };
}

/** Sampled impulses: each w·δ(t − t₀) adds w·fs to the sample nearest t₀. deposit_impulses in compute.py. */
export function depositImpulses(samples, sampleT, fs, imps) {
  const out = [...samples];
  for (const { t, w } of imps) {
    const k = Math.floor((t - sampleT[0]) * fs + 0.5);
    if (k >= 0 && k < out.length) out[k] += w * fs;
  }
  return out;
}
