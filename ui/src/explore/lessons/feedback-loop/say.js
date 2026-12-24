// The one sentence under each picture. Plain words first, the course term where it helps.
const s1 = (v) => (v < 10 ? v.toFixed(1) : Math.round(v).toString());
const pct = (v) => `${Math.round(v)}%`;

export function sayPole({ re, im, overshoot, settle }) {
  if (re > 0.001) return { tone: "bad", text: "Unstable. The pole is on the right-hand side, so the output grows without limit." };
  if (Math.abs(re) <= 0.001) return { tone: "bad", text: im > 0 ? "On the edge. The output swings forever and never settles." : "On the edge. The output never settles." };
  const speed = settle == null ? "It is still settling at the end of the graph" : `It settles in about ${s1(settle)} s`;
  if (overshoot < 0.5) return { tone: "good", text: `${speed}, with no overshoot.` };
  return { tone: overshoot > 25 ? "warn" : "good", text: `${speed} and overshoots by ${pct(overshoot)}.` };
}

export function sayGain({ K, limit, final, overshoot }) {
  if (K > limit + 1e-6) return { tone: "bad", text: "Unstable. The poles have crossed to the right-hand side, so every swing is bigger than the last." };
  if (Math.abs(K - limit) <= 1e-6) return { tone: "bad", text: "Right on the edge. It rings forever at the same size." };
  const gap = `It stops at ${final.toFixed(2)}, short of the target of 1`;
  if (overshoot < 1) return { tone: "good", text: `${gap}. It is calm, but the gap is large. More gain would close it.` };
  return { tone: overshoot > 40 ? "warn" : "good", text: `${gap}, and swings ${pct(overshoot)} past that first. More gain closes the gap but adds ringing.` };
}

export function sayMargin({ pm, gm }) {
  if (pm == null) return { tone: "good", text: "The loop gain never reaches 1, so it cannot ring itself unstable." };
  if (pm <= 0) return { tone: "bad", text: "Unstable. There is no margin left: the loop now feeds its own swing." };
  const more = gm == null ? "" : ` The gain could still grow ${gm.toFixed(1)} times.`;
  const tone = pm < 20 ? "bad" : pm < 40 ? "warn" : "good";
  const lead = pm < 20 ? "Very close to trouble." : pm < 40 ? "Safe, but it will ring." : "Comfortable.";
  return { tone, text: `${lead} You have ${Math.round(pm)}° of phase to spare.${more}` };
}

export function sayLead({ degrees, before, after }) {
  if (degrees < 1) return { tone: "warn", text: `No help yet: it overshoots by ${pct(before.overshoot)}, with only ${Math.round(before.pm)}° to spare.` };
  return {
    tone: after.overshoot < 20 ? "good" : "warn",
    text: `Overshoot falls from ${pct(before.overshoot)} to ${pct(after.overshoot)}, and the margin grows from ${Math.round(before.pm)}° to ${Math.round(after.pm)}°.`,
  };
}
