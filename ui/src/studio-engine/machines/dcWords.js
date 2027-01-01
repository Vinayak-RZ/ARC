import { free, holds, most, rush } from "./dc.js";
import { trim } from "./numbers.js";

const whole = Math.round;
/* `n` is the present moment: m (the motor), load, a (everything at this speed, see at()), on, goal (the speed it heads for). */

/** What is happening to the motor, and a hint at the next move. */
export function sentence({ m, load, a, on, goal }) {
  if (!on) return a.rpm > 1 ? "Switched off. The brake is stopping it." : "Switched off. Press Start and watch the current.";
  if (!holds(m, load)) {
    return a.rpm > 1 ? `Too heavy. Standing still it pulls ${trim(most(m))} N·m at most, so it slows to a stop.`
      : `Stuck. All ${trim(m.v)} V drive ${trim(rush(m), 0)} A through it, and it pulls only ${trim(most(m))} N·m. Hang something lighter.`;
  }
  const settled = Math.abs(a.rpm - goal) < 0.5;
  if (!settled && a.amps < -0.5) return "It turns faster than this voltage asks for, so it pushes current back into the supply. That brakes it.";
  if (!settled && a.rpm < goal * 0.8) return `Starting. It hardly pushes back yet, so ${whole(a.amps)} A rush in.`;
  if (!settled) return a.rpm < goal ? "Speeding up. The faster it turns, the harder it pushes back." : "Slowing down. It pushes back less, so more current comes in.";
  if (load < 0.5) return `Nothing on the rope. It pushes back with all ${trim(m.v)} V, so it needs no current.`;
  return `Lifting. That takes ${trim(a.amps)} A, and costs it ${whole(free(m)) - whole(a.rpm)} turns a minute.`;
}

/** What the line says now. */
export function lineSentence({ m, load }, start) {
  const drop = (100 * (1 - Math.max(0, m.v - (load / m.kt) * m.ra) / m.v));
  if (!holds(m, load)) return `The line has come down to zero before ${trim(load)} N·m. It cannot turn this load.`;
  if (m.v !== start.v && m.ra === start.ra && m.kt === start.kt) return `${m.v < start.v ? "Less" : "More"} voltage moves the whole line ${m.v < start.v ? "down" : "up"}. Its slope stays the same.`;
  if (m.ra !== start.ra && m.v === start.v && m.kt === start.kt) return `${m.ra > start.ra ? "More" : "Less"} resistance tilts the line. With no load nothing changes, because then there is no current.`;
  if (m.kt !== start.kt && m.v === start.v && m.ra === start.ra) return m.kt < start.kt ? "Weaker magnets: faster when the load is light, but each amp pulls less." : "Stronger magnets: slower, but each amp pulls harder.";
  return load < 0.5 ? "The line starts at the speed it has with no load." : `This load slows it by ${trim(drop)}%. Twice the load slows it twice as much.`;
}
