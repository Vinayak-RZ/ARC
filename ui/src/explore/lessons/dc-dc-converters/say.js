// The one sentence under each picture. Plain words first, the course term where it helps.
const pct = (v) => `${Math.round(v * 100)}%`;
const v1 = (v) => `${v.toFixed(1)} V`;

export function sayDown({ duty, vin, vout }) {
  if (duty <= 0) return { tone: "warn", text: "The switch never closes, so nothing reaches the output." };
  if (duty >= 1) return { tone: "warn", text: `The switch never opens, so the output is the full ${vin} V.` };
  return { tone: "good", text: `The switch is closed for ${pct(duty)} of the time, so the average is ${pct(duty)} of ${vin} V, which is ${v1(vout)}.` };
}

export function sayRipple({ swing, amps, kHz }) {
  const share = swing / amps;
  const head = `The current swings by ${swing.toFixed(2)} A around an average of ${amps} A, or ${pct(share)}.`;
  if (share > 0.1) return { tone: share > 0.5 ? "warn" : "good", text: `${head} More inductance or faster switching shrinks it.` };
  if (kHz >= 300) return { tone: "good", text: `${head} That is smooth, but each flip of the switch wastes a little energy, and there are now ${kHz} thousand a second.` };
  return { tone: "good", text: `${head} That is smooth, and the price is a bigger coil.` };
}

export function sayLight({ amps, touch, vout, normal, rest }) {
  if (Math.abs(amps - touch) <= 0.015) return { tone: "warn", text: `Right on the edge. The current just touches zero once each cycle, and the output is still about ${v1(vout)}.` };
  if (amps > touch) return { tone: "good", text: `The current never reaches zero, so the output stays at ${v1(normal)} whatever the load takes.` };
  return { tone: "bad", text: `The coil runs empty for ${pct(rest)} of each cycle, and the output has drifted up to ${v1(vout)}. Duty no longer sets it alone.` };
}

export function sayUp({ duty, vin, vout }) {
  if (duty <= 0) return { tone: "warn", text: `The switch never closes, so the source just passes through and the output is ${vin} V.` };
  const text = `The switch is closed for ${pct(duty)} of the time. The rest has to make up for it, so the output climbs to ${v1(vout)}, ${(vout / vin).toFixed(1)} times the source.`;
  return vout / vin > 3.5 ? { tone: "warn", text: `${text} A real one struggles to go much higher.` } : { tone: "good", text };
}
