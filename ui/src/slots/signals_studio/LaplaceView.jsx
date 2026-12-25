import { useEffect, useMemo, useRef, useState } from "react";
import { useShared, useSharedMeta } from "./shared.jsx";
import { linspace } from "../../studio-engine/signals/library.js";
import {
  convolveAt,
  convolveGrid,
  evalH,
  freqResp,
  impulseAt,
  responseSystem,
  roc,
  stability,
  stepAt,
  toCoeffs,
  typedFn,
} from "../../studio-engine/signals/laplace.js";
import { cpoly, parseH, pfe, pfeAt, pfeText, ratioText } from "../../studio-engine/signals/sdomain.js";
import { Plot, fmt } from "./Plot.jsx";
import { ExprInput, Select, Slider, Tex, Toggle, ViewLayout, texNum, useAnimate, wrap } from "./parts.jsx";
import { HELP } from "./help.js";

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
const MAX_ROOTS = 8;
const valid = (roots) => {
  const p = expand(roots, "pole").length;
  return roots.length <= MAX_ROOTS && p >= 1 && expand(roots, "zero").length <= p;
};
const INPUTS = [
  ["step", "Step"],
  ["impulse", "Impulse"],
  ["typed", "Typed x(t)"],
];
const INPUT_NAME = { step: "to a step", impulse: "to an impulse", typed: "to x(t)" };
const X_STARTERS = ["exp(-t)*u(t)", "cos(2t)*u(t)", "t*u(t)", "exp(-t)*sin(2t)*u(t)", "rect(t-1)", "u(t)-u(t-2)"];
const horner = (c, s) => c.reduce((acc, a) => acc * s + a, 0);

export function LaplaceView() {
  const [roots, setRootsRaw] = useShared("roots", PRESETS.rlc.roots);
  const [gain, setGainRaw] = useShared("gain", PRESETS.rlc.gain);
  const [scale, setScale] = useShared("scale", "2");
  const [side, setSide] = useShared("side", "causal");
  const [selectedRaw, setSelected] = useState(0);
  const [t0, setT0] = useShared("t", 1);
  const [typedH, setTypedH] = useShared("H", "");
  const [input, setInput] = useShared("input", "step");
  const [xExpr, setX] = useShared("x", "exp(-t)*u(t)");
  const [w, setW] = useShared("w", 1);
  // Any edit to the roots or gain makes the typed H(s) stale; the box then shows the current system.
  const setRoots = (v) => {
    setRootsRaw(v);
    if (typedH) setTypedH("");
  };
  const setGain = (v) => {
    setGainRaw(v);
    if (typedH) setTypedH("");
  };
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
  const resp_ = useMemo(() => lw.map((l) => freqResp(sys, 10 ** l)), [lw, sys]);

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
  function moveRoot(i, patch) {
    update(i, patch);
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

  function applyH(h, text) {
    setRootsRaw(h.roots);
    setGainRaw(h.gain);
    setTypedH(text);
    fit(h.roots);
    setSelected(0);
  }

  // #94: partial fractions, Bode at the test frequency ω, the response to the chosen input, X(s).
  const hPfe = useMemo(() => pfe(num, sys.poles), [num, sys.poles]); // eslint-disable-line react-hooks/exhaustive-deps
  const Hw = evalH(sys, [0, w]);
  const magW = Math.hypot(...Hw);
  const tf = { solver: "rational_tf", params: { num, den, w }, rel_tol: 1e-6 };
  const resp = useMemo(() => responseSystem({ input, x: xExpr }, num, sys.poles), [input, xExpr, sys]); // eslint-disable-line react-hooks/exhaustive-deps
  const xFn = useMemo(() => typedFn(xExpr), [xExpr]);
  const yNow = resp.exact ? pfeAt(resp.terms, tCur) : convolveAt(resp.terms, resp.direct, xFn, tCur);
  const yTs = useMemo(
    () => (resp.exact ? ts.map((t) => pfeAt(resp.terms, t)) : convolveGrid(resp.terms, resp.direct, xFn, ts)),
    [resp, ts, xFn],
  );
  const X = resp.X;
  const s0 = X?.ok ? Math.max(0, ...X.poles.map(([re]) => re)) + 1 : 0;
  const yReadout = resp.exact
    ? {
        id: "y",
        label: `y(${fmt(tCur, 3)}) ${INPUT_NAME[resp.kind]}`,
        value: yNow,
        ...(Math.abs(resp.direct) > 0
          ? { reason: "Y(s) is biproper, so y(t) also has a δ(t) term. The solver adds that term as a constant instead." }
          : { solver: "laplace_inverse_pf", params: { num: resp.num, den: cpoly(resp.poles).map((c) => c[0]), t_eval: tCur }, rel_tol: 1e-4 }),
      }
    : { id: "y", label: `y(${fmt(tCur, 3)}) ${INPUT_NAME[resp.kind]}`, value: yNow, solver: "laplace_response_at", rel_tol: 2e-3, params: { num, den, expr: xExpr, t_eval: tCur } };
  const xReadouts =
    resp.kind !== "typed"
      ? []
      : X.ok
        ? [
            { id: "X", label: "X(s)", value: 0, text: ratioText(X.num, X.den), reason: "From the library pairs: t^k·e^(at) ↔ k!/(s − a)^(k+1), with cos and sin as pairs of e^(±jωt)." },
            { id: "X_at", label: `X(${fmt(s0)})`, value: horner(X.num, s0) / horner(X.den, s0), solver: "laplace_transform_at", rel_tol: 1e-5, params: { expr: xExpr, s0, t_max: 80 } },
          ]
        : [{ id: "X", label: "X(s)", value: 0, text: "not in the library", reason: `No library pair: ${X.reason.replace(/\.$/, "")}. y(t) is a numerical convolution with h(t).` }];

  const sel = roots[selected];

  return (
    <ViewLayout
      help={HELP.laplace}
      formula={
        <>
          <Tex block tex={`H(s) = ${hTex(roots, gain)}${pfeTerms(hPfe) > 1 ? ` = ${pfeTex(hPfe)}` : ""}`} />
          <div className="ss-formula-row">
            <Tex tex={`h(t) = \\mathcal{L}^{-1}\\{H(s)\\} = ${timeTex(hPfe, "\\delta(t)")}`} />
            {resp.kind === "typed" ? (
              X.ok ? (
                <Tex tex={`X(s) = ${ratioTex(X.num, X.den)},\\quad y(t) = ${timeTex(resp)}`} />
              ) : (
                <Tex tex={`X(s):\\ \\text{no library pair, so } y = h * x \\text{ numerically}`} />
              )
            ) : (
              <Tex tex={`y(t) = \\mathcal{L}^{-1}\\{H(s)${resp.kind === "step" ? "/s" : ""}\\} = ${timeTex(resp)}`} />
            )}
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
          <TypedH value={typedH} current={ratioText(num, den)} onApply={applyH} />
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
          <fieldset className="ss-group">
            <legend>Input x(t)</legend>
            <div className="ss-segment" role="radiogroup" aria-label="Input">
              {INPUTS.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={input === id} className={input === id ? "is-active" : ""} onClick={() => setInput(id)}>
                  {label}
                </button>
              ))}
            </div>
            {input === "typed" ? <ExprInput label="Input x(t)" value={xExpr} onChange={setX} starters={X_STARTERS} /> : null}
          </fieldset>
          <Slider label="Test frequency ω" value={w} min={0.01} max={100} step={0.01} positive unit="rad/s" onChange={setW} />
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
        { id: "dc", label: "H(0)", value: dc[0], ...(Number.isFinite(dc[0]) ? { ...tf, key: "dc_gain" } : { reason: "H(s) has a pole at s = 0." }) },
        { id: "fv", label: "Step final value", value: finalValue, ...(stab === "stable" ? { ...tf, key: "final_value" } : { reason: "No final value: the system is not stable." }) },
        { id: "os", label: "Step overshoot", value: overshoot, unit: "%", reason: "Read from the plotted step response." },
        { id: "roc", label: "ROC", value: 0, text: rocText(region), reason: "Bounded by the outermost pole on the chosen side." },
        {
          id: "pfe",
          label: "Partial fractions of H(s)",
          value: hPfe.terms.map(({ c }) => Math.hypot(...c)).sort((a, b) => b - a),
          text: pfeText(hPfe.terms, hPfe.direct),
          ...tf,
          key: "residue_mags",
        },
        { id: "mag", label: `|H(j${fmt(w)})|`, value: magW > 0 ? 20 * Math.log10(magW) : -Infinity, unit: "dB", ...(magW > 0 ? { ...tf, key: "mag_db" } : { reason: "H has a zero on the jω axis here." }) },
        { id: "phase", label: `∠H(j${fmt(w)})`, value: (Math.atan2(Hw[1], Hw[0]) * 180) / Math.PI, unit: "°", ...tf, key: "phase_deg" },
        yReadout,
        ...xReadouts,
      ]}
    >
      <div className="ss-pair">
        <SPlane roots={roots} R={R} region={region} selected={selected} onSelect={setSelected} onMove={moveRoot} onRemove={remove} sys={sys} />
        <div className="ss-pair-col">
          <Plot
            height={150}
            xLog
            xLabel="ω (rad/s)"
            yLabel="|H(jω)| dB"
            markers={[{ x: Math.log10(w), label: "ω" }]}
            onDragX={(l) => setW(Number((10 ** l).toPrecision(4)))}
            series={[{ id: "m", label: "|H(jω)|, the Fourier transform", style: "primary", points: lw.map((l, i) => [l, 20 * Math.log10(Math.max(resp_[i].mag, 1e-12))]) }]}
            ariaLabel={`Bode magnitude of H; at ω = ${fmt(w)} rad/s it is ${fmt(magW > 0 ? 20 * Math.log10(magW) : -Infinity)} dB. Drag to move the test frequency.`}
          />
          <Plot
            height={130}
            xLog
            xLabel="ω (rad/s)"
            yLabel="∠H(jω) °"
            markers={[{ x: Math.log10(w) }]}
            onDragX={(l) => setW(Number((10 ** l).toPrecision(4)))}
            series={[{ id: "p", label: "phase", style: "secondary", points: lw.map((l, i) => [l, resp_[i].phaseDeg]) }]}
            ariaLabel={`Bode phase of H; at ω = ${fmt(w)} rad/s it is ${fmt((Math.atan2(Hw[1], Hw[0]) * 180) / Math.PI)} degrees.`}
          />
        </div>
      </div>
      <Plot
        height={190}
        xLabel="t (s)"
        series={[
          { id: "h", label: "impulse h(t)", style: "primary", points: ts.map((t, i) => [t, hs[i]]) },
          { id: "y", label: `response y(t) ${INPUT_NAME[resp.kind]}`, style: "secondary", points: ts.map((t, i) => [t, yTs[i]]) },
          ...(input === "typed" ? [{ id: "x", label: "input x(t)", style: "muted", points: ts.map((t) => [t, xFn(t)]) }] : []),
          { id: "now", style: "secondary", kind: "dots", points: [[tCur, yNow]], r: 4 },
        ]}
        markers={[{ x: tCur }]}
        onDragX={setT0}
        ariaLabel={`Impulse response h(t) and the response y(t) ${INPUT_NAME[resp.kind]}; at t = ${fmt(tCur)} s, y = ${fmt(yNow)}. Drag to move the cursor.`}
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

function texPoly(c) {
  const deg = c.length - 1;
  const parts = [];
  c.forEach((v, i) => {
    const k = deg - i;
    if (Math.abs(v) < 1e-12) return;
    const m = Math.abs(v);
    const coef = k > 0 && Math.abs(m - 1) < 1e-12 ? "" : texNum(m);
    parts.push(`${v < 0 ? "-" : "+"} ${coef}${k === 0 ? "" : k === 1 ? "s" : `s^{${k}}`}`);
  });
  if (!parts.length) return "0";
  const t = parts.join(" ");
  return t.startsWith("+ ") ? t.slice(2) : t;
}

function ratioTex(num, den) {
  return den.length === 1 && den[0] === 1 ? texPoly(num) : `\\frac{${texPoly(num)}}{${texPoly(den)}}`;
}

/** How many fractions the expansion shows (a conjugate pair counts once). */
const pfeTerms = ({ terms, direct }) => (Math.abs(direct) > 1e-12 ? 1 : 0) + terms.filter(({ p, c }) => p[1] >= -1e-12 && Math.hypot(...c) > 1e-12).length;

/** Partial fractions of { terms, direct } as TeX, conjugate pairs folded into (As + B)/(s² + bs + c). */
function pfeTex({ terms, direct }) {
  const parts = [];
  if (Math.abs(direct) > 1e-12) parts.push(texNum(direct));
  const sorted = [...terms].sort((x, y) => -x.p[0] + y.p[0] || -x.p[1] + y.p[1] || x.k - y.k);
  for (const { p, k, c } of sorted) {
    if (p[1] < -1e-12 || Math.hypot(...c) < 1e-12) continue;
    if (p[1] > 1e-12) {
      if (k > 1) {
        parts.push("\\dots");
        continue;
      }
      const A = 2 * c[0];
      const B = -2 * (c[0] * p[0] + c[1] * p[1]);
      parts.push(`\\frac{${texPoly([A, B])}}{${texPoly([1, -2 * p[0], p[0] ** 2 + p[1] ** 2])}}`);
    } else {
      const lin = texPoly([1, -p[0]]);
      parts.push(`\\frac{${texNum(c[0])}}{${k > 1 ? `(${lin})^{${k}}` : lin}}`);
    }
  }
  return (parts.slice(0, 5).join(" + ") + (parts.length > 5 ? " + \\dots" : "")).replace(/\+ -/g, "- ") || "0";
}

/** The time function of partial fractions, t ≥ 0; `delta` names the δ(t) term of a biproper ratio. */
function timeTex({ terms, direct }, delta = "\\delta(t)") {
  const parts = [];
  if (Math.abs(direct) > 1e-12) parts.push(`${texNum(direct)}\\,${delta}`);
  const sorted = [...terms].sort((x, y) => -x.p[0] + y.p[0] || -x.p[1] + y.p[1] || x.k - y.k);
  for (const { p, k, c } of sorted) {
    if (p[1] < -1e-12 || Math.hypot(...c) < 1e-12) continue;
    const tk = k === 1 ? "" : k === 2 ? "t\\," : `\\frac{t^{${k - 1}}}{${k - 1}!}`;
    const rate = Math.abs(p[0] + 1) < 1e-12 ? "-" : texNum(p[0]);
    const ex = Math.abs(p[0]) < 1e-12 ? "" : `e^{${rate}t}`;
    const coef = (v, rest) => (rest && Math.abs(v - 1) < 1e-12 ? "" : rest && Math.abs(v + 1) < 1e-12 ? "-" : `${texNum(v)}${rest ? "\\," : ""}`);
    if (p[1] > 1e-12) {
      const ph = Math.atan2(c[1], c[0]);
      const phase = Math.abs(ph) < 1e-9 ? "" : ` ${ph < 0 ? "-" : "+"} ${texNum(Math.abs(ph))}`;
      parts.push(`${coef(2 * Math.hypot(...c), true)}${tk}${ex}\\cos(${texNum(p[1])}t${phase})`);
    } else {
      parts.push(`${coef(c[0], tk || ex)}${tk}${ex}`);
    }
  }
  if (!parts.length) return "0";
  return `${parts.slice(0, 5).join(" + ").replace(/\+ -/g, "- ")}${parts.length > 5 ? " + \\dots" : ""},\\ t \\ge 0`;
}

/**
 * Type H(s) as a ratio of polynomials. It is read in the browser (the same grammar the server uses)
 * and sets the poles, zeros and gain; after a drag the box shows the dragged system.
 */
function TypedH({ value, current, onApply }) {
  const [text, setText] = useState(null); // null while not editing
  const [error, setError] = useState("");
  const cancelled = useRef(false);
  const shown = text ?? (value || current);
  function commit() {
    const t = text?.trim();
    setText(null);
    if (cancelled.current || !t || t === (value || current)) {
      cancelled.current = false;
      setError("");
      return;
    }
    try {
      const h = parseH(t);
      if (h.roots.length > MAX_ROOTS) throw new Error(`H(s) has ${h.roots.length} distinct roots and pairs; the plane takes at most ${MAX_ROOTS}`);
      setError("");
      onApply(h, t);
    } catch (e) {
      setError(`${e.message.charAt(0).toUpperCase()}${e.message.slice(1)}${e.message.endsWith(".") ? "" : "."}`);
      setText(t);
    }
  }
  return (
    <div className="ss-field ss-expr">
      <span className="ss-field-head">
        <label htmlFor="ss-typed-h">Type H(s)</label>
      </span>
      <input
        id="ss-typed-h"
        type="text"
        spellCheck={false}
        value={shown}
        placeholder="(s+1)/(s^2+2s+5)"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "ss-typed-h-error" : "ss-typed-h-hint"}
        onChange={(e) => {
          setText(e.target.value);
          setError("");
        }}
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
        <span id="ss-typed-h-error" className="ss-field-error" role="alert">
          {error}
        </span>
      ) : (
        <span id="ss-typed-h-hint" className="ss-hint">
          e.g. 10/(s(s+2)) or 5/((s+1)(s+3)); press Enter
        </span>
      )}
    </div>
  );
}

/** Draggable s-plane: × poles, ○ zeros; pairs move together. */
function SPlane({ roots, R, region, selected, onSelect, onMove, onRemove, sys }) {
  const W = 520;
  const H = 300;
  const PAD = 26;
  const svg = useRef(null);
  const drag = useRef(-1);
  const [hover, setHover] = useState(null);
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
        aria-label={`s-plane: ${roots.length} roots. Tab to a pole or zero, then move it with the arrow keys.`}
        className="ss-splane"
        onPointerMove={(e) => {
          if (drag.current >= 0) onMove(drag.current, toS(e));
          const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
          setHover({ re: ((pt.x - PAD) / (W - 2 * PAD)) * 2 * R - R, im: ((H / 2 - pt.y) / (H / 2 - PAD)) * R });
        }}
        onPointerLeave={() => setHover(null)}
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
                aria-label={`${r.kind} at ${fmt(r.re)}${r.im > 0 ? ` ± ${fmt(r.im)}j` : ""}. Arrow keys move it, Shift for bigger steps, Delete removes it.`}
                aria-pressed={active}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  drag.current = i;
                  onSelect(i);
                  svg.current.setPointerCapture?.(e.pointerId);
                }}
                onFocus={() => onSelect(i)}
                onKeyDown={(e) => {
                  if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    onRemove();
                    return;
                  }
                  const step = (R / 50) * (e.shiftKey ? 5 : 1);
                  const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
                  const m = moves[e.key];
                  if (!m) return;
                  e.preventDefault();
                  onSelect(i);
                  const re = Math.max(-R, Math.min(R, r.re + m[0]));
                  const im = Math.max(0, Math.min(R, r.im + m[1]));
                  onMove(i, { re: Number(re.toFixed(6)), im: Number((im < 1e-9 ? 0 : im).toFixed(6)) });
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
      {hover ? (
        <div className="ss-splane-cursor tabular-nums" aria-hidden="true">
          s = {fmt(hover.re)} {hover.im < 0 ? "−" : "+"} {fmt(Math.abs(hover.im))}j · |H(s)| = {fmt(Math.hypot(...evalH(sys, [hover.re, hover.im])))}
        </div>
      ) : null}
    </figure>
  );
}
