const UNITS = { ohm: "Ω", kohm: "kΩ", h: "H", mh: "mH", f: "F", uf: "µF", pu: "pu", hz: "Hz", khz: "kHz", s: "s", ms: "ms", v: "V", kv: "kV", a: "A", ka: "kA", w: "W", kw: "kW", mw: "MW", mva: "MVA", kva: "kVA", var: "var", deg: "°", rpm: "rpm", km: "km", m: "m", mm: "mm", nm: "N·m", db: "dB", pct: "%", c: "°C" };

/** "z0_pu" becomes { label: "z0", unit: "pu" }; "r_load_ohm" becomes { label: "r load", unit: "Ω" }. */
export function paramLabel(key) {
  const parts = String(key).split("_");
  const unit = parts.length > 1 ? UNITS[parts.at(-1).toLowerCase()] || "" : "";
  return { label: (unit ? parts.slice(0, -1) : parts).join(" "), unit };
}

/** What a typed value means: a number, or null when it is not one yet. Accepts 4.7k, 10m, 100u and 1e-3. */
export function parseValue(text) {
  const m = String(text).trim().replace("−", "-").match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*([pnuµmkM]?)$/i);
  if (!m) return null;
  const n = Number(m[1]) * ({ p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6 }[m[2]] ?? 1);
  return Number.isFinite(n) ? Number(n.toPrecision(12)) : null;
}
