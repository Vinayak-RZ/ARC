// Inverting amplifier: vin through rin to the minus input, rf back from the output, plus input at 0 V.
// `open` is the op-amp's own gain and `rail` the largest output it can give (volts).

export function inverting({ vin, rin, rf, open = Infinity, rail = 12 }) {
  const ideal = -rf / rin;
  const gain = ideal / (1 + (1 + rf / rin) / open);
  const wanted = gain * vin;
  const out = Math.max(-rail, Math.min(rail, wanted));
  return { ideal, gain, out, clipped: Math.abs(wanted) > rail, minus: (vin * rf + out * rin) / (rin + rf) };
}

/** Size of the output, for 1 V in, of `stages` equal amplifiers in a row that share a total gain. `gbw` in hertz. */
export function chain({ total, stages, gbw }, f) {
  const each = total ** (1 / stages);
  return (each / Math.hypot(1, (f * each) / gbw)) ** stages;
}
