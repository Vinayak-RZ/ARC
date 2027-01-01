import { solve, total } from "./generator.js";
import { trim } from "./numbers.js";

/** Small voltages keep their decimals, so that a change never reads as 0 V when there is one. */
export const volts = (v) => trim(v, Math.abs(v) < 1 ? 3 : Math.abs(v) < 20 ? 1 : 0);

const lighter = (g, id) => solve({ ...g, on: g.on.filter((k) => k !== id) });

/** What just happened at the terminals, and what to try. `last`: the change before this one, { name, on, by } in volts. */
export function sentence(g, now, last) {
  if (now.wild) return "Resonance. The load gives back what the coils take, so nothing holds the voltage any more. On paper it runs past 5 times what the magnet makes. Take away some of the early current.";
  const share = now.v / g.v, load = total(g), lamps = g.on.some((id) => id.startsWith("lamp"));
  if (Math.hypot(load.p, load.q) < 1e-9) return `${g.on.length ? "What is connected cancels out, so no current flows in the coils." : "Nothing is switched on, so nothing is lost inside."} All ${volts(g.e)} V stand at the terminals.`;
  const did = !last ? "" : Math.abs(last.by) < 0.002 * g.v ? `The ${last.name} hardly changes the voltage. ` : `Switching the ${last.name} ${last.on ? "on" : "off"} ${last.by < 0 ? "pulled the voltage down" : "pushed the voltage up"} by ${volts(Math.abs(last.by))} V. `;
  const fan = g.on.some((id) => { if (!id.startsWith("fan")) return false; const then = lighter(g, id); return !then.wild && then.v > now.v; });
  if (share < 0.92) return `${did}${lamps ? `At ${volts(now.v)} V the lamps are dim.` : `That is less than the ${trim(g.v)} V it should give.`} Turn the magnet up${fan ? ", or switch off a fan" : ""}.`;
  if (share > 1.08) return `${did}${lamps ? `At ${volts(now.v)} V the lamps would soon burn out.` : `That is more than the ${trim(g.v)} V it should give.`} Turn the magnet down.`;
  return did ? `${did}Still close to ${trim(g.v)} V.` : `Everything here is made for ${trim(g.v)} V. Switch something and keep it there with the magnet.`;
}

/** What the arrows show. The coils' loss is an arrow too, so how much of it is missing outside depends on where it points. */
export function arrowSentence(g, now) {
  if (now.wild) return "Here the coils' loss points almost straight back and is nearly as long as what comes out. Almost nothing is left for the magnet to hold.";
  if (now.amps < 1e-6) return "No current, so the two voltages are the same. Drag the knob out.";
  const straight = now.e[0] - now.v, side = Math.abs(now.e[1]), lost = Math.hypot(straight, side), missing = g.e - now.v, take = `The coils take ${volts(lost)} V`;
  if (lost < 0.001 * g.e) return "The coils take almost nothing here, so the two voltages are nearly the same.";
  if (Math.abs(missing) < 0.001 * g.e) return `${take}, but that only turns the arrow. Almost nothing is missing outside.`;
  if (missing < 0) return `More comes out than the magnet makes: ${volts(-missing)} V more. The early current helps the magnet.`;
  if (now.e[0] < 0) return `${take}, more than comes out, so the magnet's arrow points backwards. ${volts(missing)} V are missing outside.`;
  if (straight > side) return `${take}, and most of that comes straight off: ${volts(missing)} V are missing outside.`;
  return `${take}, but mostly sideways, so ${missing < lost / 2 ? "only " : ""}${volts(missing)} V are missing outside.`;
}

/** What the resistance and the reactance each do to the voltage with this load. */
export function partsSentence(g, now) {
  if (now.wild) return "With this load the voltage runs away.";
  if (now.amps < 1e-6) return "No current flows now, so neither Ra nor Xs takes anything.";
  const gap = (s) => (s.wild ? "no end of volts more" : Math.abs(g.e - s.v) < 0.0005 * g.e ? "almost no difference" : `${volts(Math.abs(g.e - s.v))} V ${s.v < g.e ? "less" : "more"}`);
  return `Outside there is now ${gap(now)} compared with what the magnet makes. With Ra alone that is ${gap(solve({ ...g, xs: 0 }))}, with Xs alone ${gap(solve({ ...g, ra: 0 }))}.`;
}
