import { trim } from "./motor.js";

const whole = Math.round;
/*
 * `n` is the present moment: d (what follows from the motor), rpm, load, torque, on, swap (name of the rotor going in),
 * hand (the student drags the point), held (by hand, or at a chosen speed), stalled, goal (where it is heading), slid (the speed it could not keep).
 */

/** What is happening to the motor, and a hint at the next move. */
export function sentence(n) {
  const { d, rpm, load, torque } = n;
  const over = torque - load;
  if (n.swap) return `Fitting the ${n.swap} rotor.`;
  if (!n.on) return Math.abs(rpm) > 1 ? "Switched off. The brake is stopping it." : "Switched off. Press Start to run it up from standstill.";
  if (n.held && rpm > d.ns + 0.5) return "Held faster than the field. Now it pulls backwards: it brakes the shaft and makes power.";
  if (n.held && rpm < 0) return "Held turning against the field. All the power it takes becomes heat.";
  if (n.held) return n.hand ? "You are holding it at this speed." : `Held at ${whole(rpm)} turns a minute. Let go to see whether it can stay there.`;
  if (n.stalled) return `Stalled. From standstill it pulls ${trim(d.start)} N·m. Hang something lighter than that${d.peak.possible && load < d.peak.torque ? ", or fit a rotor with more resistance" : ""}.`;
  if (load > d.peak.torque) return `Too heavy. Its best pull is ${trim(d.peak.torque)} N·m, so it slows to a stop.`;
  if (rpm < d.peak.rpm && over < 0) return "It slipped past its peak. Slower now means weaker.";
  if (Math.abs(over) > Math.max(1.5, load * 0.03)) {
    if (over < 0) return "Slowing down. The more it slips, the harder it pulls.";
    return load < 1 ? "Cut loose. Nothing holds it back." : rpm < d.peak.rpm ? "Running up from standstill." : "Speeding up until its pull matches the load.";
  }
  if (load < 1) return "Nothing on the rope. It runs as fast as the field.";
  return `Lifting. Each minute it loses ${whole(d.ns) - whole(rpm)} turns to the field. Watch the yellow wedge grow.`;
}

/** What the torque curve says about this moment. */
export function curveSentence(n) {
  const { d, rpm, load } = n;
  const best = d.peak.torque;
  if (!n.on || n.swap) return "The line is what it can pull once the supply is on.";
  if (n.held && (rpm < 0 || rpm > d.ns + 0.5)) return `It pulls ${trim(n.torque)} N·m here.`;
  if (n.held) return rpm >= d.peak.rpm ? `At ${whole(rpm)} turns a minute it pulls ${trim(load)} N·m. It can stay here.` : `It pulls ${trim(load)} N·m here, but it cannot stay. Let go and see.`;
  if (n.slid !== null && rpm < d.peak.rpm && load > d.start) return `It could not stay at ${n.slid}. Left of the peak, a little slower means a little weaker, so it slides down to a stop.`;
  if (n.stalled) return `The load needs ${trim(load)} N·m. At standstill the line is at ${trim(d.start)}, so it cannot start.`;
  if (load > best) return "The load is above the whole line, so no speed can hold it.";
  if (load > best * 0.9) return `Close to the peak. ${trim(best - load)} N·m more and it lets go.`;
  if (load < 1) return "No load, no slip, almost no pull.";
  return `It settles where the line meets the load: ${whole(n.goal ? n.goal.rpm : rpm)} turns a minute.`;
}

export function rotorSentence(d, r2) {
  if (!d.peak.possible) return "So much resistance that it pulls hardest standing still. It starts well, but slips a lot.";
  const best = trim(d.peak.torque), at = `${whole(d.peak.rpm)} turns a minute`;
  if (r2 === d.home.r2) return `The peak is ${best} N·m, at ${at}.`;
  return `The peak ${Math.abs(d.peak.torque - d.basePeak.torque) < 0.05 ? "is still" : "is"} ${best} N·m, but now at ${at}.`;
}

export function supplySentence(d, motor) {
  const k = (d.c.v / d.c.f) / (motor.v_line_v / motor.f_rated_hz); // how strong the field is, 1 as built
  const more = k > 1.1 ? "A real iron core would be overfull at this voltage, so do not trust the numbers here."
    : k < 0.97 ? "The field is weaker than it was built for, and so is the peak."
      : d.c.f < motor.f_rated_hz * 0.6 ? "This slow, the stator's own resistance takes a larger share, so the peak drops." : "";
  return `The supply gives ${whole(d.c.v)} V, and the field turns at ${whole(d.ns)}. ${more}`;
}
