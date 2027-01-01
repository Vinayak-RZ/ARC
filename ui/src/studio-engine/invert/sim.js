/**
 * An H bridge making AC from DC: four ideal switches and a load of resistance and inductance.
 * The output over one cycle is a list of pieces [start, end, level], in cycles, with level -1, 0 or 1.
 */
export const SAMPLES = 1440;

/** p: { kind: "square" | "step" | "pwm", vdc, f, width (degrees, step), ma and mf (pwm), r, l }. */
export function pulses(p) {
  if (p.kind === "square") return [[0, 0.5, 1], [0.5, 1, -1]];
  if (p.kind === "step") {
    const w = p.width / 360, a = (0.5 - w) / 2;
    return [[0, a, 0], [a, a + w, 1], [a + w, 0.5 + a, 0], [0.5 + a, 0.5 + a + w, -1], [0.5 + a + w, 1, 0]].filter(([s, e]) => e - s > 1e-9);
  }
  // PWM: the switches change over where a sine of height ma crosses a triangle running mf times as fast.
  const { ma, mf } = p;
  const edges = [0];
  for (let half = 0; half < 2 * mf; half += 1) {
    const from = half / (2 * mf);
    const rising = half % 2 === 0;
    let lo = from, hi = (half + 1) / (2 * mf);
    for (let n = 0; n < 40; n += 1) {
      const mid = (lo + hi) / 2;
      const ramp = 2 * (mid - from) * 2 * mf - 1;
      if ((ma * Math.sin(2 * Math.PI * mid) >= (rising ? ramp : -ramp)) === rising) lo = mid;
      else hi = mid;
    }
    edges.push((lo + hi) / 2);
  }
  edges.push(1);
  return edges.slice(1).map((e, n) => [edges[n], e, n % 2 === 0 ? 1 : -1]).filter(([s, e]) => e - s > 1e-9);
}

/** Peak of harmonic n of the output, integrated exactly over the pieces. */
export function harmonic(list, vdc, n) {
  const w = 2 * Math.PI * n;
  let c = 0, s = 0;
  for (const [a, b, v] of list) {
    c += v * (Math.sin(w * b) - Math.sin(w * a));
    s += v * (Math.cos(w * a) - Math.cos(w * b));
  }
  return (2 * vdc * Math.hypot(s, c)) / w;
}

/** One steady cycle of voltage and current, sampled, with what the meters would show. */
export function solve(p) {
  const list = pulses(p);
  const v = new Float64Array(SAMPLES);
  // Each sample is the average over its slice, so a switching edge inside it is not moved to a sample point.
  for (const [from, to, level] of list) {
    const first = from * SAMPLES, last = to * SAMPLES;
    for (let k = Math.floor(first); k < Math.min(SAMPLES, Math.ceil(last)); k += 1) v[k] += level * p.vdc * (Math.min(last, k + 1) - Math.max(first, k));
  }
  // The current closes in on v/R at the rate R/L. It repeats when it ends where it began.
  const fade = p.l > 0 ? Math.exp(-p.r / (p.l * p.f * SAMPLES)) : 0;
  const run = (from) => {
    const out = new Float64Array(SAMPLES);
    let i = from;
    for (let k = 0; k < SAMPLES; k += 1) {
      const goal = v[k] / p.r;
      i = goal + (i - goal) * fade;
      out[k] = i;
    }
    return out;
  };
  const start = run(0)[SAMPLES - 1] / (1 - fade ** SAMPLES);
  const i = run(start);
  const count = 39;
  const spectrum = Array.from({ length: count }, (_, k) => harmonic(list, p.vdc, k + 1));
  // Everything in a wave that is not its fundamental, as a share of the fundamental.
  const distortion = (meanSquare, peak) => {
    const one = peak / Math.SQRT2;
    return one > 1e-9 ? Math.sqrt(Math.max(0, meanSquare - one * one)) / one : 0;
  };
  const voltSquare = list.reduce((sum, [from, to, level]) => sum + (to - from) * level * level, 0) * p.vdc ** 2;
  const ampSquare = i.reduce((sum, x) => sum + x * x, 0) / SAMPLES;
  const one = spectrum[0];
  const impedance = Math.hypot(p.r, 2 * Math.PI * p.f * p.l);
  return { pieces: list, v, i, spectrum, rms: one / Math.SQRT2, thdV: distortion(voltSquare, one), thdI: distortion(ampSquare, one / impedance), peakI: i.reduce((m, s) => Math.max(m, Math.abs(s)), 0) };
}

/** Games to try. */
export const MISSIONS = [
  { id: "third", name: "Silence the third", brief: "Get rid of the third harmonic without switching fast: under 3% of the fundamental.", check: (p, m) => p.kind !== "pwm" && m.spectrum[0] > 0 && m.spectrum[2] / m.spectrum[0] <= 0.03 },
  { id: "mains", name: "Make mains", brief: "Make 230 V rms from this 400 V battery, within 2%.", check: (p, m) => p.vdc === 400 && Math.abs(m.rms / 230 - 1) <= 0.02 },
  { id: "clean", name: "Clean current", brief: "Give the motor a clean sine: current distortion under 5%. Inductance helps, and so do more pulses.", check: (p, m) => m.thdI <= 0.05 && m.rms >= 100 },
];
