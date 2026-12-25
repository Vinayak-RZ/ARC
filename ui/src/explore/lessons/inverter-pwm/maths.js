// A four-switch inverter whose output is always +1 or -1 times the DC supply. x is the fraction of one output cycle.

/** Triangle between -1 and 1, `mf` times a cycle, rising through zero at x = 0. */
export function triangle(x, mf) {
  const p = (((x * mf + 0.25) % 1) + 1) % 1;
  return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
}

/** Flat pieces [from, to, +1 or -1] of one cycle: +1 while the sine is above the triangle. */
export function pwmPieces(m, mf) {
  const above = (x) => m * Math.sin(2 * Math.PI * x) - triangle(x, mf);
  const turns = [0];
  for (let k = 0; k < 2 * mf; k += 1) turns.push((k + 0.5) / (2 * mf));
  turns.push(1);
  const cuts = [0];
  for (let i = 1; i < turns.length; i += 1) {
    let [lo, hi] = [turns[i - 1] + 1e-12, turns[i] - 1e-12];
    const up = above(hi) > 0;
    if (above(lo) > 0 === up) continue;
    for (let n = 0; n < 45; n += 1) { const mid = (lo + hi) / 2; if (above(mid) > 0 === up) hi = mid; else lo = mid; }
    cuts.push(hi);
  }
  cuts.push(1);
  return cuts.slice(1).map((b, i) => [cuts[i], b, above((cuts[i] + b) / 2) > 0 ? 1 : -1]);
}

export const squarePieces = [[0, 0.5, 1], [0.5, 1, -1]];

/** Exact Fourier terms of a flat-piece wave: index h holds [cosine part, sine part]. */
export function harmonics(pieces, top) {
  return Array.from({ length: top + 1 }, (_, h) => {
    if (h === 0) return [0, 0];
    const w = 2 * Math.PI * h;
    return pieces.reduce(([a, b], [from, to, v]) => [a + (v * (Math.sin(w * to) - Math.sin(w * from))) / (Math.PI * h), b + (v * (Math.cos(w * from) - Math.cos(w * to))) / (Math.PI * h)], [0, 0]);
  });
}

export const size = (terms) => terms.map(([a, b]) => Math.hypot(a, b));

/** Share of a wave at `hz` that gets through an LC filter with its corner at `corner`, loaded so that it has no peak. */
export const passes = (hz, corner) => 1 / Math.sqrt(1 + (hz / corner) ** 4);

/** The same terms after that filter, including its delay. */
export function filtered(terms, f, corner) {
  return terms.map(([a, b], h) => {
    const r = (h * f) / corner;
    const [re, im] = [1 - r * r, Math.SQRT2 * r];
    const d = re * re + im * im;
    // (a - jb) / (re + j im), written back as [cosine part, sine part]
    return [(a * re - b * im) / d, (b * re + a * im) / d];
  });
}

export const waveAt = (terms, x) => terms.reduce((s, [a, b], h) => s + a * Math.cos(2 * Math.PI * h * x) + b * Math.sin(2 * Math.PI * h * x), 0);

/** Everything but the wanted wave, as a fraction of the wanted wave (total harmonic distortion). */
export function distortion(terms) {
  const s = size(terms);
  return Math.sqrt(s.slice(2).reduce((t, v) => t + v * v, 0)) / s[1];
}

/** Inductor (henry) and capacitor (farad) of that filter for a load of `ohms`. */
export function filterParts(corner, ohms) {
  const w = 2 * Math.PI * corner;
  return { L: (Math.SQRT2 * ohms) / w, C: 1 / (Math.SQRT2 * ohms * w) };
}
