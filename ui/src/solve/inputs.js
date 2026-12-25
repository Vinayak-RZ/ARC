import { parseValue } from "../units/paramFields.js";

/** "1, 2, 3" or "1 2 3" becomes numbers; null when any part is not a number. */
export function parseList(text) {
  const parts = String(text).split(/[\s,;]+/).filter(Boolean);
  const values = parts.map(parseValue);
  return values.includes(null) ? null : values;
}

/** Is this field used, given the choices made so far? */
export const isUsed = (field, draft) => !field.when || field.when.in.includes(draft[field.when.field]);

/** What the student typed, ready to send, and the names of fields that are still missing or not a number. */
export function readDraft(fields, draft) {
  const inputs = {};
  const missing = [];
  const wrong = [];
  for (const f of fields) {
    if (!isUsed(f, draft)) continue;
    const text = draft[f.name] ?? "";
    if (String(text).trim() === "") { if (f.required) missing.push(f.name); continue; }
    const value = f.kind === "str" ? text : f.kind === "list" ? parseList(text) : parseValue(text);
    if (value === null) wrong.push(f.name);
    else inputs[f.name] = value;
  }
  return { inputs, missing, wrong };
}

/** 0.0001 reads better as 100u, and 47000 as 47k. Always reads back as exactly the same number. */
export function shortNumber(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return String(n ?? "");
  for (const [scale, letter] of [[1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "u"], [1e-9, "n"], [1e-12, "p"]]) {
    if (Math.abs(n) < scale) continue;
    if (letter && ((n >= 0.01 && n < 10000) || n < 0)) continue;
    const text = `${Number((n / scale).toPrecision(12))}${letter}`;
    if (parseValue(text) === n) return text;
  }
  return String(n);
}

export const draftFrom = (example) => Object.fromEntries(Object.entries(example).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : typeof v === "number" ? shortNumber(v) : v]));

/** The first choice of every menu, so the form shows the right fields. Numbers are never filled in. */
export const emptyDraft = (fields) => Object.fromEntries(fields.filter((f) => f.kind === "str" && f.choices.length).map((f) => [f.name, f.default ?? f.choices[0].id]));
