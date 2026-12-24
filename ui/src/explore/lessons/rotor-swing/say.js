// The one sentence under each picture. Plain words first, the course term where it helps.
const d = (v) => `${Math.round(v)}°`;
const s = (v) => `${v.toFixed(2)} s`;

export function sayGrip({ Pm, angle }) {
  if (angle == null) return { tone: "bad", text: `The steam puts in ${Pm.toFixed(2)} but the grid can pull 1.80 at most. The rotor runs ahead and slips.` };
  const base = `The rotor sits ${d(angle)} ahead. The pull there carries away ${Pm.toFixed(2)}, the same as the steam puts in`;
  if (angle > 89) return { tone: "warn", text: `${base}. This is the most the grid can take.` };
  if (angle > 60) return { tone: "warn", text: `${base}, but there is little pull in reserve.` };
  return { tone: "good", text: `${base}, so it holds steady.` };
}

export function sayFault({ clear, area, start, deg, lines = "" }) {
  const out = `Cleared after ${s(clear)}${lines}`;
  if (area.peak == null) return { tone: "bad", text: `${out}. Too late: the rotor is still moving at ${d(deg(area.last))}, so it slips out of step.` };
  const peak = deg(area.peak);
  const near = area.gained / area.room > 0.85;
  return { tone: near ? "warn" : "good", text: `${out}. The rotor runs out from ${d(start)} to ${d(peak)}, then the grid pulls it back.${near ? " That was close." : ""}` };
}

export function sayBuy({ time, H, Pm }) {
  const tone = time < 0.15 ? "bad" : time < 0.25 ? "warn" : "good";
  const why = Pm > 1.2 ? "It starts far ahead, with little pull left to stop it." : Pm < 0.7 ? "It starts close to the grid, with plenty of pull left to stop it." : H >= 6 ? "A heavy rotor speeds up slowly." : H <= 3 ? "A light rotor speeds up quickly." : `That is ${Math.round(time * 50)} cycles of a 50 Hz grid.`;
  return { tone, text: `The fault must be gone within ${s(time)}. ${why}` };
}

export function sayLine({ clear, area, start, deg, lineBack }) {
  return sayFault({ clear, area, start, deg, lines: lineBack ? ", with both lines back" : ", with one line left" });
}
