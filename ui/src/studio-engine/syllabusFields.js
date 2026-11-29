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
    ["f_hz", "100"],
    ["fs_hz", "80"],
    ["harmonics", "5"],
  ],
  bridge: [
    ["kind", "wheatstone"],
    ["r2", "100"],
    ["r3", "200"],
    ["r4", "100"],
    ["c3", "0.000001"],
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
    ["kva", "10"],
    ["v_lv", "230"],
    ["v_hv", "2300"],
    ["oc_v", "230"],
    ["oc_i", "2"],
    ["oc_p", "200"],
    ["sc_v", "120"],
    ["sc_i", "4"],
    ["sc_p", "300"],
    ["load_frac", "1"],
    ["pf", "0.8"],
    ["v", "400"],
    ["f_hz", "50"],
    ["poles", "4"],
    ["r1", "0.5"],
    ["x1", "1.2"],
    ["x2", "1.2"],
    ["xm", "40"],
    ["i", "10"],
    ["pf_type", "lag"],
    ["xs", "8"],
    ["ra", "0.5"],
    ["kt", "1.2"],
    ["t_load", "20"],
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
    ["r_ohm", "1000"],
    ["v_rms", "10"],
    ["x_ohm", "10"],
  ],
  digital: [
    ["gates", "AND,NOT"],
    ["delay_ns", "2"],
  ],
  meter: [
    ["kind", "ammeter_shunt"],
    ["rm", "100"],
    ["im_fs", "0.001"],
    ["i_range", "0.1"],
    ["v_range", "10"],
  ],
};

const VISIBLE = {
  signals: {
    convolution: ["kind", "x", "h"],
    sampling: ["kind", "f_hz", "fs_hz"],
    series: ["kind", "harmonics"],
  },
  bridge: {
    wheatstone: ["kind", "r2", "r3", "r4"],
    kelvin: ["kind", "r2", "r3", "r4"],
    maxwell: ["kind", "r2", "r3", "c3"],
    hay: ["kind", "r2", "r3", "c3"],
    schering: ["kind", "r2", "r4", "c3"],
  },
  machine: {
    transformer: ["kind", "kva", "v_lv", "v_hv", "oc_p", "sc_p", "load_frac", "pf"],
    induction: ["kind", "v", "f_hz", "poles", "r2", "x2", "slip"],
    synchronous: ["kind", "v", "i", "pf", "pf_type", "xs", "ra"],
    dc: ["kind", "v", "ra", "kt", "t_load"],
  },
  circuit: {
    thevenin: ["kind", "vin", "r1", "r2"],
    load_line: ["kind", "vin", "r_ohm"],
    ac: ["kind", "v_rms", "r_ohm", "x_ohm"],
  },
  meter: {
    ammeter_shunt: ["kind", "rm", "im_fs", "i_range"],
    voltmeter_multiplier: ["kind", "rm", "im_fs", "v_range"],
  },
};

export function visibleFieldKeys(studio, values) {
  const groups = VISIBLE[studio];
  if (!groups) return (FIELDS[studio] || []).map(([key]) => key);
  return groups[values.kind] || Object.values(groups)[0];
}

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
  fs_hz: "fs (Hz)",
  harmonics: "Harmonics",
  c3: "C3 (F)",
  kva: "kVA",
  v_lv: "Vlv",
  v_hv: "Vhv",
  oc_v: "OC V",
  oc_i: "OC I",
  oc_p: "OC P",
  sc_v: "SC V",
  sc_i: "SC I",
  sc_p: "SC P",
  load_frac: "Load pu",
  pf: "pf",
  v: "V",
  poles: "Poles",
  r1: "R1",
  x1: "X1",
  x2: "X2",
  xm: "Xm",
  i: "I",
  pf_type: "pf",
  xs: "Xs",
  ra: "Ra",
  kt: "Kt",
  t_load: "T load",
  delay_ns: "td (ns)",
  v_range: "V range",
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
    pf_type: [
      ["lag", "Lag"],
      ["lead", "Lead"],
      ["unity", "Unity"],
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

export const OUT_SKIP = new Set(["ok", "unchecked", "cannot_do", "error", "tool", "figures", "figure_svg", "result", "volt_second", "devices_on", "y"]);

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
  eta_percent: "η %",
  torque_nm: "T",
  s_tmax: "s at Tmax",
  torque_max_nm: "Tmax",
  torque_start_nm: "Tstart",
  sync_rad_s: "ωs",
  regulation_percent: "Reg %",
  e_mag_v: "|E|",
  ia_a: "Ia",
  omega_rad_s: "ω",
  vm_pu: "Vr pu",
  vr_kv: "Vr kV",
  angle_deg: "θ °",
  vth_v: "Vth",
  rth_ohm: "Rth",
  isc_a: "Isc",
  i_rms_a: "Irms",
  z_ohm: "|Z|",
  gamma_mag: "|Γ|",
  vswr: "VSWR",
  unknown: "Unknown",
  path_ns: "path ns",
  gate_count: "Gates",
  rm_ohm: "Rm",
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
    } else if (key === "topology" || key === "kind" || key === "load" || key === "pf_type") {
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
