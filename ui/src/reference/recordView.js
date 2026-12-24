/** Turns a reference record's raw fields into rows and tables a student can read. */

const LABELS = {
  diameter_m: ["Diameter", "m"], gmr_m: ["Geometric mean radius (GMR)", "m"],
  r_dc_ohm_per_km_20c: ["DC resistance at 20 °C", "Ω/km"], r_ac_ohm_per_km_75c: ["AC resistance at 75 °C", "Ω/km"],
  default_spacing_m: ["Spacing Arc uses if you give none", "m"], alpha_per_c: ["Change in resistance per degree", "per °C"], base_temp_c: ["Measured from", "°C"],
  body_mass_kg: ["Body weight", "kg"], f_nominal_hz: ["Normal frequency", "Hz"], f_min_hz: ["Lowest allowed", "Hz"], f_max_hz: ["Highest allowed", "Hz"],
  nominal_kv: ["Nominal voltage", "kV"], magnetic_multiple_min: ["Trips at once from", "× rated current"], magnetic_multiple_max: ["Certainly trips by", "× rated current"],
  max_disconnection_s: ["Must disconnect within", "s"], u0_v: ["Voltage to earth", "V"], kva_per_hp_min: ["Locked-rotor kVA per hp, from", ""], kva_per_hp_max: ["Locked-rotor kVA per hp, to", ""],
  ambient_base_c: ["Air temperature assumed", "°C"], max_current_carrying_conductors: ["Current-carrying conductors, at most", ""], insulation_column: ["Insulation rating", "°C"],
  ampacity_by_size: ["Allowable current by wire size", "A"], ambient_bands: ["Correction by air temperature", ""], conductor_bands: ["Correction by number of conductors", ""],
  ambient_c_min: ["From", "°C"], ambient_c_max: ["To", "°C"], factor_60: ["60 °C wire", ""], factor_75: ["75 °C wire", ""], factor_90: ["90 °C wire", ""],
  n_min: ["From", ""], n_max: ["To", ""], label: ["Range", ""], factor: ["Multiply by", ""], percent: ["Percent", "%"],
  formula_note: ["Formula", ""], cti_s: ["Time margin between relays", "s"], composite_error_percent: ["Composite error, at most", "%"], accuracy_limit_multiple: ["Accurate up to", "× rated current"],
  tdd_percent: ["Total demand distortion, at most", "%"], isc_il_min: ["Short-circuit ratio Isc/IL, from", ""], isc_il_max: ["Short-circuit ratio Isc/IL, below", ""],
  rds_on_ohm_max_25c_vgs10: ["On resistance at 25 °C, highest", "Ω"], rds_on_ohm_typ_25c_vgs10: ["On resistance at 25 °C, typical", "Ω"], rds_on_ohm_typ_100c_vgs10: ["On resistance at 100 °C, typical", "Ω"],
  v_gs_v: ["Gate voltage", "V"], id_a_test_condition: ["Test current", "A"], t_j_c_for_typ_hot: ["Junction temperature for the hot value", "°C"],
  um_kv_min: ["Highest system voltage, above", "kV"], um_kv_max: ["Highest system voltage, up to", "kV"], kt_default: ["Correction factor K_T", ""], xr_ratio: ["R/X ratio", ""], kappa_formula: ["Formula", ""],
  sn_mva: ["Base power", "MVA"], total_load_mw_default: ["Total load", "MW"], generators: ["Generators", ""], pmin_mw: ["Least", "MW"], pmax_mw: ["Most", "MW"],
  c2: ["c₂", "$/MW²h"], c1: ["c₁", "$/MWh"], c0: ["c₀", "$/h"], phase_shift_hv_to_lv_deg: ["Angle from HV to LV", "°"],
  nec_2017_name: ["Name in the 2017 code", ""], nec_2020_name: ["Name in the 2020 code", ""], nec_2023_name: ["Name in the 2023 code", ""], nec_2017_table_names: ["Name in the 2017 code", ""], nec_2020_table_names: ["Name in the 2020 code", ""],
};
/** Fields only Arc itself needs. */
const INTERNAL = new Set(["artifact", "engine", "workflow", "pandapower_loader", "matpower_name", "economic_dispatch_record", "boundary_policy", "r_75c_resistance_basis", "quantity"]);

const sentence = (key) => { const t = key.replace(/_/g, " "); return t.length < 3 ? t : t[0].toUpperCase() + t.slice(1); };
export const fieldName = (key) => { const [label, unit] = LABELS[key] || [sentence(key), ""]; return { label, unit }; };
const show = (v) => (v == null ? "–" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
const isTable = (v) => Array.isArray(v) && v.length > 0 && typeof v[0] === "object";

/** Notes that only tell a developer to look elsewhere. */
const FILLER = /check units in key name/i;
const FIRST_COLUMN = { ambient_bands: ["Air temperature", "°C"], conductor_bands: ["Conductors together", ""] };

/** `rows` are single facts, `tables` are lists. Each row carries the record's own note about that value. */
export function recordView(record) {
  const notes = record.value_conditions && typeof record.value_conditions === "object" ? record.value_conditions : {};
  const rows = [];
  const tables = [];
  for (const [key, value] of Object.entries(record.values || {})) {
    if (INTERNAL.has(key)) continue;
    const { label, unit } = fieldName(key);
    if (isTable(value)) {
      const keys = [...new Set(value.flatMap((r) => Object.keys(r)))].filter((k) => !INTERNAL.has(k));
      // "11 to 15" already says what the two limits say
      const columns = keys.includes("label") ? keys.filter((k) => !/_min$|_max$/.test(k)) : keys;
      tables.push({ key, title: label, columns: columns.map((k) => (k === "label" && FIRST_COLUMN[key] ? { label: FIRST_COLUMN[key][0], unit: FIRST_COLUMN[key][1] } : fieldName(k))), rows: value.map((r) => columns.map((k) => show(r[k]))) });
    } else if (value && typeof value === "object") {
      tables.push({ key, title: label, columns: [{ label: "Size", unit: "" }, { label: unit === "A" ? "Current" : "Value", unit }], rows: sizes(value).map(([k, v]) => [k, show(v)]) });
    } else {
      rows.push({ key, label, unit, value: show(value), note: typeof notes[key] === "string" && !FILLER.test(notes[key]) ? notes[key] : "" });
    }
  }
  return { rows, tables };
}

/** Wire sizes in order, thinnest first: 14, 12 … 1, 1/0 … 4/0, 250. JavaScript would otherwise put number keys in number order. */
function sizes(map) {
  const rank = (k) => (/^\d+\/0$/.test(k) ? parseInt(k, 10) : Number(k) >= 100 ? Number(k) : -Number(k));
  const entries = Object.entries(map);
  return entries.every(([k]) => Number.isFinite(rank(k))) ? entries.sort((a, b) => rank(a[0]) - rank(b[0])) : entries;
}

/** "IEC 60076-1, 2011, vector group clock number" */
export const sourceLine = (s) => (s ? [s.title, String(s.title).includes(String(s.edition)) ? "" : s.edition, s.clause].filter(Boolean).join(", ") : "");
/** Only ordinary web links are ever made clickable. */
export const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "");
