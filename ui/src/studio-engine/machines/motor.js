/**
 * The page's own small model of a three-phase induction motor (star connected), so that a drag answers at once and
 * the run-up and the stall can be seen. Arc's Python solver gives the settled numbers and their Verified marks;
 * motor.test.js holds this model to that solver.
 *
 * A "doc" is the state the page shares with agents: { motor, load_nm, v_follows_f, slip, speed_rpm }.
 */
const motor = (v_line_v, f_hz, f_rated_hz, poles, r1_ohm, x1_ohm, r2_ohm, x2_ohm, xm_ohm) => ({ v_line_v, f_hz, f_rated_hz, poles, r1_ohm, x1_ohm, r2_ohm, x2_ohm, xm_ohm });

/** The course motors, under the server's names for them. */
export const EXAMPLES = {
  "400v_50hz": { motor: motor(400, 50, 50, 4, 0.5, 1.2, 0.4, 1.2, 40), load_nm: 50 },
  "460v_60hz": { motor: motor(460, 60, 60, 4, 0.641, 1.106, 0.332, 0.464, 26.3), load_nm: 60 },
};
export const START = { ...EXAMPLES["400v_50hz"], v_follows_f: false, slip: null, speed_rpm: null };

/** What the server accepts: [smallest, largest]. */
export const LIMITS = { v_line_v: [1, 100000], f_hz: [1, 1000], f_rated_hz: [1, 1000], poles: [2, 48], r1_ohm: [0, 10000], x1_ohm: [0.001, 10000], r2_ohm: [0.001, 10000], x2_ohm: [0.001, 10000], xm_ohm: [0.001, 100000] };

/** The same rotor cast in another metal. Resistance follows resistivity: aluminium 2.8, copper 1.7, brass 6.4 (10⁻⁸ Ω·m). */
export const METALS = [{ id: "copper", name: "Copper", k: 0.6 }, { id: "aluminium", name: "Aluminium", k: 1 }, { id: "brass", name: "Brass", k: 2.3 }];

/** The circuit at the supply frequency. A drive cannot give more than the motor's voltage, so above rated frequency it stays there. */
export function circuit({ motor: m, v_follows_f }) {
  const k = m.f_hz / m.f_rated_hz;
  return { v: m.v_line_v * (v_follows_f ? Math.min(k, 1) : 1), f: m.f_hz, poles: m.poles, r1: m.r1_ohm, x1: m.x1_ohm * k, r2: m.r2_ohm, x2: m.x2_ohm * k, xm: m.xm_ohm * k };
}

export const syncRpm = (c) => (120 * c.f) / c.poles;

/** Everything at one slip, from the two loop equations of one phase. The rotor's is multiplied by the slip, so slip 0 is not special. */
export function at(c, slip) {
  const v = c.v / Math.sqrt(3);
  const x1 = c.x1 + c.xm, dx = slip * (c.x2 + c.xm); // rotor loop: r2 + j dx
  const re = c.r1 * c.r2 - x1 * dx + slip * c.xm * c.xm, im = c.r1 * dx + x1 * c.r2, det = re * re + im * im;
  const i1r = (v * (c.r2 * re + dx * im)) / det, i1i = (v * (dx * re - c.r2 * im)) / det;
  const current = Math.hypot(i1r, i1i);
  const gap = (3 * c.r2 * slip * (v * c.xm) ** 2) / det; // power across the air gap
  const torque = gap / ((2 * Math.PI * syncRpm(c)) / 60);
  return { slip, rpm: syncRpm(c) * (1 - slip), torque, current, rotorCurrent: (v * Math.abs(slip) * c.xm) / Math.sqrt(det), efficiency: slip >= 0 && slip <= 1 && i1r > 0 ? (100 * gap * (1 - slip)) / (3 * v * i1r) : null };
}

/** The most it can pull while motoring. `possible` is false when that is already at standstill. */
export function peak(c) {
  const x = c.x1 + c.xm, d = c.r1 * c.r1 + x * x;
  const slip = c.r2 / Math.hypot((c.r1 * c.xm * c.xm) / d, (c.xm * (c.r1 * c.r1 + c.x1 * x)) / d + c.x2);
  return { slip, possible: slip < 1, ...at2(c, Math.min(slip, 1)) };
}
const at2 = (c, slip) => { const a = at(c, slip); return { torque: a.torque, rpm: a.rpm }; };

/** Where a steady load lets it settle, or null when it stalls. */
export function settle(c, load) {
  const p = peak(c);
  if (load > p.torque) return null;
  let lo = 0, hi = Math.min(p.slip, 1);
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (at(c, mid).torque < load) lo = mid;
    else hi = mid;
  }
  return at(c, load > 0 ? (lo + hi) / 2 : 0);
}

/** Where it ends up from this speed if nothing else changes. Left of the peak it must beat the load now, or it stalls. */
export function rest(c, rpm, load) {
  const q = settle(c, load);
  return q && (rpm >= peak(c).rpm || at(c, 1 - rpm / syncRpm(c)).torque > load) ? q : null;
}

/** kg·m²: rotor and drum (larger for a stronger motor), plus the hanging weight on a drum of 10 cm radius. */
export const inertia = (c, load) => 0.3 * Math.max(1, peak(c).torque / 166) + (load / 0.981) * 0.01;

const STEPS = 24;
/** The speed `dt` seconds later: J dω/dt = torque − load. The load cannot drag it backwards, because then it rests on the floor. */
export function advance(c, rpm, load, dt) {
  const J = inertia(c, load), goal = rest(c, rpm, load)?.rpm, ns = syncRpm(c);
  let n = rpm;
  for (let i = 0; i < STEPS; i += 1) {
    const next = Math.max(0, n + (((at(c, 1 - n / ns).torque - load) / J) * (dt / STEPS) * 30) / Math.PI);
    // A step that would jump over the settled speed has arrived.
    if (goal !== undefined && (next - goal) * (n - goal) <= 0) return goal;
    n = next;
  }
  return goal !== undefined && Math.abs(n - goal) < 0.5 ? goal : n;
}

/** `doc` with some settings changed, the way the server changes them. */
export function overlay(doc, values) {
  const out = { ...doc, motor: { ...doc.motor } };
  for (const [key, value] of Object.entries(values)) {
    if (key in out.motor) out.motor[key] = value;
    else if (key === "follow_load") out.slip = out.speed_rpm = null;
    else if (key === "slip" || key === "speed_rpm") { out.slip = out.speed_rpm = null; out[key] = value; }
    else out[key] = value;
  }
  return out;
}

/** Two edits as one, for edits that wait to be sent. The later one wins. */
export function join(first, later) {
  const out = { ...first, ...later };
  const chosen = ["slip", "speed_rpm", "follow_load"].filter((k) => k in later).at(-1);
  if (chosen) for (const k of ["slip", "speed_rpm", "follow_load"]) if (k !== chosen) delete out[k];
  return out;
}

// The names another page uses for the motor's values. Its reactances are given at the supply frequency.
const SENT = { v: ["v_line_v"], f_hz: ["f_hz", "f_rated_hz"], poles: ["poles"], r1: ["r1_ohm"], x1: ["x1_ohm"], r2: ["r2_ohm"], x2: ["x2_ohm"], xm: ["xm_ohm"], slip: ["slip"] };

/** Values for an induction motor sent from another page, as an edit to the shared motor (one undo takes it back). */
export function sentMotor(values) {
  const out = {};
  for (const [from, keys] of Object.entries(SENT)) for (const key of keys) {
    const v = Number(values[from]), [lo, hi] = LIMITS[key] || [-1, 2];
    if (values[from] !== undefined && values[from] !== null && values[from] !== "" && v >= lo && v <= hi) out[key] = v;
  }
  return Object.keys(out).length ? { ...EXAMPLES["400v_50hz"].motor, ...out } : null;
}

/** The course motor a motor was made from: the one that shares most values with it. Its curve is drawn faintly behind. */
export function baseOf(m) {
  const same = ([, e]) => Object.keys(e.motor).filter((k) => e.motor[k] === m[k]).length;
  return Object.entries(EXAMPLES).reduce((a, b) => (same(b) > same(a) ? b : a))[0];
}

/** What follows from the doc, worked out once per change. */
export function derive(doc) {
  const c = circuit(doc), base = baseOf(doc.motor), home = circuit({ ...START, motor: EXAMPLES[base].motor });
  const top = peak(c), basePeak = peak(home);
  return {
    c, base, home, basePeak, peak: top, ns: syncRpm(c), homeNs: syncRpm(home), start: at(c, 1).torque,
    loadMax: Math.ceil((1.25 * Math.max(top.torque, basePeak.torque)) / 10) * 10,
    chosen: doc.speed_rpm ?? (doc.slip === null ? null : syncRpm(c) * (1 - doc.slip)),
    metal: METALS.reduce((a, b) => { const far = (q) => Math.abs(Math.log((q.k * EXAMPLES[base].motor.r2_ohm) / doc.motor.r2_ohm)); return far(b) < far(a) ? b : a; }).id,
    same: JSON.stringify(c) === JSON.stringify(home),
  };
}

/* Numbers in a student's notation. */
const minus = (s) => String(s).replace("-", "−");
/** Rounded, without zeros that say nothing: 50, 166.2 */
export const trim = (v, d = 1) => minus(Number(v.toFixed(d)) || 0);
/** Rounded, always with the same number of decimals, so that a live number does not jump about. */
export const fix = (v, d = 0) => minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));
