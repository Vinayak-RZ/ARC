import { useState } from "react";
import { FIELDS, LABELS, SELECTS, OUT_SKIP, OUT_LABELS, bodyFromValues } from "./syllabusFields.js";

function Wave({ fig }) {
  if (fig.vectors?.length) {
    const scale = Math.max(...fig.vectors.map((v) => Math.hypot(v.re, v.im)), 1);
    return (
      <figure className="syllabus-wave">
        <figcaption>{fig.title}</figcaption>
        <svg viewBox="0 0 300 220" role="img" aria-label={fig.title}>
          <line x1="40" y1="110" x2="280" y2="110" stroke="currentColor" strokeOpacity="0.25" />
          <line x1="40" y1="20" x2="40" y2="200" stroke="currentColor" strokeOpacity="0.25" />
          {fig.vectors.map((v) => (
            <line
              key={v.name}
              x1="40"
              y1="110"
              x2={40 + (v.re / scale) * 200}
              y2={110 - (v.im / scale) * 80}
              stroke="currentColor"
              strokeWidth="2"
            />
          ))}
        </svg>
      </figure>
    );
  }
  const xs = fig.x || [];
  const ys = fig.y || [];
  if (!xs.length || !ys.length) return null;
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = maxY - minY || 1;
  const d = xs
    .map((x, i) => {
      const px = ((x - xs[0]) / ((xs[xs.length - 1] - xs[0]) || 1)) * 280 + 8;
      const py = 70 - ((ys[i] - minY) / span) * 60;
      return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(" ");
  return (
    <figure className="syllabus-wave">
      <figcaption>{fig.title}</figcaption>
      <svg viewBox="0 0 300 80" role="img" aria-label={fig.title}>
        <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </figure>
  );
}

function FieldControl({ fieldKey, studioKind, value, onChange }) {
  const label = LABELS[fieldKey] || fieldKey;
  const options = SELECTS[studioKind]?.[fieldKey];
  if (options) {
    return (
      <label>
        {label}
        <select aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          {options.map(([id, text]) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <label>
      {label}
      <input aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function SyllabusStudio({ kind }) {
  const spec = FIELDS[kind] || [];
  const [values, setValues] = useState(() => Object.fromEntries(spec));
  const [out, setOut] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setErr("");
    setBusy(true);
    const body = bodyFromValues(kind, values);
    try {
      const res = await fetch(`/api/syllabus/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.ok && data.unchecked) {
        setOut(data);
        setErr(data.error || "unchecked");
        return;
      }
      if (!res.ok || data.ok === false) {
        setErr(data.error || "simulate failed");
        setOut(null);
        return;
      }
      setOut(data);
    } catch {
      setErr("simulate failed");
      setOut(null);
    } finally {
      setBusy(false);
    }
  }

  const numbers = out
    ? Object.entries(out).filter(
        ([key, v]) => !OUT_SKIP.has(key) && (typeof v === "number" || typeof v === "boolean"),
      )
    : [];

  return (
    <div className="syllabus-studio">
      <p className="syllabus-lede hint">Set parameters, then simulate. The figure updates with the result.</p>
      <div className="syllabus-studio-body">
        <form
          className="syllabus-fields"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          {spec.map(([key]) => (
            <FieldControl
              key={key}
              fieldKey={key}
              studioKind={kind}
              value={values[key]}
              onChange={(next) => setValues((v) => ({ ...v, [key]: next }))}
            />
          ))}
          <button type="submit" className="button-primary" disabled={busy}>
            {busy ? "Simulating…" : "Simulate"}
          </button>
          {err ? (
            <p className="syllabus-error" role="alert">
              {err}
            </p>
          ) : null}
        </form>
        <div className="syllabus-figure">
          {!out ? <p className="hint">Press Simulate to draw the figure.</p> : null}
          {numbers.length ? (
            <dl className="syllabus-readout">
              {numbers.map(([key, value]) => (
                <div key={key}>
                  <dt>{OUT_LABELS[key] || key}</dt>
                  <dd>{typeof value === "number" ? value.toPrecision(4) : String(value)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {(out?.figures || []).map((fig) => (
            <Wave key={fig.title} fig={fig} />
          ))}
        </div>
      </div>
    </div>
  );
}
