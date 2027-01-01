/**
 * What each small studio asks for and what it tells you, in a student's words.
 *
 * ask   [model key, name, unit, min, max, step, start, factor?]   `factor` turns the shown unit into the model's unit
 *       a step of "log" makes the slider move in equal ratios, for values that span decades
 * tell  [name, (results, inputs) => value, unit]                  the first one is the main answer
 * say   one sentence about what the numbers mean
 */
const pct = 0.01;
const micro = 1e-6;
const rpm = (rad) => (rad * 30) / Math.PI;
const n = (v, d = 0) => v.toFixed(d).replace("-", "−");

const PREFIX = [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
const TAKES_PREFIX = new Set(["Ω", "V", "A", "W", "H", "F"]);
/** Four figures at most, and none that say nothing: 200 Ω, 16.55%, 10 mA. */
export function brief(value, unit = "") {
  if (!Number.isFinite(value)) return "no limit";
  const round = (v) => String(Number(v.toPrecision(4))).replace("-", "−");
  if (value && TAKES_PREFIX.has(unit) && !(Math.abs(value) >= 0.1 && Math.abs(value) < 10000)) {
    const [size, letter] = PREFIX.find(([k]) => Math.abs(value) >= k * 0.99995) || PREFIX.at(-1);
    return `${round(value / size)} ${letter}${unit}`;
  }
  return `${round(value)}${unit === "%" || unit === "°" || !unit ? "" : " "}${unit}`;
}

const R2 = ["r2", "R2", "Ω", 1, 10000, "log", 100];
const R3 = ["r3", "R3", "Ω", 1, 10000, "log", 200];
const R4 = ["r4", "R4", "Ω", 1, 10000, "log", 100];
const C3 = ["c3", "C", "µF", 0.001, 10, "log", 1, micro];
const METER = [["rm", "Coil resistance", "Ω", 10, 1000, 10, 100], ["im_fs", "Full-scale current", "mA", 0.05, 10, "log", 1, 1e-3]];

export const BENCH = {
  machine: {
    title: "Machines",
    kinds: {
      induction: {
        name: "Induction motor", lesson: "induction-motor", practise: "induction_torque_slip",
        ask: [["slip", "Slip", "%", 0.5, 100, 0.5, 4, pct], ["r2", "Rotor resistance", "Ω", 0.05, 3, 0.05, 0.4], ["x2", "Rotor leakage reactance", "Ω", 0.2, 5, 0.1, 1.2], ["v", "Line voltage", "V", 100, 690, 10, 400], ["f_hz", "Frequency", "Hz", 10, 60, 1, 50], ["poles", "Poles", "", 2, 8, 2, 4]],
        tell: [["Torque", (o) => o.torque_nm, "N·m"], ["Speed", (o, p) => rpm(o.sync_rad_s) * (1 - p.slip), "rpm"], ["Most torque", (o) => o.torque_max_nm, "N·m"], ["at a slip of", (o) => o.s_tmax * 100, "%"], ["Starting torque", (o) => o.torque_start_nm, "N·m"]],
        say: (o, p) => (p.slip > o.s_tmax ? "Past the top of the curve. If the load grows now, the motor stalls." : `It could pull ${n(o.torque_max_nm / o.torque_nm, 1)} times this torque before it stalls.`),
      },
      transformer: {
        name: "Transformer", lesson: "transformer", practise: "transformer_oc_sc",
        ask: [["load_frac", "Load", "% of rating", 5, 150, 5, 100, pct], ["pf", "Power factor of the load", "", 0.5, 1, 0.01, 0.8], ["kva", "Rating", "kVA", 5, 100, 1, 10], ["oc_p", "Loss with nothing connected", "W", 20, 440, 10, 200], ["sc_p", "Loss with the output shorted, at 4 A", "W", 50, 470, 10, 300], ["v_hv", "High-voltage side", "V", 400, 11000, 100, 2300]],
        tell: [["Efficiency", (o) => o.eta_percent, "%"], ["Iron loss, always there", (o) => o.p0_w, "W"], ["Copper loss at this load", (o) => o.pcu_w, "W"], ["Best load", (o) => o.x_max_efficiency * 100, "%"]],
        say: (o) => (Math.abs(o.pcu_w / o.p0_w - 1) < 0.15 ? "The two losses are about equal. This is as good as it gets." : `${o.pcu_w > o.p0_w ? "The copper loses more than the iron" : "The iron loses more than the copper"}. It is best at ${n(o.x_max_efficiency * 100)}% load, where both are equal.`),
      },
      synchronous: {
        name: "Synchronous generator", lesson: "rubber-band", practise: "synchronous_regulation",
        ask: [["i", "Current", "A", 0, 50, 1, 10], ["pf", "Power factor", "", 0.1, 1, 0.01, 0.8], ["pf_type", "Load", [["lag", "Lagging, like a motor"], ["lead", "Leading, like a capacitor"]], null, null, null, "lag"], ["v", "Terminal voltage, per phase", "V", 100, 7000, 10, 230], ["xs", "Synchronous reactance", "Ω", 0.5, 20, 0.5, 8], ["ra", "Winding resistance", "Ω", 0, 2, 0.05, 0.5]],
        tell: [["Voltage it makes inside", (o) => o.e_mag_v, "V"], ["Voltage regulation", (o) => o.regulation_percent, "%"]],
        say: (o) => (o.regulation_percent < 0 ? "The load holds the voltage up. Switch it off, and the voltage falls." : `Switch the load off, and the voltage jumps up by ${n(o.regulation_percent)}%.`),
      },
      dc: {
        name: "DC motor", lesson: "dc-motor", practise: "dc_speed",
        ask: [["t_load", "Load torque", "N·m", 0, 100, 1, 20], ["v", "Voltage", "V", 24, 500, 2, 220], ["ra", "Armature resistance", "Ω", 0.05, 3, 0.05, 0.5], ["kt", "Motor constant", "V·s/rad", 0.2, 3, 0.05, 1.2]],
        tell: [["Speed", (o) => rpm(o.omega_rad_s), "rpm"], ["Current", (o) => o.ia_a, "A"]],
        say: (o, p) => (o.omega_rad_s <= 0 ? "Too heavy. The motor cannot turn this load." : `With no load it would run at ${n(rpm(p.v / p.kt))} rpm. The load slows it by ${n(100 * (1 - (o.omega_rad_s * p.kt) / p.v), 1)}%.`),
      },
    },
  },
  power: {
    title: "One line, one town",
    kinds: {
      line: {
        name: "Short line", lesson: "long-line", practise: "two_paths",
        ask: [["p_mw", "Power the town takes", "MW", 0, 30, 0.1, 5], ["q_mvar", "Reactive power it takes", "Mvar", -10, 15, 0.1, 2], ["v_kv", "Voltage at the station", "kV", 3, 33, 0.5, 11], ["r_ohm", "Resistance of the line", "Ω", 0, 10, 0.1, 1], ["x_ohm", "Reactance of the line", "Ω", 0, 20, 0.1, 2]],
        tell: [["Voltage in town", (o) => o.vr_kv, "kV"], ["Lost on the way", (o) => (1 - o.vm_pu) * 100, "%"], ["Heat in the line", (o) => o.loss_mw, "MW"], ["Angle", (o) => o.angle_deg, "°"]],
        say: (o) => (o.vm_pu > 1.0005 ? "The town has more voltage than the station. Its capacitors push the voltage up." : o.vm_pu < 0.95 ? "More than 5% is lost. Lamps are dim and motors run hot." : "Within 5%, which customers will not notice."),
      },
    },
  },
  smith: {
    title: "Transmission lines",
    kinds: {
      load: {
        name: "Load on a line", lesson: "wire-echo", practise: "surge",
        ask: [["zl_re", "Resistance of the load", "Ω", 0, 500, 1, 100], ["zl_im", "Reactance of the load", "Ω", -300, 300, 1, 50], ["z0", "Impedance of the line", "Ω", 25, 300, 1, 50]],
        tell: [["Voltage sent back", (o) => o.gamma_mag * 100, "%"], ["Power sent back", (o) => o.gamma_mag ** 2 * 100, "%"], ["Standing wave ratio", (o) => o.vswr, ""]],
        say: (o) => (o.gamma_mag < 0.02 ? "Matched. Nothing comes back." : o.gamma_mag > 0.999 ? "Everything comes back. The load takes no power." : "The nearer the dot is to the middle, the less comes back. Drag it there."),
      },
    },
  },
  bridge: {
    title: "Bridges",
    // `ask` lists the knobs you turn first, then the parts that usually stay put. `knobs` says how many are knobs.
    kinds: {
      wheatstone: { name: "Wheatstone", lesson: "bridge-balance", practise: "bridge_balance", knobs: 1, ask: [["r3", "R3", "Ω", 1, 10000, "log", 500], R2, R4], unknown: [["r_x", "Unknown resistor", "Ω"]], say: "For ordinary resistors. At balance the unknown follows from the other three." },
      kelvin: { name: "Kelvin", lesson: "bridge-balance", practise: "bridge_balance", knobs: 2, ask: [["r3", "Ratio arm P", "Ω", 10, 10000, "log", 100], ["r2", "Standard resistor", "Ω", 0.001, 1, "log", 0.01], ["r4", "Ratio arm Q", "Ω", 10, 10000, "log", 100]], unknown: [["r_x", "Unknown resistor", "Ω"]], say: "For very small resistors. A second pair of ratio arms cancels the resistance of the connecting link." },
      maxwell: { name: "Maxwell", lesson: "bridge-balance", practise: "bridge_balance", knobs: 2, ask: [["r4", "R4", "Ω", 1, 10000, "log", 1000], C3, ["r2", "R2", "Ω", 1, 10000, "log", 100], ["r3", "R3", "Ω", 1, 10000, "log", 1000]], unknown: [["l_x", "Unknown inductance", "H"], ["r_x", "and its resistance", "Ω"]], say: "For ordinary coils. Turn R4 for the resistance and C for the inductance: the two hardly disturb each other." },
      hay: { name: "Hay", lesson: "bridge-balance", practise: "bridge_balance", knobs: 2, ask: [["r4", "R4", "Ω", 0.01, 10000, "log", 10], C3, ["r2", "R2", "Ω", 1, 10000, "log", 100], ["r3", "R3", "Ω", 1, 10000, "log", 1000], ["f_hz", "Frequency", "Hz", 50, 10000, "log", 1000]], unknown: [["l_x", "Unknown inductance", "H"], ["r_x", "and its resistance", "Ω"]], say: "For coils with very little resistance. Here the frequency is part of the answer." },
      schering: { name: "Schering", lesson: "bridge-balance", practise: "bridge_balance", knobs: 2, ask: [["r4", "R4", "Ω", 1, 10000, "log", 50], ["c4", "C4, across R4", "µF", 0.0001, 10, "log", 0.001, micro], ["r2", "R2", "Ω", 1, 10000, "log", 1000], ["c3", "Standard capacitor", "µF", 0.0001, 1, "log", 0.1, micro]], unknown: [["c_x", "Unknown capacitor", "F"], ["r_x", "and its loss resistance", "Ω"]], say: "For capacitors and insulation. R4 finds the capacitance and C4 finds the loss." },
    },
  },
  circuit: {
    title: "Circuit studies",
    kinds: {
      thevenin: {
        name: "Thevenin", lesson: "black-box", practise: "thevenin",
        ask: [["vin", "Supply", "V", 1, 50, 0.5, 10], ["r1", "Top resistor", "Ω", 10, 100000, "log", 1000], ["r2", "Bottom resistor", "Ω", 10, 100000, "log", 1000]],
        tell: [["Open-circuit voltage", (o) => o.vth_v, "V"], ["Resistance behind it", (o) => o.rth_ohm, "Ω"], ["Short-circuit current", (o) => o.isc_a, "A"]],
        say: (o) => `From outside, this divider is a ${n(o.vth_v, 2)} V source behind one resistor. Nothing you connect can tell the difference.`,
      },
      load_line: {
        name: "Diode load line", lesson: "one-way-street", practise: "diode_average",
        ask: [["vin", "Supply", "V", 0.2, 12, 0.1, 5], ["r_ohm", "Resistor", "Ω", 10, 10000, "log", 1000]],
        tell: [["Voltage on the diode", (o) => o.v_d, "V"], ["Current", (o) => o.i_a, "A"]],
        say: (o, p) => (o.i_a < 1e-6 ? "Too little voltage. The diode stays off." : `The two lines cross where both parts agree. The resistor takes the other ${n(p.vin - o.v_d, 2)} V.`),
      },
      ac: {
        name: "AC load", lesson: "spinning-arrows", practise: "pf_correction",
        ask: [["r_ohm", "Resistance", "Ω", 0, 100, 1, 10], ["x_ohm", "Reactance", "Ω", -100, 100, 1, 10], ["v_rms", "Voltage", "V", 1, 400, 1, 230]],
        tell: [["Current", (o) => o.i_rms_a, "A"], ["Impedance", (o) => o.z_ohm, "Ω"], ["Power factor", (o) => o.pf, ""]],
        say: (o, p) => (p.x_ohm > 0 ? "The current runs behind the voltage: a coil." : p.x_ohm < 0 ? "The current runs ahead of the voltage: a capacitor." : "In step. All of the current does work."),
      },
    },
  },
  meter: {
    title: "Make a meter read more",
    kinds: {
      ammeter_shunt: {
        name: "Ammeter", lesson: "meter-range", practise: "meter_range_extension",
        ask: [["i_range", "Current to read", "A", 0.02, 100, "log", 0.1], ...METER],
        tell: [["Resistor to add beside it", (o) => o.r_ohm, "Ω"], ["Share that goes round the coil", (o, p) => 100 * (1 - p.im_fs / p.i_range), "%"]],
        say: () => "Almost all of the current takes the easy way past the coil. That way is the shunt.",
      },
      voltmeter_multiplier: {
        name: "Voltmeter", lesson: "meter-range", practise: "meter_range_extension",
        ask: [["v_range", "Voltage to read", "V", 1, 1000, "log", 10], ...METER],
        tell: [["Resistor to add in line", (o) => o.r_ohm, "Ω"], ["Voltage the coil itself takes", (o, p) => p.im_fs * p.rm, "V"]],
        say: () => "The extra resistor takes nearly all of the voltage, so the coil never sees it.",
      },
    },
  },
};

const FIELD = ["key", "name", "unit", "min", "max", "step", "start", "factor"];
/** The asked-for values as objects. A choice has `options` in place of a unit. */
export const asks = (kind) => kind.ask.map((row) => {
  const f = Object.fromEntries(FIELD.map((k, i) => [k, row[i]]));
  return Array.isArray(f.unit) ? { ...f, options: f.unit, unit: "" } : { ...f, factor: f.factor ?? 1 };
});
export const starts = (kind) => Object.fromEntries(asks(kind).map((f) => [f.key, f.start]));
/**
 * What a studio opens with: its own starting values, plus any sent from another page in the model's units.
 * A sent value is kept exactly, even past the end of its slider, so the page never shows a different problem.
 */
export function opening(studio, sent) {
  const { kinds } = BENCH[studio];
  const all = Object.fromEntries(Object.keys(kinds).map((k) => [k, starts(kinds[k])]));
  const mine = sent?.kind === studio ? sent.values || {} : {};
  const kindId = Object.hasOwn(kinds, mine.kind) ? mine.kind : Object.keys(kinds)[0];
  for (const f of asks(kinds[kindId])) {
    const v = mine[f.key];
    if (f.options) { if (f.options.some(([o]) => o === v)) all[kindId][f.key] = v; continue; }
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) all[kindId][f.key] = Number((Number(v) / f.factor).toPrecision(12));
  }
  return { kindId, all };
}
/** Shown values to the model's own units. */
export const inputs = (kind, values) => Object.fromEntries(asks(kind).map((f) => [f.key, f.options ? values[f.key] : Number((values[f.key] * f.factor).toPrecision(12))]));

/** Slider position and back. Log sliders have 200 steps unless the field says otherwise, and land on round numbers (three figures). */
export const toSlider = (f, v) => (f.step === "log" ? Math.round(((f.steps || 200) * Math.log(Math.min(f.max, Math.max(f.min, v)) / f.min)) / Math.log(f.max / f.min)) : v);
/** Round numbers where they fit. A third digit where two would land on the same number, or an arrow key would get stuck. */
export function fromSlider(f, s) {
  if (f.step !== "log") return s;
  const steps = f.steps || 200;
  const v = f.min * (f.max / f.min) ** (s / steps);
  if (s === 0 || s === steps) return Number(v.toPrecision(6));
  const round = [2, 3, 4].map((digits) => Number(v.toPrecision(digits)));
  return round.find((r) => toSlider(f, r) === s) ?? v;
}
