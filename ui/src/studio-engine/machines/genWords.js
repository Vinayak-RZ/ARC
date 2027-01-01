import { total } from "./generator.js";
import { fix, trim } from "./numbers.js";

/** What just happened at the terminals, and what to try. `last`: the change before this one, { name, on, by } in volts. */
export function sentence(g, now, last) {
  const share = now.v / g.v, load = total(g), lamps = g.on.some((id) => id.startsWith("lamp"));
  const did = !last ? "" : Math.abs(last.by) < 0.5 ? `The ${last.name} hardly changes the voltage. ` : `Switching the ${last.name} ${last.on ? "on" : "off"} ${last.by < 0 ? "pulled the voltage down" : "pushed the voltage up"} by ${fix(Math.abs(last.by))} V. `;
  if (Math.hypot(load.p, load.q) < 1e-9) return `Nothing is switched on, so nothing is lost inside. All ${trim(g.e, 0)} V stand at the terminals.`;
  if (share < 0.92) return `${did}${lamps ? `At ${fix(now.v)} V the lamps are dim.` : `That is less than the ${trim(g.v)} V it should give.`} Turn the magnet up, or switch off a fan.`;
  if (share > 1.08) return `${did}${lamps ? `At ${fix(now.v)} V the lamps would soon burn out.` : `That is more than the ${trim(g.v)} V it should give.`} Turn the magnet down.`;
  return did ? `${did}Still close to ${trim(g.v)} V.` : `Everything here is made for ${trim(g.v)} V. Switch something and keep it there with the magnet.`;
}

export function arrowSentence(g, now) {
  if (now.amps < 1e-6) return "No current, so the two voltages are the same. Drag the knob out.";
  const drop = g.e - now.v;
  if (now.type === "lead" && drop < 0) return `More comes out than the magnet makes: ${trim(-drop)} V more. A capacitor helps the magnet.`;
  if (now.type === "lag") return `The coils take ${trim(Math.hypot(now.e[0] - now.v, now.e[1]))} V. With the current behind, most of that comes straight off the voltage.`;
  return `The coils take ${trim(Math.hypot(now.e[0] - now.v, now.e[1]))} V, but sideways, so only ${trim(drop)} V are missing.`;
}
