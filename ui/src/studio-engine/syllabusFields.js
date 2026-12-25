/** Fields of the converter studios: DC to DC, rectifiers, inverters. The other small studios are in bench/fields.js. */

export const FIELDS = {
  dcdc: [
    ["topology", "buck"],
    ["vin", "12"],
    ["duty", "0.4"],
    ["l_h", "0.0001"],
    ["c_f", "0.0001"],
    ["fs_hz", "50000"],
    ["r_ohm", "10"],
  ],
  rectifier: [
    ["topology", "full1"],
    ["v_rms", "230"],
    ["alpha_deg", "30"],
    ["load", "R"],
    ["ls_h", "0"],
    ["r_ohm", "10"],
  ],
  inverter: [
    ["kind", "six-step"],
    ["vdc", "100"],
    ["ma", "0.8"],
    ["mf", "15"],
    ["r_ohm", "10"],
    ["l_h", "0"],
    ["f_hz", "50"],
  ],
};

export const LABELS = {
  topology: "Topology",
  vin: "Input voltage (V)",
  duty: "Duty, 0 to 1",
  l_h: "Inductor (H)",
  c_f: "Capacitor (F)",
  fs_hz: "Switching (Hz)",
  r_ohm: "Load (Ω)",
  v_rms: "Supply, rms (V)",
  alpha_deg: "Firing angle (°)",
  load: "Kind of load",
  ls_h: "Source inductance (H)",
  kind: "Kind",
  vdc: "DC supply (V)",
  ma: "Modulation index",
  mf: "Pulses per cycle",
  f_hz: "Output (Hz)",
};

export const SELECTS = {
  dcdc: {
    topology: [
      ["buck", "Buck"],
      ["boost", "Boost"],
      ["buck-boost", "Buck-boost"],
    ],
  },
  rectifier: {
    topology: [
      ["hw1", "1-phase half"],
      ["semi1", "1-phase semi"],
      ["full1", "1-phase full"],
      ["hw3", "3-phase half"],
      ["semi3", "3-phase semi"],
      ["full3", "3-phase full"],
    ],
    load: [
      ["R", "Resistor"],
      ["RL", "Resistor and coil"],
      ["RLE", "Motor or battery"],
      ["CC", "Constant current"],
    ],
  },
  inverter: {
    kind: [
      ["six-step", "Square wave"],
      ["spwm", "Pulse width (SPWM)"],
    ],
  },
};

export const OUT_LABELS = {
  ...LABELS,
  vo_v: "Output (V)",
  delta_il_a: "Inductor ripple (A)",
  delta_vo_v: "Output ripple (V)",
  ccm: "Current never stops",
  overlap_deg: "Overlap (°)",
  v1_peak_v: "Wanted part, peak (V)",
  vab_peak_v: "Output, peak (V)",
};

/** Values that belong to a part on the drawing: { field: part type }. The drawing holds them, and the box shows them. */
export const PART_FIELDS = {
  dcdc: { vin: "source_v", l_h: "inductor", c_f: "capacitor", r_ohm: "resistor" },
  rectifier: { v_rms: "source_v", r_ohm: "resistor" },
  inverter: { vdc: "source_v", r_ohm: "resistor", l_h: "inductor" },
};

/** The model's inputs, with the drawing's part values over the stored ones. `nodes` are { type, value }. */
export function studyBody(kind, values, nodes) {
  const body = bodyFromValues(kind, values);
  for (const [key, type] of Object.entries(PART_FIELDS[kind] || {})) {
    const value = Number(nodes.find((n) => n.type === type)?.value);
    if (value) body[key] = value;
  }
  if (kind === "inverter" && !nodes.some((n) => n.type === "inductor")) body.l_h = 0;
  return body;
}

/** Dense PE readout order per studio. */
export const PE_READOUT_KEYS = {
  dcdc: ["vo_v", "duty", "delta_il_a", "delta_vo_v", "ccm"],
  rectifier: ["vo_v", "alpha_deg", "overlap_deg"],
  inverter: ["v1_peak_v", "vab_peak_v", "ma", "mf"],
};

/** Fields shown in the PE study rail (topology/kind live on preset chips). */
export const PE_RAIL_FIELDS = {
  dcdc: ["duty", "vin", "fs_hz", "l_h", "c_f", "r_ohm"],
  rectifier: ["alpha_deg", "v_rms", "load", "ls_h", "r_ohm"],
  inverter: ["ma", "mf", "vdc", "f_hz", "r_ohm", "l_h"],
};

export function defaultsFor(kind) {
  return Object.fromEntries(FIELDS[kind] || []);
}

export function bodyFromValues(kind, values) {
  const spec = FIELDS[kind] || [];
  const body = {};
  for (const [key, fallback] of spec) {
    const raw = values[key] ?? fallback;
    body[key] = key === "topology" || key === "kind" || key === "load" ? raw : Number(raw);
  }
  return body;
}

export function formatReadout(key, value) {
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value !== "number" || !Number.isFinite(value)) return String(value);
  if (key === "duty" || key === "ma") return value.toFixed(3);
  if (key.includes("deg")) return value.toFixed(1);
  if (Math.abs(value) >= 100 || Math.abs(value) < 0.01) return value.toPrecision(4);
  return value.toFixed(2);
}
