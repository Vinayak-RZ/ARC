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

const LABELS = {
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

const SELECTS = {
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

const OUT_SKIP = new Set(["ok", "unchecked", "cannot_do", "error", "tool", "figures", "figure_svg", "result"]);

const OUT_LABELS = {
  ...LABELS,
  vo_v: "Vo (V)",
  delta_il: "ΔIL",
  ccm: "CCM",
  alias_hz: "Alias (Hz)",
  y: "y[n]",
  ma: "ma",
  mf: "mf",
  r_ohm: "R (Ω)",
};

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
    const body = {};
    for (const [key, fallback] of spec) {
      const raw = values[key] ?? fallback;
      if (key === "x" || key === "h" || key === "gates")
        body[key] = String(raw)
          .split(",")
          .map((part) => (key === "gates" ? part.trim() : Number(part)));
      else if (key === "topology" || key === "kind" || key === "load") body[key] = raw;
      else body[key] = Number(raw);
    }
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
