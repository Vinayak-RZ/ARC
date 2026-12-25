/** Multiply two ABCD matrices [A, B, C, D]. */
export const chain = ([a, b, c, d], [e, f, g, h]) => [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h];
/** One box: a resistor in series, then one across the output. */
export const box = (series, across) => chain([1, series, 0, 1], [1, 0, 1 / across, 1]);
/** Output voltage as a share of the input, with nothing connected to the output. */
export const share = (abcd) => 1 / abcd[0];

/** Step 1: two boxes that each halve the voltage. The first is made of 1 k and 1 k, the second of `k` k and `k` k. */
export const pair = (k) => chain(box(1, 1), box(k, k));

/** Step 2: n equal boxes in a row, 1 k along and 1 k down. What you feel at the front, in k, with the far end open. */
export function ladder(n) {
  let m = [1, 0, 0, 1];
  for (let i = 0; i < n; i += 1) m = chain(m, box(1, 1));
  return m[0] / m[2];
}
export const FOREVER = (1 + Math.sqrt(5)) / 2;

/** Step 3: 1 k in series, then a 10 H coil and a capacitor (in µF) in series across the output. The coil's wire has 20 ohms. */
export const TRAP = { r: 1000, l: 10, wire: 20 };
export const zeroAt = (uf) => 1 / (2 * Math.PI * Math.sqrt(TRAP.l * uf * 1e-6));
export function through(uf, hz) {
  const w = 2 * Math.PI * hz;
  const x = w * TRAP.l - 1 / (w * uf * 1e-6);
  return Math.hypot(TRAP.wire, x) / Math.hypot(TRAP.r + TRAP.wire, x);
}
/** A tune at 400 Hz with mains hum at 50 Hz on top, before (uf = null) and after the trap. t in seconds. */
export const SOUND = [[50, 1], [400, 0.4]];
export function heard(uf, t) {
  return SOUND.reduce((sum, [hz, size]) => {
    const w = 2 * Math.PI * hz;
    if (uf === null) return sum + size * Math.sin(w * t);
    const x = w * TRAP.l - 1 / (w * uf * 1e-6);
    const turn = Math.atan2(x, TRAP.wire) - Math.atan2(x, TRAP.r + TRAP.wire);
    return sum + size * through(uf, hz) * Math.sin(w * t + turn);
  }, 0);
}
