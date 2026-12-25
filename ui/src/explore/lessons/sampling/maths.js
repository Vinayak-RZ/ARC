/** The slowest frequency that passes through the same samples. Negative means it runs backwards. */
export function alias(f, fs) {
  const a = f - fs * Math.round(f / fs);
  return Math.abs(a) < 1e-9 ? 0 : a;
}
/** Sample times from 0 to `end`. */
export const sampleTimes = (fs, end) => Array.from({ length: Math.floor(end * fs + 1e-9) + 1 }, (_, i) => i / fs);

/** A slow wave with a fast buzz on it, sampled at `fs`. */
export const MIX = { slow: 1, buzz: 8, size: 0.5, fs: 10, cutoff: 4 };
export const mixed = (t) => Math.sin(2 * Math.PI * MIX.slow * t) + MIX.size * Math.sin(2 * Math.PI * MIX.buzz * t);
/** What the samples describe, with an ideal low-pass filter used "off", "after" or "before" sampling. */
export function rebuilt(filter, t) {
  const false_ = alias(MIX.buzz, MIX.fs);
  const passes = filter === "off" || (filter === "after" ? Math.abs(false_) < MIX.cutoff : MIX.buzz < MIX.cutoff);
  return Math.sin(2 * Math.PI * MIX.slow * t) + (passes ? MIX.size * Math.sin(2 * Math.PI * false_ * t) : 0);
}
