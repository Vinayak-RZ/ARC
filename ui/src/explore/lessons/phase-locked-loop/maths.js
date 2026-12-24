// First-order phase-locked loop: gap' = 2π(offset - pull·sin(gap)).
// offset: how far the input is from the oscillator's own frequency (Hz). pull: loop gain K/2π (Hz). gap in radians.

const TAU = 2 * Math.PI;
export const rate = (gap, offset, pull) => TAU * (offset - pull * Math.sin(gap));

/** Where the gap settles, or null when nothing can hold it. */
export const settles = (offset, pull) => (Math.abs(offset) < pull ? Math.asin(offset / pull) : null);
/** Whole turns lost each second once lock is gone. */
export const slipsPerSecond = (offset, pull) => Math.sqrt(Math.max(0, offset ** 2 - pull ** 2));

/** The gap against time, solved step by step (RK4) from zero. Points are [ms, radians]. */
export function follow(offset, pull, endMs, n = 600) {
  const h = endMs / 1000 / n;
  let g = 0;
  const pts = [[0, 0]];
  for (let i = 1; i <= n; i += 1) {
    const a = rate(g, offset, pull);
    const b = rate(g + (a * h) / 2, offset, pull);
    const c = rate(g + (b * h) / 2, offset, pull);
    const d = rate(g + c * h, offset, pull);
    g += ((a + 2 * b + 2 * c + d) * h) / 6;
    pts.push([i * h * 1000, g]);
  }
  return pts;
}

/** Repeatable noise: the same bumps every time, so only the student's knob changes the picture. */
export function noise(n, seed = 5) {
  let s = seed;
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(TAU * next()));
}

export const RADIO = { bits: [1, 0, 1, 1, 0], bitMs: 20, swing: 40, noiseRad: 0.08, stepMs: 0.1 };
const N = (RADIO.bits.length * RADIO.bitMs) / RADIO.stepMs;
const BUMPS = noise(N);
/** The message as a frequency shift in Hz at t milliseconds. */
export const message = (t) => (RADIO.bits[Math.min(RADIO.bits.length - 1, Math.floor(t / RADIO.bitMs))] ? 1 : -1) * RADIO.swing;

/** What the loop hears: the frequency it has to add to keep up, in Hz. Also its average miss. */
export function hear(pull, noiseRad = RADIO.noiseRad) {
  const h = RADIO.stepMs / 1000;
  let gap = 0;
  let sum = 0;
  const points = [];
  for (let i = 0; i < N; i += 1) {
    const t = i * RADIO.stepMs;
    const x = pull * Math.sin(gap + noiseRad * BUMPS[i]);
    gap += TAU * (message(t) - x) * h;
    sum += (x - message(t)) ** 2;
    points.push([t, x]);
  }
  return { points, miss: Math.sqrt(sum / N) };
}
