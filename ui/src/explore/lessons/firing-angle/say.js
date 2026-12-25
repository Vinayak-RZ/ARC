// The one sentence under each picture. Plain words first, the course term where it helps.
const v0 = (v) => `${v < -0.5 ? "−" : ""}${Math.abs(v).toFixed(0)} V`;

export function sayWait({ a, avg, max }) {
  if (a >= 180) return { tone: "bad", text: "Fired too late. The supply has already turned negative, so the thyristor never conducts and the average is 0 V." };
  if (a === 0) return { tone: "good", text: `No wait at all. It behaves like a plain diode and gives the largest average, ${v0(avg)}.` };
  return { tone: "good", text: `It waits ${a}° after the supply turns positive, then conducts until 180°. The average is ${v0(avg)}, ${Math.round((avg / max) * 100)}% of the most it could be.` };
}

export function sayCoil({ L, stop, avg, plain }) {
  if (L <= 0) return { tone: "good", text: `With no inductor the current stops at 180°, exactly when the supply reaches zero. The average is ${v0(avg)}.` };
  return { tone: "warn", text: `The inductor keeps the current going until ${Math.round(stop)}°. The red area counts against the output, so the average drops from ${v0(plain)} to ${v0(avg)}.` };
}

export function sayBridge({ a, avg }) {
  if (a === 0) return { tone: "good", text: `Each pair takes over just as the supply changes sign, so the output is never negative. The average is ${v0(avg)}, the most this bridge can give.` };
  if (a >= 90) return { tone: "warn", text: "The areas above and below zero are now equal, so the average is 0 V." };
  return { tone: "good", text: `Each pair starts ${a}° late, and the old pair carries on until then. That leaves some output below zero, and the average is ${v0(avg)}.` };
}

export function sayReverse({ avg, watts }) {
  const kw = `${(Math.abs(watts) / 1000).toFixed(1)} kW`;
  if (Math.abs(watts) < 50) return { tone: "warn", text: "Equal areas above and below zero. The average is 0 V, so on balance no power goes either way." };
  if (avg > 0) return { tone: "good", text: `The average is ${v0(avg)}, so ${kw} goes from the mains to the machine.` };
  return { tone: "good", text: `The average is ${v0(avg)} but the current still flows the same way round, so ${kw} goes from the machine back to the mains.` };
}
