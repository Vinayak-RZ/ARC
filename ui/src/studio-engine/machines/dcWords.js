import { free, holds, most, rush, under } from "./dc.js";
import { trim } from "./numbers.js";

const whole = Math.round;
/** Small currents keep their decimals, so that "0 A" always means none. */
export const amps = (i) => trim(i, Math.abs(i) < 1 ? 3 : 1);
/* `n` is the present moment: m (the motor), load, a (everything at this speed, see at()), on, goal (the speed it heads for). */

/** What is happening to the motor, and a hint at the next move. */
export function sentence({ m, load, a, on, goal }) {
  if (!on) return a.rpm > 0 ? "Switched off. The brake is stopping it." : "Switched off. Press Start and watch the current.";
  if (!holds(m, load)) {
    return a.rpm > 0 ? `Too heavy. Standing still it pulls ${trim(most(m))} N·m at most, so it slows to a stop.`
      : `Stuck. All ${trim(m.v)} V drive ${amps(rush(m))} A through it, and it pulls only ${trim(most(m))} N·m. Hang something lighter.`;
  }
  if (a.rpm !== goal) {
    if (a.amps < 0) return "It turns faster than this voltage asks for, so it pushes current back into the supply. That brakes it.";
    if (a.rpm > goal) return "Slowing down. It pushes back less, so more current comes in.";
    return a.back < 0.25 * m.v ? `It hardly pushes back yet, so ${amps(a.amps)} A rush in.` : "Speeding up. The faster it turns, the harder it pushes back.";
  }
  if (load === 0) return `Nothing on the rope. It pushes back with all ${trim(m.v)} V, so it needs no current.`;
  const slower = whole(free(m)) - whole(a.rpm);
  return `Lifting. That takes ${amps(a.amps)} A, and costs it ${slower || "less than one"} turn${slower > 1 ? "s" : ""} a minute.`;
}

/** What the line says now. */
export function lineSentence({ m, load }, start) {
  const drop = (100 * load) / most(m);
  if (!holds(m, load)) return `The line has come down to zero before ${trim(load)} N·m. It cannot turn this load.`;
  if (m.v !== start.v && m.ra === start.ra && m.kt === start.kt) return `${m.v < start.v ? "Less" : "More"} voltage moves the whole line ${m.v < start.v ? "down" : "up"}. Its slope stays the same.`;
  if (m.ra !== start.ra && m.v === start.v && m.kt === start.kt) return `${m.ra > start.ra ? "More resistance makes the line steeper" : "Less resistance makes the line flatter"}. With no load nothing changes, because then there is no current.`;
  if (m.kt !== start.kt && m.v === start.v && m.ra === start.ra) return m.kt < start.kt ? "Weaker magnets: faster when the load is light, but each amp pulls less." : "Stronger magnets: slower when the load is light, but each amp pulls harder.";
  if (load === 0) return "The line starts at the speed it has with no load.";
  return `This load slows it by ${drop < 0.05 ? "less than 0.1" : trim(drop)}%. ${holds(m, 2 * load) ? "Twice the load slows it twice as much." : "Twice the load would stop it."}`;
}

/** The current since the last start. `peak` is null while there was no start to see. */
export function peakSentence(peak, a, on) {
  if (peak === null) return "Choose one. The motor stops and starts again from rest.";
  const now = !on ? "Now it is switched off." : a.amps <= -0.0005 ? `Now it gives ${amps(-a.amps)} A back.` : `Now it takes ${amps(a.amps)} A.`;
  return `The most since the last start was ${amps(peak)} A. ${now}`;
}

/** What the brushes do, or where the white wire is when the picture is turned by `hand`, in degrees. */
export function wireSentence({ m, a, on, hand }) {
  if (!on) return "No current flows now. Press Start.";
  if (Math.abs(a.amps) < 1e-9 * rush(m)) return "No current flows now. Hang something on the rope.";
  if (hand === null) return a.rpm > 0 ? `Each wire has its current turned round ${trim(a.rpm / 30, a.rpm < 300 ? 1 : 0)} times a second. The brushes do that.` : "It stands still, so every wire keeps its current.";
  const { side, out } = under(hand, a.amps);
  if (!side) return "Now it is between the magnets. On its way past the brush its current is turned round.";
  return `Now it comes ${out ? "towards" : "away from"} you, under ${side}. Every wire under ${side} is pushed the same way, ${a.amps < 0 ? "against the turning, so the motor is braked" : holds(m, m.t_load) ? "so the motor keeps turning" : "but not hard enough to turn this load"}.`;
}
