/** Shared syllabus field specs (SyllabusStudio + PE CircuitSandbox study rail). */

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
    ["f_hz", "50"],
  ],
  signals: [
    ["kind", "convolution"],
    ["x", "1,2,3"],
    ["h", "1,1"],
  ],
  bridge: [
    ["kind", "wheatstone"],
    ["r2", "100"],
    ["r3", "200"],
    ["r4", "100"],
  ],
  smith: [
    ["zl_re", "100"],
    ["zl_im", "50"],
    ["z0", "50"],
  ],
  machine: [
    ["kind", "induction"],
    ["slip", "0.04"],
    ["r2", "0.4"],
  ],
  power: [
    ["v_kv", "11"],
    ["r_ohm", "1"],
    ["x_ohm", "2"],
    ["p_mw", "1"],
    ["q_mvar", "0.2"],
  ],
  circuit: [
    ["kind", "thevenin"],
    ["vin", "10"],
    ["r1", "1000"],
    ["r2", "1000"],
  ],
  digital: [["gates", "AND,NOT"]],
  meter: [
    ["kind", "ammeter_shunt"],
    ["rm", "100"],
    ["im_fs", "0.001"],
    ["i_range", "0.1"],
  ],
};

export const LABELS = {
  topology: "Topology",
  vin: "Vin",
  duty: "Duty",
  l_h: "L (H)",
  c_f: "C (F)",
  fs_hz: "fs (Hz)",
  r_ohm: "R (Ω)",
  v_rms: "Vrms",
  alpha_deg: "α (°)",
  load: "Load",
  ls_h: "Ls (H)",
  kind: "Kind",
  vdc: "Vdc",
  ma: "ma",
  mf: "mf",
  f_hz: "f (Hz)",
  x: "x",
  h: "h",
  r2: "R2",
  r3: "R3",
  r4: "R4",
  zl_re: "Zl real",
  zl_im: "Zl imag",
  z0: "Z0",
  slip: "Slip",
  v_kv: "V (kV)",
  x_ohm: "X (Ω)",
  p_mw: "P (MW)",
  q_mvar: "Q (Mvar)",
  r1: "R1",
  gates: "Gates",
  rm: "Rm",
  im_fs: "Im fs",
  i_range: "I range",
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
      ["hw1", "1φ half"],
      ["semi1", "1φ semi"],
      ["full1", "1φ full"],
      ["hw3", "3φ half"],
      ["semi3", "3φ semi"],
      ["full3", "3φ full"],
    ],
    load: [
      ["R", "R"],
      ["RL", "RL"],
      ["RLE", "RLE"],
      ["CC", "Constant current"],
    ],
  },
  inverter: {
    kind: [
      ["six-step", "Six-step"],
      ["spwm", "SPWM"],
    ],
  },
  signals: {
    kind: [
      ["convolution", "Convolution"],
      ["sampling", "Sampling"],
      ["series", "Fourier series"],
    ],
  },
  bridge: {
    kind: [
      ["wheatstone", "Wheatstone"],
      ["kelvin", "Kelvin"],
      ["maxwell", "Maxwell"],
      ["hay", "Hay"],
      ["schering", "Schering"],
    ],
  },
  machine: {
    kind: [
      ["transformer", "Transformer"],
      ["induction", "Induction"],
      ["synchronous", "Synchronous"],
      ["dc", "DC"],
    ],
  },
  circuit: {
    kind: [
      ["thevenin", "Thevenin"],
      ["load_line", "Diode load line"],
      ["ac", "AC phasor"],
    ],
  },
  meter: {
    kind: [
      ["ammeter_shunt", "Ammeter shunt"],
      ["voltmeter_multiplier", "Voltmeter multiplier"],
    ],
  },
};

export const OUT_SKIP = new Set(["ok", "unchecked", "cannot_do", "error", "tool", "figures", "figure_svg", "result", "volt_second", "devices_on"]);

export const OUT_LABELS = {
  ...LABELS,
  vo_v: "Vo",
  delta_il_a: "ΔIL",
  delta_vo_v: "ΔVo",
  delta_il: "ΔIL",
  lcrit_h: "Lcrit",
  ccm: "CCM",
  overlap_deg: "μ (°)",
  alias_hz: "Alias (Hz)",
  y: "y[n]",
  v1_peak_v: "V1 pk",
  vab_peak_v: "Vab pk",
  vdc: "Vdc",
};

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
  inverter: ["ma", "mf", "vdc", "f_hz", "r_ohm"],
};

export function defaultsFor(kind) {
  return Object.fromEntries(FIELDS[kind] || []);
}

export function bodyFromValues(kind, values) {
  const spec = FIELDS[kind] || [];
  const body = {};
  for (const [key, fallback] of spec) {
    const raw = values[key] ?? fallback;
    if (key === "x" || key === "h" || key === "gates") {
      body[key] = String(raw)
        .split(",")
        .map((part) => (key === "gates" ? part.trim() : Number(part)));
    } else if (key === "topology" || key === "kind" || key === "load") {
      body[key] = raw;
    } else if (key === "ccm") {
      body[key] = raw === true || raw === "true";
    } else {
      body[key] = Number(raw);
    }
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
