/** The motor behind "This motor won't start": a slip-ring induction motor on a hoist.
 *  Per winding, reactances at 50 Hz, rotor values seen from the stator.
 *  Torque is the Thevenin form of the equivalent circuit, the same one Arc's Python solver uses. */
export const MOTOR = { vLine: 400, f: 50, poles: 4, r1: 3, x1: 5, r2: 2.5, x2: 5, xm: 130 };
export const LOAD_NM = 80; // the crate, as torque at the drum
export const R_MAX = 40; // ohms the starting resistor can add
export const J = 1.6; // kg m^2, rotor, drum and crate together
export const SYNC_RAD_S = (4 * Math.PI * MOTOR.f) / MOTOR.poles;

/** What the three faults look like. The student starts here. */
export const BROKEN = { fuses: [true, false, true], delta: false, rExt: 0 };

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const abs = (a) => Math.hypot(a[0], a[1]);

export const alive = (set) => set.fuses.filter(Boolean).length;
const windingVolts = (set, m = MOTOR) => (set.delta ? m.vLine : m.vLine / Math.sqrt(3));

/** Torque in N·m at slip `s`, with all three phases. */
function threePhaseTorque(set, s, m = MOTOR) {
  if (s <= 0) return 0;
  const z1 = [m.r1, m.x1];
  const zm = [0, m.xm];
  const vth = windingVolts(set, m) * abs(div(zm, add(z1, zm)));
  const zth = div(mul(z1, zm), add(z1, zm));
  const r = (m.r2 + set.rExt) / s;
  const total = add(zth, [r, m.x2]);
  return (3 * vth * vth * r) / (SYNC_RAD_S * abs(total) ** 2);
}

/** With a phase missing there is no turning field, so a still rotor gets no torque. */
export const torque = (set, slip) => (alive(set) === 3 ? threePhaseTorque(set, slip) : 0);
export const startTorque = (set) => torque(set, 1);
export const starts = (set) => startTorque(set) > LOAD_NM;

/** Current in each of the three lines with the rotor at `slip`, in amps. */
export function lineCurrents(set, slip = 1, m = MOTOR) {
  const rotor = slip > 0 ? [(m.r2 + set.rExt) / slip, m.x2] : [1e9, 0];
  const zm = [0, m.xm];
  const z = abs(add([m.r1, m.x1], div(mul(zm, rotor), add(zm, rotor))));
  const n = alive(set);
  if (n < 2) return [0, 0, 0];
  if (n === 2) {
    // Two lines left: the windings hang between them, in series-parallel.
    const amps = m.vLine / (set.delta ? (2 / 3) * z : 2 * z);
    return set.fuses.map((ok) => (ok ? amps : 0));
  }
  const amps = set.delta ? (Math.sqrt(3) * m.vLine) / z : m.vLine / Math.sqrt(3) / z;
  return [amps, amps, amps];
}

/** One step of the hoist. `w` is shaft speed in rad/s. The brake stops the crate running backwards. */
export function step(w, set, dt) {
  const slip = 1 - w / SYNC_RAD_S;
  const drive = alive(set) === 3 ? threePhaseTorque(set, slip) : 0;
  return Math.max(0, Math.min(SYNC_RAD_S, w + ((drive - LOAD_NM) / J) * dt));
}

export const rpm = (w) => (w * 60) / (2 * Math.PI);

/** One sentence on what the motor is doing now. Says what is seen, then where to look. */
export function say(set, w) {
  const turning = w > 1;
  if (alive(set) < 2) return "Nothing at all. Most of the supply never reaches the motor.";
  if (alive(set) === 2) return "It hums and stays put. Something is missing.";
  if (turning) {
    if (torque(set, 1 - w / SYNC_RAD_S) < LOAD_NM - 0.5) return "It is slowing down.";
    return set.rExt > 2 ? "It is lifting. Take the resistor out to go faster." : "It is lifting.";
  }
  if (!set.delta) return "All three lines are live, and it still cannot lift. Compare the terminal links with the nameplate.";
  if (starts(set)) return "It is starting to move.";
  if (set.rExt > 10) return "Too much rotor resistance. The current is too small to lift the crate.";
  return "Nearly. It needs more torque to get the crate moving. Try the starting resistor.";
}
