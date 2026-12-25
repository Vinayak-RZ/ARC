/** Big colour palette and metadata for ARC Library shelves and document books. */

export const BC_SUBJECT_THEME = {
  circuits: { bg: "#285fc5", block: "#1f4da3", on: "#ffffff", hi: "#ffd77a", soft: "#dce7fa", label: "Circuits" },
  electronics: { bg: "#17706f", block: "#115857", on: "#ffffff", hi: "#ffe08a", soft: "#d7eceb", label: "Electronics" },
  signals: { bg: "#dc6d34", block: "#1b2430", on: "#1b2430", hi: "#ffffff", soft: "#fae3d6", label: "Signals" },
  control: { bg: "#b93832", block: "#962a25", on: "#ffffff", hi: "#ffd9a0", soft: "#f8dcd9", label: "Control" },
  machines: { bg: "#2f7340", block: "#235931", on: "#ffffff", hi: "#ffe27a", soft: "#d9ebd9", label: "Machines" },
  power: { bg: "#ffc53d", block: "#1b2430", on: "#1b2430", hi: "#8f1f1a", soft: "#fff1c7", label: "Power systems" },
  pe: { bg: "#80502f", block: "#643d22", on: "#ffffff", hi: "#ffcf8a", soft: "#eedfd5", label: "Power electronics" },
  measure: { bg: "#4a596c", block: "#394554", on: "#ffffff", hi: "#8fd4ff", soft: "#dde3ea", label: "Measurements" },
  maths: { bg: "#6c5ba8", block: "#554688", on: "#ffffff", hi: "#ffd77a", soft: "#e4e0f2", label: "Maths" },
  comms: { bg: "#a13c66", block: "#802d50", on: "#ffffff", hi: "#ffd0a8", soft: "#f2d8e3", label: "Short circuit" },
  ml: { bg: "#56671f", block: "#425017", on: "#ffffff", hi: "#ffd36b", soft: "#e2e7cf", label: "Grid codes" },
};

/** Ordered so adjacent tiles in 4-col, 2-col, and 1-col grids never share a hue. */
export const DOMAIN_ORDER = [
  "overcurrent_protection",
  "standard_test_systems",
  "overhead_conductors",
  "semiconductors",
  "machines",
  "power_quality",
  "transformers",
  "short_circuit",
  "nec_wiring",
  "earthing_safety",
  "indian_grid",
  "low_voltage_protection",
];

export const DOMAIN_META = {
  overcurrent_protection: {
    subject: "control",
    code: "IEC 60255",
    summary: "IDMT curves, CT classes, and relay coordination margins",
    spine: "Relays",
  },
  standard_test_systems: {
    subject: "circuits",
    code: "IEEE / MATPOWER",
    summary: "9, 14, and 30 bus load-flow benchmark networks",
    spine: "Test buses",
  },
  overhead_conductors: {
    subject: "power",
    code: "IS 398 / ASTM",
    summary: "ACSR Dog, Drake, Zebra diameter, GMR, and resistance",
    spine: "Conductors",
  },
  semiconductors: {
    subject: "electronics",
    code: "Datasheets",
    summary: "Diode conduction losses and MOSFET RDS(on) ratings",
    spine: "Devices",
  },
  machines: {
    subject: "machines",
    code: "NEMA MG 1",
    summary: "Locked-rotor kVA per hp code letter bounds",
    spine: "Machines",
  },
  power_quality: {
    subject: "signals",
    code: "IEEE 519-2022",
    summary: "Harmonic TDD limits across Isc/IL ratio bands",
    spine: "Harmonics",
  },
  transformers: {
    subject: "maths",
    code: "IEC 60076-1",
    summary: "Dyn11 and Yd1 vector group phase shifts",
    spine: "Vector grp",
  },
  short_circuit: {
    subject: "comms",
    code: "IEC 60909",
    summary: "Voltage factors c_max, c_min, and peak factor kappa",
    spine: "Faults",
  },
  nec_wiring: {
    subject: "pe",
    code: "NEC 310.16",
    summary: "Copper ampacities, ambient and conductor derating",
    spine: "NEC wiring",
  },
  earthing_safety: {
    subject: "measure",
    code: "IEEE 80",
    summary: "50 kg and 70 kg step and touch safety constants",
    spine: "Earthing",
  },
  indian_grid: {
    subject: "ml",
    code: "IEGC / IS 12360",
    summary: "India grid frequency band and nominal system kV",
    spine: "Indian grid",
  },
  low_voltage_protection: {
    subject: "circuits",
    code: "IEC 60898 / 60364",
    summary: "MCB Type B, C, D trip bands and disconnection times",
    spine: "LV protect",
  },
};

export function domainMetaOf(id) {
  return DOMAIN_META[id] || {
    subject: "circuits",
    code: "Reference",
    summary: "Bundled electrical engineering values and sources",
    spine: id || "Ref",
  };
}

export function themeForSubject(subject) {
  return BC_SUBJECT_THEME[subject] || BC_SUBJECT_THEME.circuits;
}

export function docSubjectKey(tag) {
  const map = {
    circuits: "circuits",
    signals: "signals",
    electronics: "electronics",
    machines: "machines",
    power: "power",
    control: "control",
    power_electronics: "pe",
    measurements: "measure",
    em: "maths",
    maths: "maths",
  };
  return map[tag] || "measure";
}

export function sortDomains(domains) {
  return [...(domains || [])].sort((a, b) => {
    const ai = DOMAIN_ORDER.indexOf(a.id);
    const bi = DOMAIN_ORDER.indexOf(b.id);
    if (ai === -1 && bi === -1) return a.id.localeCompare(b.id);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
}

export function monogramOf(title) {
  const s = String(title || "Doc");
  const ch = s.match(/\bch(?:apter)?\s*(\d+)/i);
  if (ch) return `C${ch[1]}`;
  const words = s
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !/^(the|and|for|of|in|to|vol|ch|lessons|introduction)$/i.test(w));
  if (!words.length) return "EE";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}
