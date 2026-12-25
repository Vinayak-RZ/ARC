import { useRef, useState } from "react";
import { fmt } from "./Plot.jsx";

/**
 * Widgets for typed systems (the Discrete view's Z-transform and the LTI view): a segmented
 * choice that arrow keys move through, a box for H(z), H(s) or a difference equation that checks
 * as you type, and a z-plane drawing.
 */

/** Radio buttons in a row; ←/→ (and ↑/↓) move the choice, as a radio group should. */
export function Segment({ label, value, options, onChange }) {
  const refs = useRef([]);
  const index = Math.max(0, options.findIndex(([id]) => id === value));
  function move(e, i) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    onChange(options[next][0]);
    refs.current[next]?.focus();
  }
  return (
    <div className="ss-segment ss-system-segment" role="radiogroup" aria-label={label}>
      {options.map(([id, text], i) => (
        <button
          key={id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={id === value}
          tabIndex={i === index ? 0 : -1}
          className={id === value ? "is-active" : ""}
          onClick={() => onChange(id)}
          onKeyDown={(e) => move(e, i)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * A typed system. `check(text)` returns an error message or "" (the same parser the server runs),
 * so a bad entry is explained before it is applied. Applies on Enter or when leaving the box.
 */
export function SystemInput({ label, value, onChange, check, starters = [], hint }) {
  const [text, setText] = useState(null);
  const cancelled = useRef(false);
  const shown = text ?? value;
  const error = text === null ? "" : check(text);
  const id = useRef(`ss-sys-${Math.random().toString(36).slice(2)}`).current;
  function commit() {
    if (!cancelled.current && text !== null && !error && text.trim() !== value) onChange(text.trim());
    cancelled.current = false;
    setText(null);
  }
  return (
    <div className="ss-field ss-expr">
      <span className="ss-field-head">
        <label htmlFor={id}>{label}</label>
      </span>
      <input
        id={id}
        type="text"
        spellCheck={false}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        value={shown}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
      />
      {error ? (
        <span className="ss-field-error" id={`${id}-err`} role="alert">
          {error}
        </span>
      ) : null}
      {hint ? (
        <p className="ss-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {starters.length ? (
        <div className="ss-chips" aria-label="Systems to try">
          {starters.map((f) => (
            <button key={f} type="button" onClick={() => onChange(f)}>
              {f}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Group roots that coincide (to 1e-6) so a double pole shows as × with a 2. */
function grouped(rs) {
  const out = [];
  for (const r of rs) {
    const hit = out.find((g) => Math.hypot(g.r[0] - r[0], g.r[1] - r[1]) < 1e-6);
    if (hit) hit.count += 1;
    else out.push({ r, count: 1 });
  }
  return out;
}

function describe(kind, rs) {
  if (!rs.length) return `no ${kind}s`;
  return `${kind}s at ${rs.map(([re, im]) => (Math.abs(im) < 1e-12 ? fmt(re) : `${fmt(re)} ${im < 0 ? "−" : "+"} ${fmt(Math.abs(im))}j`)).join(", ")}`;
}

/**
 * The z-plane: unit circle, × poles, ○ zeros, and the causal ROC |z| > max|pole| shaded.
 * Not draggable (the system is typed), so the description in aria-label carries everything.
 */
export function ZPlane({ poles, zeros, rmax }) {
  const S = 300;
  const reach = Math.max(1, rmax, ...zeros.map(([a, b]) => Math.hypot(a, b)));
  const R = Math.min(4, Math.ceil(reach * 1.2 * 4) / 4);
  const c = S / 2;
  const k = (S / 2 - 18) / R;
  const X = (re) => c + re * k;
  const Y = (im) => c - im * k;
  const stable = rmax < 1 - 1e-9;
  return (
    <figure className="ss-plot ss-zplane-fig">
      <figcaption className="ss-legend">
        <span>× pole</span>
        <span>○ zero</span>
        <span>
          <i style={{ background: "var(--ee-color-primary-tint)" }} /> ROC (causal): |z| &gt; {fmt(rmax)}
        </span>
        <span>
          <i style={{ background: "var(--ee-color-primary)" }} /> unit circle
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="ss-zplane"
        role="img"
        aria-label={`z-plane. ${describe("pole", poles)}; ${describe("zero", zeros)}. Region of convergence |z| > ${fmt(rmax)}, ${
          stable ? "which contains the unit circle: stable" : "which leaves out the unit circle: not stable"
        }.`}
      >
        <rect x={18} y={18} width={S - 36} height={S - 36} className="ss-band is-primary" />
        {rmax > 0 ? <circle cx={c} cy={c} r={rmax * k} className="ss-zplane-hole" /> : null}
        <line x1={18} x2={S - 18} y1={c} y2={c} className="ss-axis" />
        <line x1={c} x2={c} y1={18} y2={S - 18} className="ss-axis" />
        <circle cx={c} cy={c} r={k} fill="none" stroke="var(--ee-color-primary)" strokeWidth="2" />
        {rmax > 0 ? <circle cx={c} cy={c} r={rmax * k} fill="none" className="ss-zplane-roc" /> : null}
        {[-R, R].map((v) => (
          <g key={v}>
            <text x={X(v)} y={c + 14} textAnchor="middle" className="ss-tick">
              {fmt(v)}
            </text>
            <text x={c - 5} y={Y(v) + 4} textAnchor="end" className="ss-tick">{`${fmt(v)}j`}</text>
          </g>
        ))}
        <text x={S - 18} y={c - 6} textAnchor="end" className="ss-axis-label">
          Re z
        </text>
        <text x={c + 6} y={28} className="ss-axis-label">
          Im z
        </text>
        {grouped(zeros).map(({ r: [re, im], count }, i) => (
          <g key={`z${i}`}>
            <circle cx={X(re)} cy={Y(im)} r="6.5" className="ss-root-mark" fill="var(--ee-color-surface-card)" />
            {count > 1 ? (
              <text x={X(re) + 8} y={Y(im) - 7} className="ss-tick">
                {count}
              </text>
            ) : null}
          </g>
        ))}
        {grouped(poles).map(({ r: [re, im], count }, i) => (
          <g key={`p${i}`}>
            <path d={`M${X(re) - 6},${Y(im) - 6}L${X(re) + 6},${Y(im) + 6}M${X(re) + 6},${Y(im) - 6}L${X(re) - 6},${Y(im) + 6}`} className="ss-root-mark" />
            {count > 1 ? (
              <text x={X(re) + 8} y={Y(im) - 7} className="ss-tick">
                {count}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </figure>
  );
}

/** A one-line, screen-reader-announced reading at the keyboard cursor (n, t, Ω or ω). */
export function CursorReading({ children }) {
  return (
    <p className="ss-cursor-reading tabular-nums" aria-live="polite">
      {children}
    </p>
  );
}
