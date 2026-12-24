import { useEffect, useMemo, useState } from "react";
import {
  FIELDS,
  LABELS,
  SELECTS,
  OUT_SKIP,
  OUT_LABELS,
  bodyFromValues,
  defaultsFor,
  visibleFieldKeys,
  formatReadout,
} from "./syllabusFields.js";
import { StudyFigures } from "./studyFigures.jsx";
import { useLayout } from "../store.js";

const READOUT_FIRST = [
  "eta_percent",
  "torque_nm",
  "s_tmax",
  "torque_max_nm",
  "regulation_percent",
  "e_mag_v",
  "ia_a",
  "omega_rad_s",
  "vm_pu",
  "vr_kv",
  "angle_deg",
  "gamma_mag",
  "vswr",
  "unknown",
  "alias_hz",
  "harmonics",
  "vth_v",
  "rth_ohm",
  "isc_a",
  "i_rms_a",
  "z_ohm",
  "pf",
  "path_ns",
  "gate_count",
  "r_ohm",
  "y_len",
];

export function SyllabusStudio({ kind }) {
  const spec = FIELDS[kind] || [];
  const [values, setValues] = useState(() => {
    const { studioPrefill } = useLayout.getState();
    const sent = studioPrefill?.kind === kind ? studioPrefill.values : {};
    return { ...defaultsFor(kind), ...Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, String(v)])) };
  });
  // Used once: opening the studio again later starts from its own defaults.
  useEffect(() => useLayout.getState().setStudioPrefill(null), []);
  const [out, setOut] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(values);
  const shown = visibleFieldKeys(kind, values);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setBusy(true);
      setErr("");
      try {
        const res = await fetch(`/api/syllabus/${kind}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...bodyFromValues(kind, values), skip_svg: true }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || data.ok === false) {
          setErr(data.error || "simulate failed");
          setOut(data.figures ? data : null);
          return;
        }
        setOut(data);
      } catch {
        if (!cancelled) setErr("Could not reach the study model.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [kind, key]);

  const readouts = useMemo(() => {
    if (!out) return [];
    const bag = { ...out, ...(out.result || {}) };
    const keys = Object.keys(bag).filter(
      (name) => !OUT_SKIP.has(name) && (typeof bag[name] === "number" || typeof bag[name] === "boolean"),
    );
    keys.sort((a, b) => {
      const ia = READOUT_FIRST.indexOf(a);
      const ib = READOUT_FIRST.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return keys.slice(0, 6).map((name) => ({
      key: name,
      label: OUT_LABELS[name] || name,
      value: formatReadout(name, bag[name]),
    }));
  }, [out]);

  return (
    <div className="syllabus-studio is-instrument">
      <div className="pe-study-rail syllabus-rail" role="group" aria-label="Study parameters">
        {shown.map((fieldKey) => {
          const label = LABELS[fieldKey] || fieldKey;
          const options = SELECTS[kind]?.[fieldKey];
          const value = values[fieldKey] ?? spec.find(([k]) => k === fieldKey)?.[1] ?? "";
          return (
            <label key={fieldKey} className="pe-study-field">
              <span>{label}</span>
              {options ? (
                <select
                  aria-label={label}
                  value={value}
                  disabled={busy}
                  onChange={(e) => setValues((v) => ({ ...v, [fieldKey]: e.target.value }))}
                >
                  {options.map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  aria-label={label}
                  value={value}
                  disabled={busy}
                  onChange={(e) => setValues((v) => ({ ...v, [fieldKey]: e.target.value }))}
                />
              )}
            </label>
          );
        })}
      </div>
      <section className="syllabus-stage" aria-live="polite">
        {err ? (
          <p className="syllabus-error" role="alert">
            {err}
          </p>
        ) : null}
        {readouts.length ? (
          <dl className="pe-readout-strip syllabus-readout">
            {readouts.map((row) => (
              <div key={row.key}>
                <dt>{row.label}</dt>
                <dd className="tabular-nums">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <StudyFigures figures={out?.figures} />
      </section>
    </div>
  );
}
