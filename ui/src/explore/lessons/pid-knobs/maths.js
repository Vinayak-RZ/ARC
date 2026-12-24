// A PID controller holding an oven-like process with two lags: temp / heat = 1 / ((2s + 1)(0.5s + 1)).
// The target jumps from 0 to 1 at t = 0. The derivative looks at the reading, through a 0.05 s filter.

import { noise } from "../phase-locked-loop/maths.js";

const [T1, T2, TF] = [2, 0.5, 0.05];
const H = 0.005;
const BUMPS = noise(4000, 3);

/** Runs the loop. Returns [t, temperature] and [t, heat] points, at most `keep` of each. */
export function run({ kp, ki = 0, kd = 0, shake = 0 }, end = 12, keep = 600) {
  const n = Math.round(end / H);
  let [a, b, sum, slow] = [0, 0, 0, 0]; // inner lag, temperature, summed error, filtered reading
  const temp = [[0, 0]];
  const heat = [];
  const every = Math.max(1, Math.round(n / keep));
  let jitter = 0;
  let last = null;
  for (let i = 0; i < n; i += 1) {
    const read = b + shake * BUMPS[i % BUMPS.length];
    const e = 1 - read;
    const d = (read - slow) / TF;
    const u = kp * e + ki * sum - kd * d;
    if (last != null) jitter += (u - last) ** 2;
    last = u;
    sum += e * H;
    slow += d * H;
    a += ((u - a) / T2) * H;
    b += ((a - b) / T1) * H;
    if (i % every === 0) { heat.push([i * H, u]); temp.push([(i + 1) * H, b]); }
  }
  return { temp, heat, jitter: Math.sqrt(jitter / n) };
}

/** Overshoot past the target, what is left over at the end, and when it stays within 5 percent of the target. */
export function judge(temp) {
  const peak = Math.max(...temp.map((p) => p[1]));
  const end = temp.at(-1);
  let settle = null;
  for (let i = temp.length - 1; i >= 0; i -= 1) if (Math.abs(temp[i][1] - 1) > 0.05) { settle = i === temp.length - 1 ? null : temp[i + 1][0]; break; }
  return { over: Math.max(0, peak - 1), left: 1 - end[1], settle };
}
/** Largest Ki that stays stable with no derivative, from the Routh test on s^3 + 2.5 s^2 + (1 + Kp) s + Ki. */
export const kiLimit = (kp) => ((T1 + T2) * (1 + kp)) / (T1 * T2);
