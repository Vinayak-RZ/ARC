const ohm = (r) => (r >= 1000 ? `${+(r / 1000).toFixed(2)} kΩ` : `${Math.round(r)} Ω`);

export function sayBalance({ gap, knob }) {
  if (Math.abs(gap) < 0.004) return { tone: "good", text: `Both sides match, so nothing pushes the needle. The mystery resistor must be ${ohm(knob)}.` };
  const side = gap > 0 ? "left" : "right";
  return { tone: "warn", text: `The ${side} side is ${Math.abs(gap).toFixed(2)} V higher, so the needle is pushed. Turn the knob ${gap > 0 ? "down" : "up"}.` };
}

export function sayBattery({ volts, guess, real }) {
  const off = Math.round((guess / real - 1) * 100);
  if (off === 0) return { tone: "good", text: "With a fresh battery both ways agree." };
  return { tone: "warn", text: `The direct reading is now ${Math.abs(off)}% ${off > 0 ? "too high" : "too low"}. The needle has not moved, because both sides drop together at ${volts.toFixed(1)} V.` };
}

export function sayRatio({ ratio, knob, max, gap, value }) {
  if (Math.abs(gap) < 0.004) return { tone: "good", text: `Balanced. The knob says ${ohm(knob)} and the ratio is ×${ratio}, so the resistor is ${ohm(value)}.` };
  if (knob >= max && gap < 0) return { tone: "bad", text: "The knob is at its end and the needle still wants more. Pick a bigger ratio." };
  return { tone: "warn", text: gap > 0 ? "The left side is higher. Turn the knob down." : "The right side is higher. Turn the knob up." };
}

export function sayCoil({ dr, dl, size, floor }) {
  if (size < floor) return { tone: "good", text: "Balanced. One knob matched the coil's resistance, the other its inductance." };
  const r = Math.abs(dr) > 0.02;
  const l = Math.abs(dl) > 0.02;
  if (r && l) return { tone: "warn", text: "The dot is off in both directions, so neither knob alone can bring it home." };
  if (l) return { tone: "warn", text: `The resistance is matched. The capacitor is too ${dl > 0 ? "big" : "small"}.` };
  return { tone: "warn", text: `The inductance is matched. The resistor knob is too ${dr > 0 ? "small" : "big"}.` };
}
export { ohm };
