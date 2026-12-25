import { useEffect, useMemo, useState } from "react";
import { formatResistanceOhms, formatVoltage } from "../units/format.js";
import { paramLabel, parseValue } from "../units/paramFields.js";

const FIELDS = {
  voltage_divider: [
    { key: "vin", label: "Vin", kind: "voltage" },
    { key: "r1", label: "R1", kind: "resistance" },
    { key: "r2", label: "R2", kind: "resistance" },
  ],
  ohms_law: [
    { key: "v", label: "V", kind: "voltage" },
    { key: "r", label: "R", kind: "resistance" },
  ],
};

function inferKind(problem) {
  if (!problem) return "";
  if (problem.kind) return problem.kind;
  if ("vin" in problem && "r1" in problem) return "voltage_divider";
  if ("v" in problem && "r" in problem) return "ohms_law";
  return "";
}

function displayField(kind, raw) {
  if (kind === "voltage") return formatVoltage(raw);
  return formatResistanceOhms(raw);
}

/** The numbers of a problem, open to change. Running makes a new run and keeps this one. */
export function ParametersPanel({ problem, rerun, busy, onChange, onRun, onOpenCircuit }) {
  const keys = rerun?.editable || [];
  const [draft, setDraft] = useState({});
  useEffect(() => setDraft({}), [problem]);

  const changes = useMemo(() => {
    const out = {};
    for (const k of keys) if (k in draft && parseValue(draft[k]) !== problem?.[k]) out[k] = parseValue(draft[k]);
    return out;
  }, [draft, keys, problem]);
  const changed = Object.keys(changes);
  const bad = changed.filter((k) => changes[k] === null);

  if (!keys.length) {
    return rerun?.fixed ? (
      <p className="empty">
        This problem comes with its own circuit, so its values are changed there.{" "}
        <button type="button" className="text-link" onClick={onOpenCircuit}>Open the circuit</button>
      </p>
    ) : (
      <p className="empty">This problem has no numbers to change here.</p>
    );
  }

  return (
    <form className="parameters-panel" onSubmit={(e) => { e.preventDefault(); if (!busy && !bad.length) onRun?.(changes); }}>
      <ul className="param-fields">
        {keys.map((k) => {
          const { label, unit } = rerun.names?.[k] || paramLabel(k);
          const wrong = bad.includes(k);
          return (
            <li key={k} className="param-field">
              <label htmlFor={`param-${k}`}>{label}</label>
              <div className="param-input-suffix">
                <input
                  id={`param-${k}`}
                  type="text"
                  autoComplete="off"
                  value={draft[k] ?? String(problem?.[k] ?? "")}
                  aria-invalid={wrong || undefined}
                  aria-describedby={wrong ? `param-${k}-error` : undefined}
                  onChange={(e) => {
                    const next = { ...draft, [k]: e.target.value };
                    setDraft(next);
                    onChange?.(keys.some((q) => q in next && parseValue(next[q]) !== problem?.[q]));
                  }}
                />
                <span className="param-suffix">{unit}</span>
              </div>
              {wrong ? <p id={`param-${k}-error`} className="param-error">Type a number, such as 4.7k or 0.1.</p> : null}
            </li>
          );
        })}
      </ul>
      <button type="submit" className="button-primary button-compact param-run" disabled={busy || !changed.length || bad.length > 0}>
        {busy ? "Running…" : "Run with these values"}
      </button>
      <p className="param-hint">Makes a new result. This one stays as it is.</p>
    </form>
  );
}

export function inputsForWork(problem) {
  const kind = inferKind(problem);
  if (kind !== "voltage_divider") return [];
  return FIELDS.voltage_divider.map((f) => {
    const fmt = displayField(f.kind, problem[f.key]);
    return { label: f.label, display: fmt.text };
  });
}
