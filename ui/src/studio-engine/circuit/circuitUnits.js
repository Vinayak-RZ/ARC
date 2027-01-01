/** SI base ↔ engineering display units for Circuit Studio inspector. */

const UNIT_SETS = {
  resistor: [
    { id: "mohm", label: "mΩ", scale: 1e-3 },
    { id: "ohm", label: "Ω", scale: 1 },
    { id: "kohm", label: "kΩ", scale: 1e3 },
    { id: "Mohm", label: "MΩ", scale: 1e6 },
  ],
  inductor: [
    { id: "uH", label: "µH", scale: 1e-6 },
    { id: "mH", label: "mH", scale: 1e-3 },
    { id: "H", label: "H", scale: 1 },
  ],
  capacitor: [
    { id: "pF", label: "pF", scale: 1e-12 },
    { id: "nF", label: "nF", scale: 1e-9 },
    { id: "uF", label: "µF", scale: 1e-6 },
    { id: "mF", label: "mF", scale: 1e-3 },
    { id: "F", label: "F", scale: 1 },
  ],
  source_v: [
    { id: "mV", label: "mV", scale: 1e-3 },
    { id: "V", label: "V", scale: 1 },
    { id: "kV", label: "kV", scale: 1e3 },
  ],
  source_i: [
    { id: "uA", label: "µA", scale: 1e-6 },
    { id: "mA", label: "mA", scale: 1e-3 },
    { id: "A", label: "A", scale: 1 },
  ],
};

const BASE_UNIT = {
  resistor: "ohm",
  inductor: "H",
  capacitor: "F",
  source_v: "V",
  source_i: "A",
};

export function unitOptionsForKind(kind) {
  return UNIT_SETS[kind] || null;
}

export function baseUnitForKind(kind) {
  return BASE_UNIT[kind] || "";
}

/** Pick a display unit so the mantissa is roughly in [1, 999]. */
export function pickDisplayUnit(kind, siValue) {
  const opts = UNIT_SETS[kind];
  if (!opts || !Number.isFinite(siValue) || siValue === 0) {
    return opts?.[opts.length - 1] || { id: "", label: "", scale: 1 };
  }
  const abs = Math.abs(siValue);
  let best = opts[0];
  for (const o of opts) {
    const m = Number((abs / o.scale).toPrecision(9)); // 1e-6 / 1e-9 falls just short of 1000
    if (m >= 1 && m < 1000) return o;
    if (m >= 1) best = o;
  }
  return best;
}

export function toDisplay(kind, siValue) {
  const unit = pickDisplayUnit(kind, siValue);
  const raw = Number.isFinite(siValue) ? siValue / unit.scale : 0;
  const text =
    Math.abs(raw) >= 100 || Math.abs(raw) < 0.01
      ? String(Number(raw.toPrecision(4)))
      : String(Number(raw.toFixed(4).replace(/\.?0+$/, "") || 0));
  return { text, unitId: unit.id, unitLabel: unit.label, scale: unit.scale };
}

export function fromDisplay(kind, text, unitId) {
  const opts = UNIT_SETS[kind] || [];
  const unit = opts.find((o) => o.id === unitId) || opts[0];
  const n = Number(String(text).trim());
  if (!Number.isFinite(n) || !unit) return null;
  return n * unit.scale;
}

/** Format a schematic caption for a part. */
export function formatSchematicValue(kind, value, { showValue = true, showUnits = true, stepSource = false } = {}) {
  if (!showValue || kind === "ground" || kind === "junction") return "";
  if (kind === "switch") return Number(value) >= 0.5 ? "closed" : "open";
  if (kind === "diode") return showUnits ? "diode" : "";
  if (kind === "source_v" && stepSource) {
    const v = Number(value);
    if (!Number.isFinite(v)) return "";
    const disp = toDisplay("source_v", v);
    return showUnits ? `Step (0 → ${disp.text} ${disp.unitLabel})` : `Step (0 → ${disp.text})`;
  }
  const disp = toDisplay(kind, Number(value));
  if (!Number.isFinite(Number(value))) return "";
  return showUnits ? `${disp.text} ${disp.unitLabel}` : disp.text;
}
