// The one sentence under each picture. Plain words first, the course term where it helps.
const pct = (v) => `${v < 0.1 ? (v * 100).toFixed(1) : Math.round(v * 100)}%`;

export function saySwap({ flip }) {
  const hz = 500 / flip;
  return { tone: "good", text: `The switches swap the load's ends every ${flip} ms, so the output repeats every ${2 * flip} ms. That is AC at ${Number.isInteger(hz) ? hz : hz.toFixed(1)} Hz, but it is square.` };
}

export function sayFilter({ corner, left, mH, grown }) {
  const head = `The unwanted waves add up to ${pct(left)} of the wanted one.`;
  if (corner >= 300) return { tone: "bad", text: `${head} They sit too close to 50 Hz for this filter to stop them.` };
  if (left < 0.1) return { tone: "warn", text: `${head} It looks like a sine now, but the inductor has grown to ${mH.toFixed(0)} mH, ${grown.toFixed(1)} times the one you started with.` };
  return { tone: "warn", text: `${head} It is getting smoother, and the inductor is now ${mH.toFixed(0)} mH.` };
}

export function sayPulses({ m, vdc }) {
  const peak = m * vdc;
  if (m === 0) return { tone: "warn", text: "With no sine to follow, every pulse is as wide as every gap, so they average to 0 V." };
  const text = `The upward pulses are widest where the sine is highest. On average they follow a sine with a peak of ${peak.toFixed(0)} V.`;
  return m >= 1 ? { tone: "warn", text: `${text} The sine now touches the tips of the triangle, which is as far as this works cleanly.` } : { tone: "good", text };
}

export function sayCarrier({ hz, left, square }) {
  const at = `${(hz / 1000).toFixed(2)} kHz`;
  if (left > square) return { tone: "bad", text: `Too slow. At ${at} the pulses slip through the filter and leave ${pct(left)} unwanted, worse than the ${pct(square)} of a plain square wave.` };
  if (left >= 0.05) return { tone: "warn", text: `Pulses at ${at} leave ${pct(left)} unwanted. A plain square wave through the same filter leaves ${pct(square)}.` };
  return { tone: "good", text: `Only ${pct(left)} is unwanted, against ${pct(square)} for a square wave through the same filter. The price is that each switch turns on ${hz.toLocaleString("en-GB")} times a second, and each time costs a little heat.` };
}
