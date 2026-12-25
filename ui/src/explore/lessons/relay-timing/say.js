// The one sentence under each picture. Plain words first, the course term where it helps.
const s = (v) => `${v.toFixed(2)} s`;
const km = (v) => `${Number(v.toFixed(2))} km`;
const A = (v) => `${Math.round(v / 10) * 10} A`;

export function sayOne({ x, amps, pickup, time }) {
  const where = x === 0 ? "The fault is right at the relay" : `The fault is ${km(x)} away`;
  return { tone: "good", text: `${where} and draws ${A(amps)}. That is ${(amps / pickup).toFixed(1)} times the relay's pickup, so it trips after ${s(time)}.${time < 0.5 ? " A big current does harm quickly, so the wait is short." : ""}` };
}

export function sayTwo({ past, tA, tB, stuck }) {
  if (!past) return { tone: "good", text: `Only relay A sees this fault, so it trips after ${s(tA)}. Both towns lose power, because both are fed through it.` };
  if (stuck) return { tone: "bad", text: `Breaker B is jammed, so the fault burns until relay A trips at ${s(tA)}. Relay A is the backup, and now both towns are dark.` };
  return { tone: "good", text: `Both relays see the fault. B trips at ${s(tB)}, so A stops counting before its ${s(tA)} is up. Town 1 keeps its lights.` };
}

export function sayDials({ pickup, dial, load, far, tLoad, tFar }) {
  const fault = `The ${A(far)} fault is cleared in ${s(tFar)}`;
  if (pickup < load) return { tone: "bad", text: `The pickup is below the ${load} A load, so the relay trips on a healthy evening, after ${tLoad < 10 ? `${tLoad.toFixed(1)} s` : `${Math.round(tLoad)} s`}.` };
  if (pickup < load * 1.25) return { tone: "warn", text: `${fault}, but a small overload would trip the relay too.` };
  const slow = tFar > 0.6;
  const why = !slow ? "and the busiest load is left alone" : dial > 0.14 ? "which is slow. The disc has a long way to turn" : "which is slow. The fault is not far above the pickup";
  return { tone: slow ? "warn" : "good", text: `${fault}, ${why}.` };
}

export function sayGap({ tA, tB, tripA, gap, need }) {
  if (tA <= tB) return { tone: "bad", text: "Relay A trips first. Both towns go dark for a fault that only needed Town 2 switched off." };
  if (tripA) return { tone: "bad", text: `Relay A is only ${s(gap)} behind. It cannot stop in time, so both breakers open and Town 1 goes dark for nothing.` };
  if (gap < need) return { tone: "warn", text: `Only B trips, but a gap of ${s(gap)} has little room for a slow breaker or a timing error.` };
  const long = gap > 0.55;
  return { tone: long ? "warn" : "good", text: long ? `Only B trips. The gap is ${s(gap)}, more than it needs, so relay A would be a slow backup.` : `Only B trips, and Town 1 keeps its lights. The gap is ${s(gap)}, enough to be sure.` };
}
