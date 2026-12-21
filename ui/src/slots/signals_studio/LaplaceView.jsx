import { useEffect, useMemo, useRef, useState } from "react";
import { useShared, useSharedMeta } from "./shared.jsx";
import { linspace } from "../../studio-engine/signals/library.js";
import { evalH, freqResp, impulseAt, residues, roc, stability, stepAt, toCoeffs } from "../../studio-engine/signals/laplace.js";
import { Plot, fmt } from "./Plot.jsx";
import { Select, Slider, Tex, Toggle, ViewLayout, texNum, useAnimate, wrap } from "./parts.jsx";

/**
 * Roots are stored once per conjugate pair: { kind, re, im ≥ 0 }; im > 0 means re ± j·im.
 */
const PRESETS = {
  first: { label: "First-order low-pass", gain: 1, roots: [{ kind: "pole", re: -1, im: 0 }] },
  rlc: { label: "Series RLC, ζ = 0.5", gain: 1, roots: [{ kind: "pole", re: -0.5, im: 0.866 }] },
  light: { label: "Lightly damped, ζ = 0.1", gain: 1, roots: [{ kind: "pole", re: -0.1, im: 0.995 }] },
  lead: { label: "Lead: zero −1, pole −4", gain: 4, roots: [{ kind: "zero", re: -1, im: 0 }, { kind: "pole", re: -4, im: 0 }] },
  oscillator: { label: "Oscillator: poles ±j", gain: 1, roots: [{ kind: "pole", re: 0, im: 1 }] },
  unstable: { label: "Unstable: pole +0.5", gain: 1, roots: [{ kind: "pole", re: 0.5, im: 0 }] },
  // Transform pairs worked in Module 5.1 (Laplace transform), as H(s) = X(s).
  m5exp: { label: "e^(−2t)u(t) ↔ 1/(s+2)", gain: 1, roots: [{ kind: "pole", re: -2, im: 0 }] },
  m5cos: { label: "cos(2t)u(t) ↔ s/(s²+4)", gain: 1, roots: [{ kind: "zero", re: 0, im: 0 }, { kind: "pole", re: 0, im: 2 }] },
  m5damped: {
    label: "e^(−t)cos(2t)u(t) ↔ (s+1)/((s+1)²+4)",
    gain: 1,
    roots: [{ kind: "zero", re: -1, im: 0 }, { kind: "pole", re: -1, im: 2 }],
  },
};
const SCALES = [
  ["2", "±2"],
  ["5", "±5"],
  ["10", "±10"],
  ["50", "±50"],
];

/** Round up to 1, 2 or 5 × 10ᵏ. */
function niceUp(v) {
  const e = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * e).find((c) => c >= v);
}

const expand = (roots, kind) =>
  roots.filter((r) => r.kind === kind).flatMap((r) => (r.im > 0 ? [[r.re, r.im], [r.re, -r.im]] : [[r.re, 0]]));
const valid = (roots) => {
  const p = expand(roots, "pole").length;
  return p >= 1 && expand(roots, "zero").length <= p;
};

export function LaplaceView() {
  const [roots, setRoots] = useShared("roots", PRESETS.rlc.roots);
  const [gain, setGain] = useShared("gain", PRESETS.rlc.gain);
  const [scale, setScale] = useShared("scale", "2");
  const [side, setSide] = useShared("side", "causal");
  const [selectedRaw, setSelected] = useState(0);
  const [t0, setT0] = useShared("t", 1);
  // An agent may replace the roots with fewer of them; keep the selection in range.
  const selected = Math.min(selectedRaw, roots.length - 1);
  // Typed values and presets grow the plane to fit; dragging doesn't, or a pole at the edge
  // would keep pushing the edge outward.
  const [fitR, setFitR] = useState(0);
  const R = Math.max(Number(scale), fitR);
  const fit = (rs) => {
    const reach = Math.max(0, ...rs.map((r) => Math.max(Math.abs(r.re), Math.abs(r.im))));
    setFitR(reach > Number(scale) ? niceUp(reach * 1.15) : 0);
  };
  // Roots set by an agent (or another tab) count as typed: grow the plane to show them.
  const { remoteRev } = useSharedMeta();
  useEffect(() => {
    if (remoteRev) fit(roots);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteRev]);

  const sys = useMemo(() => ({ poles: expand(roots, "pole"), zeros: expand(roots, "zero"), gain }), [roots, gain]);
  const stab = stability(sys.poles);
  const region = roc(sys.poles, side);
  const { num, den } = toCoeffs(sys);
  const proper = sys.zeros.length < sys.poles.length;

  const decays = sys.poles.map(([re]) => -re).filter((d) => d > 1e-6);
  const tEnd = stab === "stable" ? Math.min(60, Math.max(1, 7 / Math.min(...decays))) : Math.min(60, 12 / Math.max(0.5, ...sys.poles.map(([a, b]) => Math.hypot(a, b))));
  const ts = useMemo(() => linspace(0, tEnd, 501), [tEnd]);
  const hs = useMemo(() => ts.map((t) => impulseAt(sys, t)), [ts, sys]);
  const ys = useMemo(() => ts.map((t) => stepAt(sys, t)), [ts, sys]);
  // Start: the cursor sweeps the response once every 5 s.
  useAnimate((dt) => setT0((t) => wrap(Math.min(t, tEnd) + (dt * tEnd) / 5, 0, tEnd)));
  const tCur = Math.min(t0, tEnd);
  const hNow = impulseAt(sys, tCur);

  const mags = sys.poles.concat(sys.zeros).map(([a, b]) => Math.hypot(a, b)).filter((m) => m > 1e-6);
  const centre = mags.length ? Math.log10(mags.reduce((s, m) => s * m, 1) ** (1 / mags.length)) : 0;
  const lw = useMemo(() => linspace(centre - 2, centre + 2, 401), [centre]);
  const resp = useMemo(() => lw.map((l) => freqResp(sys, 10 ** l)), [lw, sys]);

  const dc = evalH(sys, [0, 0]);
  const finalValue = stab === "stable" ? dc[0] : NaN;
  const overshoot = stab === "stable" && Math.abs(finalValue) > 1e-9 ? (100 * (Math.max(...ys.map((v) => v / finalValue)) - 1)) : NaN;

  function update(i, patch) {
    setRoots((rs) => {
      const next = rs.map((r, j) => (j === i ? { ...r, ...patch } : r));
      return valid(next) ? next : rs;
    });
  }
  function add(kind, pair) {
    setRoots((rs) => {
      const next = [...rs, { kind, re: kind === "pole" ? -1 : -0.5, im: pair ? 0.8 : 0 }];
      if (!valid(next)) return rs;
      setSelected(next.length - 1);
      return next;
    });
  }
  function remove() {
    setRoots((rs) => {
      const next = rs.filter((_, j) => j !== selected);
      if (!valid(next)) return rs;
      setSelected(0);
      return next;
    });
  }
  function preset(id) {
    setRoots(PRESETS[id].roots);
    fit(PRESETS[id].roots);
    setGain(PRESETS[id].gain);
    setSelected(0);
  }
  function unityDc() {
    const k = Math.hypot(...evalH({ ...sys, gain: 1 }, [0, 0]));
    if (Number.isFinite(k) && k > 1e-9) setGain(Number((1 / k).toPrecision(4)));
  }

  const res = proper ? residues(sys) : null;
  const sel = roots[selected];

  return (
    <ViewLayout
      formula={
        <>
          <Tex block tex={`H(s) = ${hTex(roots, gain)}`} />
          <div className="ss-formula-row">
            <Tex tex={`h(t) = \\mathcal{L}^{-1}\\{H(s)\\} = ${impulseTex(res, sys)}`} />
            <Tex tex={`H(j\\omega) = H(s)\\big|_{s = j\\omega}`} />
          </div>
        </>
      }
      note={
        stab === "stable"
          ? "Every pole is in the left half-plane, so h(t) decays. Drag a pole toward the jω axis and watch the ringing last longer."
          : stab === "marginal"
            ? "A pole sits on the jω axis: h(t) neither decays nor grows. The Fourier transform needs the ROC to include that axis."
            : "A pole is in the right half-plane, so h(t) grows. A causal system with this H(s) is unstable."
      }
      inspector={
        <>
          <span className={`ss-status is-${stab}`}>{stab === "stable" ? "Stable" : stab === "marginal" ? "Marginally stable" : "Unstable"}</span>
          <Select label="Preset" value="" options={[["", "Choose a preset…"], ...Object.entries(PRESETS).map(([id, p]) => [id, p.label])]} onChange={(id) => id && preset(id)} />
          <TypedH />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={() => add("pole", false)}>+ Pole</button>
            <button type="button" className="ss-button" onClick={() => add("pole", true)}>+ Pole pair</button>
            <button type="button" className="ss-button" onClick={() => add("zero", false)}>+ Zero</button>
            <button type="button" className="ss-button" onClick={() => add("zero", true)}>+ Zero pair</button>
          </div>
          {sel ? (
            <fieldset className="ss-group">
              <legend>Selected {sel.kind}{sel.im > 0 ? " pair" : ""}</legend>
              <Slider label="Real part σ" value={sel.re} min={-R} max={R} step={R / 200} onChange={(re) => {
                  update(selected, { re });
                  fit(roots.map((r, i) => (i === selected ? { ...r, re } : r)));
                }} />
              <Slider label="Imag part ω" value={sel.im} min={0} max={R} lo={0} step={R / 200} onChange={(im) => {
                  update(selected, { im });
                  fit(roots.map((r, i) => (i === selected ? { ...r, im } : r)));
                }} />
              <button type="button" className="ss-button" onClick={remove}>Remove</button>
            </fieldset>
          ) : null}
          <Slider label="Gain K" value={gain} min={-20} max={20} step={0.05} onChange={setGain} />
          <div className="ss-row">
            <button type="button" className="ss-button" onClick={unityDc}>Set DC gain to 1</button>
          </div>
          <Select label="Plane scale" value={scale} options={SCALES} onChange={setScale} />
          <Toggle label="Left-sided (anticausal) ROC" checked={side === "anticausal"} onChange={(v) => setSide(v ? "anticausal" : "causal")} />
        </>
      }
      readouts={[
        {
          id: "h",
          label: `h(${fmt(tCur, 3)})`,
          value: hNow,
          ...(proper
            ? { solver: "laplace_inverse_pf", params: { num, den, t_eval: tCur }, rel_tol: 1e-3 }
            : { reason: "H(s) is biproper, so h(t) also has a K·δ(t) term. The solver adds that term as a constant instead." }),
        },
        { id: "dc", label: "H(0)", value: dc[0], reason: "H(s) evaluated at s = 0." },
        { id: "fv", label: "Step final value", value: finalValue, reason: stab === "stable" ? "Final value theorem: lim s→0 of s·H(s)/s." : "No final value: the system is not stable." },
        { id: "os", label: "Step overshoot", value: overshoot, unit: "%", reason: "Read from the plotted step response." },
        { id: "roc", label: "ROC", value: 0, text: rocText(region), reason: "Bounded by the outermost pole on the chosen side." },
      ]}
    >
      <SPlane roots={roots} R={R} region={region} selected={selected} onSelect={setSelected} onMove={update} />
      <Plot
        height={170}
        xLabel="t (s)"
        series={[
          { id: "h", label: "impulse h(t)", style: "primary", points: ts.map((t, i) => [t, hs[i]]) },
          { id: "y", label: "step response", style: "secondary", points: ts.map((t, i) => [t, ys[i]]) },
          { id: "now", style: "primary", kind: "dots", points: [[tCur, hNow]], r: 4 },
        ]}
        markers={[{ x: tCur }]}
        onDragX={setT0}
        ariaLabel="Impulse and step response"
      />
      <Plot
        height={150}
        xLog
        xLabel="ω (rad/s)"
        yLabel="|H(jω)| dB"
        series={[{ id: "m", label: "|H(jω)|, the Fourier transform", style: "primary", points: lw.map((l, i) => [l, 20 * Math.log10(Math.max(resp[i].mag, 1e-12))]) }]}
        ariaLabel="Magnitude on the j omega axis"
      />
      <Plot
        height={130}
        xLog
        xLabel="ω (rad/s)"
        yLabel="∠H(jω) °"
        series={[{ id: "p", label: "phase", style: "secondary", points: lw.map((l, i) => [l, resp[i].phaseDeg]) }]}
        ariaLabel="Phase on the j omega axis"
      />
    </ViewLayout>
  );
}

function rocText({ from, to }) {
  const lo = Number.isFinite(from) ? fmt(from) : "−∞";
  const hi = Number.isFinite(to) ? fmt(to) : "∞";
  return `${lo} < Re(s) < ${hi}`;
}

function factorTex(r) {
  if (r.im > 0) {
    const b = -2 * r.re;
    const c = r.re * r.re + r.im * r.im;
    const mid = Math.abs(b) < 1e-12 ? "" : `${b < 0 ? "-" : "+"} ${Math.abs(b - 1) < 1e-12 ? "" : texNum(Math.abs(b))}s `;
    return `\\left(s^2 ${mid}+ ${texNum(c)}\\right)`;
  }
  if (Math.abs(r.re) < 1e-12) return "s";
  return `(s ${r.re < 0 ? "+" : "-"} ${texNum(Math.abs(r.re))})`;
}

function hTex(roots, gain) {
  const n = roots.filter((r) => r.kind === "zero").map(factorTex).join("") || "1";
  const d = roots.filter((r) => r.kind === "pole").map(factorTex).join("") || "1";
  const k = gain === 1 ? "" : gain === -1 ? "-" : `${texNum(gain)}\\,`;
  return `${k}\\frac{${n}}{${d}}`;
}

function impulseTex(res, sys) {
  if (!res) return `${texNum(sys.gain)}\\,\\delta(t) + \\dots`;
  const terms = [];
  res.poles.forEach(([a, b], i) => {
    if (b < -1e-9) return; // conjugate partner already folded into its pair
    const [rr, ri] = res.residues[i];
    if (Math.abs(b) > 1e-9) {
      const m = 2 * Math.hypot(rr, ri);
      const ph = Math.atan2(ri, rr);
      terms.push(`${texNum(m)}\\,e^{${texNum(a)}t}\\cos(${texNum(b)}t ${ph < 0 ? "-" : "+"} ${texNum(Math.abs(ph))})`);
    } else {
      terms.push(`${texNum(rr)}\\,e^{${texNum(a)}t}`);
    }
  });
  return `${terms.slice(0, 4).join(" + ").replace(/\+ -/g, "- ")}${terms.length > 4 ? " + \\dots" : ""}${sys.poles.length ? ",\\ t \\ge 0" : ""}`;
}

/** Draggable s-plane: × poles, ○ zeros; pairs move together. */
function SPlane({ roots, R, region, selected, onSelect, onMove }) {
  const W = 520;
  const H = 300;
  const PAD = 26;
  const svg = useRef(null);
  const drag = useRef(-1);
  const sx = (re) => PAD + ((re + R) / (2 * R)) * (W - 2 * PAD);
  const sy = (im) => H / 2 - (im / R) * (H / 2 - PAD);
  const toS = (e) => {
    // Screen → viewBox through the SVG's own transform, so letterboxing can't skew the drag.
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    const px = pt.x;
    const py = pt.y;
    const re = ((px - PAD) / (W - 2 * PAD)) * 2 * R - R;
    const im = ((H / 2 - py) / (H / 2 - PAD)) * R;
    return { re: Math.max(-R, Math.min(R, re)), im: Math.abs(im) < 0.04 * R ? 0 : Math.min(R, Math.abs(im)) };
  };
  const rocFrom = Math.max(-R, region.from);
  const rocTo = Math.min(R, region.to);

  return (
    <figure className="ss-plot">
      <figcaption className="ss-legend">
        <span>× pole</span>
        <span>○ zero</span>
        <span>
          <i style={{ background: "var(--ee-color-primary-tint)" }} /> region of convergence
        </span>
        <span>
          <i style={{ background: "var(--ee-color-primary)" }} /> jω axis
        </span>
      </figcaption>
      <svg
        ref={svg}
        width="100%"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="s-plane with draggable poles and zeros"
        className="ss-splane"
        onPointerMove={(e) => drag.current >= 0 && onMove(drag.current, toS(e))}
        onPointerUp={() => {
          drag.current = -1;
        }}
      >
        <rect x={sx(rocFrom)} y={PAD / 2} width={Math.max(0, sx(rocTo) - sx(rocFrom))} height={H - PAD} className="ss-band is-primary" />
        <line x1={PAD} x2={W - PAD} y1={sy(0)} y2={sy(0)} className="ss-axis" />
        <line x1={sx(0)} x2={sx(0)} y1={PAD / 2} y2={H - PAD / 2} stroke="var(--ee-color-primary)" strokeWidth="2" />
        {[-R, -R / 2, R / 2, R].map((v) => (
          <g key={v}>
            <text x={sx(v)} y={sy(0) + 14} textAnchor="middle" className="ss-tick">{fmt(v)}</text>
            <text x={sx(0) - 6} y={sy(v) + 4} textAnchor="end" className="ss-tick">{`${fmt(v)}j`}</text>
          </g>
        ))}
        <text x={W - PAD} y={sy(0) - 6} textAnchor="end" className="ss-axis-label">σ</text>
        <text x={sx(0) + 6} y={PAD} className="ss-axis-label">jω</text>
        {roots.map((r, i) =>
          (r.im > 0 ? [r.im, -r.im] : [0]).map((im, k) => {
            const cx = sx(Math.max(-R, Math.min(R, r.re)));
            const cy = sy(Math.max(-R, Math.min(R, im)));
            const active = i === selected;
            return (
              <g
                key={`${i}-${k}`}
                className={`ss-root${active ? " is-active" : ""}`}
                tabIndex={k === 0 ? 0 : -1}
                role="button"
                aria-label={`${r.kind} at ${fmt(r.re)}${r.im > 0 ? ` ± ${fmt(r.im)}j` : ""}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  drag.current = i;
                  onSelect(i);
                  svg.current.setPointerCapture?.(e.pointerId);
                }}
                onKeyDown={(e) => {
                  const step = R / 50;
                  const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
                  const m = moves[e.key];
                  if (!m) return;
                  e.preventDefault();
                  onSelect(i);
                  onMove(i, { re: r.re + m[0], im: Math.max(0, r.im + m[1]) });
                }}
              >
                <circle cx={cx} cy={cy} r="13" className="ss-root-hit" />
                {r.kind === "pole" ? (
                  <path d={`M${cx - 6},${cy - 6}L${cx + 6},${cy + 6}M${cx + 6},${cy - 6}L${cx - 6},${cy + 6}`} className="ss-root-mark" />
                ) : (
                  <circle cx={cx} cy={cy} r="6.5" className="ss-root-mark" fill="var(--ee-color-surface-card)" />
                )}
              </g>
            );
          }),
        )}
      </svg>
    </figure>
  );
}

/**
 * Type H(s) as a ratio of polynomials. The server reads it (the same parser agents use) and sets the
 * poles, zeros and gain, so the plane, the plots and the formula all follow.
 */
function TypedH() {
  const [shared] = useShared("H", "");
  const { apply, remoteRev } = useSharedMeta();
  const [text, setText] = useState(shared || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // An agent's typed H(s) shows up here too.
  useEffect(() => {
    if (shared) setText(shared);
  }, [shared, remoteRev]);
  const submit = async (e) => {
    e.preventDefault();
    if (!apply || !text.trim()) return;
    setBusy(true);
    const out = await apply("laplace", { H: text });
    setBusy(false);
    setError(out.error || "");
  };
  return (
    <form className="ss-field ss-typed-h" onSubmit={submit}>
      <label className="ss-field-head" htmlFor="ss-typed-h">Type H(s)</label>
      <div className="ss-row">
        <input
          id="ss-typed-h"
          value={text}
          placeholder="(s+1)/(s^2+2s+5)"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "ss-typed-h-error" : undefined}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="ss-button" disabled={busy || !apply || !text.trim()}>
          Set
        </button>
      </div>
      {error ? (
        <p id="ss-typed-h-error" className="ss-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
