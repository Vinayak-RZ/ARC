// The one sentence under each picture. Plain words first, the course term where it helps.
const k = (v) => `${Math.round(v)} km`;

export function sayRatio({ volts, amps, ohms, km, weak }) {
  const kV = (volts / 1000).toFixed(1);
  return { tone: "good", text: `${kV} kV ÷ ${(amps / 1000).toFixed(2)} kA is ${ohms.toFixed(1)} Ω, which is ${k(km)} of this line.${weak ? " A weak source lowers both readings, but not the answer." : ""}` };
}

export function sayCircle({ km, hit, length }) {
  if (km < 0) return { tone: "good", text: "The fault is behind the relay. The current comes from the other side, so the point lands below the circle and the relay stays quiet." };
  if (km === 0) return { tone: "warn", text: "Right at the relay there is no voltage left to measure, and the point sits on the edge of the circle. Real relays use the voltage from a moment earlier." };
  if (hit) return { tone: "good", text: `The fault is ${k(km)} away. The point is inside the circle, so the relay trips at once.` };
  if (km <= length) return { tone: "bad", text: `The fault is on this line, but at ${k(km)} the point is outside the circle. This circle misses it.` };
  return { tone: "good", text: "The fault is on the next line, which has its own relay. The point is outside the circle, so this one stays quiet." };
}

export function sayZones({ km, read, zone, length, waits }) {
  const sees = `The relay reads ${k(read)}`;
  if (km <= length) {
    return zone === 1
      ? { tone: "good", text: `${sees}, inside zone 1, so it trips at once.` }
      : { tone: "good", text: `${sees}, past zone 1. Zone 2 covers the end of the line and trips after ${waits[1]}.` };
  }
  if (zone === 1) return { tone: "bad", text: `Wrong trip. The fault is on the next line, but the relay reads ${k(read)} and trips this line at once.` };
  if (zone === 2) return { tone: "good", text: `The fault is on the next line. Zone 2 sees it but waits ${waits[1]}, so the relay there goes first.` };
  return { tone: "good", text: `The fault is far down the next line. Zone 3 waits ${waits[2]}, and only acts if the relay there has failed.` };
}

export function sayArc({ km, arc, zone, planned, waits }) {
  if (zone === planned) {
    if (arc === 0) return { tone: "good", text: `A solid fault sits right on the line. Zone ${zone} sees it and trips ${zone === 1 ? "at once" : `after ${waits[zone - 1]}`}.` };
    return { tone: "good", text: `The arc pushes the point ${arc} Ω to the right. It is still inside zone ${zone}, so the relay trips ${zone === 1 ? "at once" : `after ${waits[zone - 1]}, as planned`}.` };
  }
  const where = `The fault is ${k(km)} away, but the arc pushes the point out of zone ${planned}`;
  if (zone === 0) return { tone: "bad", text: `${where} and every other zone. This relay does nothing.` };
  return { tone: "bad", text: `${where}. The relay thinks it is further off and waits ${waits[zone - 1]}.` };
}
