// Sine series of three odd waves that repeat every 1 and swing between -1 and 1.

/** Size of harmonic n (signed) in each wave. */
export const harmonic = {
  square: (n) => (n % 2 ? 4 / (Math.PI * n) : 0),
  triangle: (n) => (n % 2 ? (8 / (Math.PI * n) ** 2) * ((n - 1) % 4 === 0 ? 1 : -1) : 0),
  saw: (n) => (2 / (Math.PI * n)) * (n % 2 ? 1 : -1),
};
export const wave = {
  square: (t) => ((((t % 1) + 1) % 1) < 0.5 ? 1 : -1),
  triangle: (t) => { const u = (((t + 0.25) % 1) + 1) % 1; return u < 0.5 ? 4 * u - 1 : 3 - 4 * u; },
  saw: (t) => 2 * ((((t + 0.5) % 1) + 1) % 1) - 1,
};
/** The first `count` harmonics added up at time t. */
export function partial(kind, count, t) {
  let y = 0;
  for (let n = 1; n <= count; n += 1) y += harmonic[kind](n) * Math.sin(2 * Math.PI * n * t);
  return y;
}
/** Harmonics up to `count` that are not zero. */
export const used = (kind, count) => Array.from({ length: count }, (_, i) => i + 1).filter((n) => harmonic[kind](n) !== 0).length;
/** Share of the wave's power carried by the first `count` harmonics. */
export function powerShare(kind, count) {
  const total = kind === "square" ? 1 : 1 / 3;
  let p = 0;
  for (let n = 1; n <= count; n += 1) p += harmonic[kind](n) ** 2 / 2;
  return p / total;
}
/** Harmonics needed to carry `share` of the power. */
export function neededFor(kind, share) {
  let n = 1;
  while (powerShare(kind, n) < share) n += 1;
  return n;
}
/** Gain of `stages` simple low-pass filters in a row, each with cutoff `fc`, for harmonic n of a wave that repeats every 1. */
export const lowpass = (n, fc, stages = 2) => (1 + (n / fc) ** 2) ** (-stages / 2);
/** The square wave after that filter, including the delay it adds to each harmonic. */
export function filtered(fc, t, { count = 99, stages = 2 } = {}) {
  let y = 0;
  for (let n = 1; n <= count; n += 2) y += harmonic.square(n) * lowpass(n, fc, stages) * Math.sin(2 * Math.PI * n * t - stages * Math.atan(n / fc));
  return y;
}
/** Everything that is not the fundamental, compared with it (total harmonic distortion). */
export function distortion(fc) {
  let rest = 0;
  for (let n = 3; n < 400; n += 2) rest += (harmonic.square(n) * lowpass(n, fc)) ** 2;
  return Math.sqrt(rest) / (harmonic.square(1) * lowpass(1, fc));
}
