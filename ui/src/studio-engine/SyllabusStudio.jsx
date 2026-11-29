import { useState } from "react";

const FIELDS = {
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
  ],
  inverter: [
    ["kind", "six-step"],
    ["vdc", "100"],
    ["ma", "0.8"],
    ["mf", "15"],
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

const TITLES = {
  dcdc: "DC–DC converters",
  rectifier: "Rectifiers",
  inverter: "Inverters",
  signals: "Signals",
  bridge: "Measurements",
  smith: "Smith chart",
  machine: "Machines",
  power: "Power one-line",
  circuit: "Circuit studies",
  digital: "Gate timing",
  meter: "Meter extension",
};

function Wave({ fig }) {
  if (fig.vectors?.length) {
    const scale = Math.max(...fig.vectors.map((v) => Math.hypot(v.re, v.im)), 1);
    return (
      <figure>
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
      const px = (x - xs[0]) / ((xs[xs.length - 1] - xs[0]) || 1) * 280 + 8;
      const py = 70 - ((ys[i] - minY) / span) * 60;
      return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(" ");
  return (
    <figure>
      <figcaption>{fig.title}</figcaption>
      <svg viewBox="0 0 300 80" role="img" aria-label={fig.title}>
        <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </figure>
  );
}

export function SyllabusStudio({ kind }) {
  const spec = FIELDS[kind] || [];
  const [values, setValues] = useState(() => Object.fromEntries(spec));
  const [out, setOut] = useState(null);
  const [err, setErr] = useState("");

  async function run() {
    setErr("");
    const body = {};
    for (const [key, fallback] of spec) {
      const raw = values[key] ?? fallback;
      if (key === "x" || key === "h" || key === "gates") body[key] = String(raw).split(",").map((part) => (key === "gates" ? part.trim() : Number(part)));
      else if (key === "topology" || key === "kind" || key === "load") body[key] = raw;
      else body[key] = Number(raw);
    }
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
  }

  const numbers = out
    ? Object.entries(out).filter(([, v]) => typeof v === "number" || typeof v === "boolean")
    : [];

  return (
    <div className="syllabus-studio">
      <header className="page-header">
        <h1>{TITLES[kind] || kind}</h1>
        <p className="hint">Set the values, then simulate. The figure updates with the result.</p>
      </header>
      <div className="syllabus-studio-body">
        <form
          className="syllabus-fields"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          {spec.map(([key]) => (
            <label key={key}>
              {key}
              <input
                aria-label={key}
                value={values[key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
              />
            </label>
          ))}
          <button type="submit" className="button-primary">
            Simulate
          </button>
          {err ? <p role="alert">{err}</p> : null}
        </form>
        <div className="syllabus-figure">
          {!out ? <p className="hint">Press Simulate to draw the figure.</p> : null}
          {numbers.length ? (
            <dl className="syllabus-readout">
              {numbers.map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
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
