import { useMemo } from "react";
import { useShared } from "./shared.jsx";
import { linspace } from "../../studio-engine/signals/library.js";
import { exprFn } from "../../studio-engine/signals/expr.js";
import { stability } from "../../studio-engine/signals/laplace.js";
import { DT_PAST, LTI_N0, finite, ltiCtModel, ltiDtH, ltiDtModel, ltiDtX, ltiH, ltiSpectra, ltiY, spectrumRows, stabZ } from "../../studio-engine/signals/lti.js";
import { freqS, rootsText, sSystemFromText, tryParse, zSystemFromText } from "../../studio-engine/signals/zdomain.js";
import { Plot, fmt } from "./Plot.jsx";
import { ExprInput, Select, Slider, Tex, ViewLayout, texText } from "./parts.jsx";
import { CursorReading, Segment, SystemInput } from "./SystemParts.jsx";
import { HELP } from "./help.js";

const PI = Math.PI;

// Worked examples; signals_studio_load_example offers the same ones (schema.py EXAMPLES["lti"]).
const EXAMPLES = {
  pulse_rc: { label: "2 s pulse into H(s) = 1/(s+1)", set: { system: "hs", x: "u(t)-u(t-2)", hs: "1/(s+1)", t: 1, w: 1 } },
  step_rc: { label: "Step into 1/(s+1): y = 1 − e^(−t)", set: { system: "hs", x: "u(t)", hs: "1/(s+1)", t: 1, w: 0.5 } },
  step_second_order: { label: "Step into 4/(s² + 2s + 4), ζ = 0.5", set: { system: "hs", x: "u(t)", hs: "4/(s^2+2s+4)", t: 2, w: 2 } },
  exp_conv_exp: { label: "e^(−t)u(t) through h(t) = e^(−2t)u(t)", set: { system: "h", x: "exp(-t)*u(t)", h: "exp(-2t)*u(t)", t: 1, w: 1 } },
  diff_step: { label: "Step into y[n] = 0.5y[n−1] + x[n]: y = 2 − 0.5ⁿ", set: { system: "diff", diff_eq: "y[n] = 0.5y[n-1] + x[n]", xn: "u(n)", n: 3, omega: PI / 4 } },
  diff_average_cos: {
    label: "cos(πn/2) through a 3-point average",
    set: { system: "diff", diff_eq: "y[n] = (x[n] + x[n-1] + x[n-2])/3", xn: "cos(pi*n/2)*u(n)", n: 5, omega: PI / 2 },
  },
};

const SYSTEMS = [
  ["hs", "H(s)"],
  ["h", "h(t)"],
  ["diff", "Difference eq."],
];
const X_STARTERS = ["u(t)-u(t-2)", "u(t)", "exp(-t)*u(t)", "sin(2t)*u(t)", "rect(t-1)", "t*rect(t-0.5)"];
const H_STARTERS = ["exp(-t)*u(t)", "exp(-2t)*u(t)", "rect(t-0.5)", "exp(-t)*sin(3t)*u(t)"];
const HS_STARTERS = ["1/(s+1)", "4/(s^2+2s+4)", "s/(s+1)", "(s+3)/((s+1)(s+2))", "1/(s^2+0.4s+4)"];
const DIFF_STARTERS = ["y[n] = 0.5y[n-1] + x[n]", "y[n] = (x[n] + x[n-1] + x[n-2])/3", "y[n] = 0.9y[n-1] + 0.1x[n]", "y[n] - y[n-1] + 0.5y[n-2] = x[n]"];
const XN_STARTERS = ["u(n)", "delta(n)", "cos(pi*n/2)*u(n)", "u(n)-u(n-5)", "0.8^n*u(n)"];
const checkHs = (t) => tryParse(sSystemFromText, t).error || "";
const checkDiff = (t) => tryParse(zSystemFromText, "diff", t).error || "";
const OMEGA = linspace(-PI, PI, 401);

function niceUp(v) {
  const e = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((m) => m * e).find((c) => c >= v);
}

export function LtiView() {
  const [system, setSystem] = useShared("system", "hs");
  const [x, setX] = useShared("x", "u(t)-u(t-2)");
  const [h, setH] = useShared("h", "exp(-t)*u(t)");
  const [hs, setHs] = useShared("hs", "1/(s+1)");
  const [diffEq, setDiffEq] = useShared("diff_eq", "y[n] = 0.5y[n-1] + x[n]");
  const [xn, setXn] = useShared("xn", "u(n)");
  const [t, setT] = useShared("t", 1);
  const [w, setW] = useShared("w", 1);
  const [n, setN] = useShared("n", 3);
  const [omega, setOmega] = useShared("omega", PI / 4);
  const [n1, setN1] = useShared("n1", 30);
  const setters = { system: setSystem, x: setX, h: setH, hs: setHs, diff_eq: setDiffEq, xn: setXn, t: setT, w: setW, n: setN, omega: setOmega, n1: setN1 };
  const discrete = system === "diff";

  // The drawn window only stretches for a cursor beyond its usual end, so sliding t inside it costs nothing.
  const usualEnd = useMemo(() => {
    if (discrete || (system === "hs" && tryParse(sSystemFromText, hs).error)) return 0;
    const md = ltiCtModel({ system, x, h, hs });
    return md.q1 / md.m;
  }, [discrete, system, x, h, hs]);
  const tFar = t > usualEnd ? t : 0;
  const ct = useMemo(() => {
    if (discrete) return null;
    const p = { system, x, h, hs, t: tFar };
    if (system === "hs" && tryParse(sSystemFromText, hs).error) return { error: tryParse(sSystemFromText, hs).error };
    const md = ltiCtModel(p);
    const stride = Math.max(1, Math.ceil((md.q1 - md.q0) / 400));
    const qs = [];
    for (let q = md.q0; q <= md.q1; q += stride) qs.push(q);
    const xf = (() => {
      const { fn } = exprFn(x, "t");
      return fn ? (v) => (Number.isFinite(fn(v)) ? fn(v) : 0) : () => 0;
    })();
    const time = qs.map((q) => {
      const ih = q - md.kh0;
      // h(0) holds ½·h(0⁺) for the integral (the jump's midpoint); draw h(0⁺).
      const hv = ih >= 0 && ih < md.hk.length ? md.hk[ih] * (md.sys && q === 0 ? 2 : 1) : 0;
      return [q / md.m, xf(q / md.m), hv, md.why ? NaN : ltiY(md, q)];
    });
    const reach = Math.max(0, ...md.poles.map(([a, b]) => Math.hypot(a, b)));
    const wmax = niceUp(Math.min(200, Math.max(5, 40 / Math.max(md.span, 0.05), 3 * reach)));
    const freq = linspace(0, wmax, 201).map((wv) => {
      const { X, H } = ltiSpectra(md, wv);
      const xm = Math.hypot(...X);
      const hm = Math.hypot(...H);
      return [wv, xm, hm, xm * hm];
    });
    return { md, time, freq, wmax };
  }, [discrete, system, x, h, hs, tFar]);

  const dt = useMemo(() => {
    if (!discrete) return null;
    if (tryParse(zSystemFromText, "diff", diffEq).error) return { error: tryParse(zSystemFromText, "diff", diffEq).error };
    const md = ltiDtModel({ diff_eq: diffEq, xn, n1 });
    const freq = OMEGA.map((o) => {
      const xm = Math.hypot(...finite(() => ltiDtX(md, o)));
      const hm = Math.hypot(...finite(() => ltiDtH(md, o)));
      return [o, xm, hm, xm * hm];
    });
    return { md, freq };
  }, [discrete, diffEq, xn, n1]);

  const exampleSelect = (
    <Select
      label="Course example"
      value=""
      options={[["", "Choose an example…"], ...Object.entries(EXAMPLES).map(([id, e]) => [id, e.label])]}
      onChange={(id) => {
        const e = EXAMPLES[id];
        if (!e) return;
        for (const [key, v] of Object.entries(e.set)) setters[key](v);
      }}
    />
  );

  let readouts = [];
  let reading = null;
  let plots = null;
  let formula = null;
  let note = "";
  const error = (ct && ct.error) || (dt && dt.error);

  if (dt && !dt.error) {
    const { md, freq } = dt;
    const nc = Math.min(n, n1);
    const zp = { b: md.b, a: md.a };
    const xp = { expr: xn, omega, n_start: LTI_N0 };
    const stab = stabZ(md.rmax);
    const yN = md.past ? NaN : md.y[nc - LTI_N0];
    const rows = spectrumRows([`|X(e^jΩ)| at Ω = ${fmt(omega)}`, "|H(e^jΩ)|", "|Y| = |X|·|H|"], () => ltiDtX(md, omega), () => ltiDtH(md, omega), stab === "unstable", [
      { solver: "dtft_at", key: "X_mag", params: xp, rel_tol: 1e-5 },
      { solver: "z_system_response", key: "H_mag", params: { ...zp, omega }, rel_tol: 1e-6 },
      { solver: "dtft_at", key: "Y_mag", params: { ...xp, ...zp }, rel_tol: 1e-5 },
    ]);
    const [X, H, Y] = rows.map((r) => r.value);
    readouts = [
      md.past
        ? { id: "y", label: `y[${nc}]`, value: NaN, text: "—", reason: DT_PAST }
        : { id: "y", label: `y[${nc}]`, value: yN, solver: "z_system_response", key: "y_n", params: { ...zp, x: md.x, n_start: LTI_N0, n_eval: nc }, rel_tol: 1e-6 },
      ...rows,
      { id: "dc", label: "H(1), DC gain", value: md.dc, reason: "Σb / Σa: the gain for a constant input." },
      { id: "stability", label: "Stability", value: stab, text: stab, reason: "Every pole of H(z) inside |z| = 1: stable." },
    ];
    formula = (
      <>
        <Tex block tex={`y[n] = \\sum_{k} x[k]\\,h[n-k] \\quad\\longleftrightarrow\\quad Y(e^{j\\Omega}) = X(e^{j\\Omega})\\,H(e^{j\\Omega}),\\quad H(e^{j\\Omega}) = H(z)\\big|_{z=e^{j\\Omega}}`} />
        <div className="ss-formula-row">
          <Tex tex={`x[n] = \\texttt{${texText(xn)}},\\ n \\ge ${LTI_N0}`} />
          <Tex tex={`\\text{poles of } H(z):\\ ${texText(rootsText(md.poles))}`} />
        </div>
      </>
    );
    note = "The same output three ways: the recursion (the difference equation), convolution with h[n], and Y = X·H in frequency.";
    reading = (
      <CursorReading>
        At n = {nc}: x[n] = {fmt(md.x[nc - LTI_N0], 4)}, h[n] = {fmt(md.h[nc - LTI_N0], 4)}, y[n] = {fmt(yN, 4)}. At Ω = {fmt(omega)}: |X| = {fmt(X, 4)}, |H| ={" "}
        {fmt(H, 4)}, |Y| = {fmt(Y, 4)}.
      </CursorReading>
    );
    plots = (
      <>
        <Plot
          height={200}
          xLabel="n"
          yLabel="amplitude"
          xDomain={[LTI_N0 - 0.5, n1 + 0.5]}
          markers={[{ x: nc, label: "n" }]}
          onDragX={(v) => setN(Math.max(0, Math.min(n1, Math.round(v))))}
          series={[
            { id: "x", label: "input x[n]", style: "muted", kind: "dots", points: md.ns.map((k, i) => [k, md.x[i]]) },
            { id: "h", label: "impulse response h[n]", style: "secondary", kind: "dots", points: md.ns.map((k, i) => [k, md.h[i]]), r: 2.5 },
            { id: "y", label: "output y[n]", style: "primary", kind: "stem", points: md.ns.map((k, i) => [k, md.y[i]]) },
          ]}
          ariaLabel={`Input, impulse response and output against n; at n = ${nc}, y[n] = ${fmt(yN)}`}
        />
        <Plot
          height={200}
          xLabel="Ω (rad/sample)"
          yLabel="magnitude"
          xDomain={[-PI, PI]}
          markers={[{ x: omega, label: "Ω" }]}
          onDragX={(v) => setOmega(Number(v.toFixed(3)))}
          series={[
            { id: "X", label: "|X(e^jΩ)|", style: "muted", points: freq.map((r) => [r[0], r[1]]) },
            { id: "H", label: "|H(e^jΩ)|", style: "secondary", points: freq.map((r) => [r[0], r[2]]) },
            { id: "Y", label: "|Y| = |X|·|H|", style: "primary", points: freq.map((r) => [r[0], r[3]]) },
          ]}
          ariaLabel={`Spectra of input, system and output; at Ω = ${fmt(omega)}, |Y| = ${fmt(Y)}`}
        />
      </>
    );
  } else if (ct && !ct.error) {
    const { md, time, freq, wmax } = ct;
    const qt = Math.min(md.q1, Math.max(md.q0, Math.floor(t * md.m + 0.5)));
    const tUsed = qt / md.m;
    const yNow = md.why ? NaN : ltiY(md, qt);
    const unstable = md.sys !== null && stability(md.poles) === "unstable";
    const xp = { x_expr: x };
    const hp = md.sys ? { num: md.sys.num, den: md.sys.den } : { h_expr: h };
    const check = { solver: "lti_response_at", rel_tol: 5e-3 };
    const rows = spectrumRows([`|X(jω)| at ω = ${fmt(w)}`, "|H(jω)|", "|Y| = |X|·|H|"], () => md.xFt(w), () => ltiH(md, w), unstable, [
      { ...check, key: "X_mag", params: { ...xp, part: "X", w } },
      { ...check, key: "H_mag", params: { ...hp, part: "H", w } },
      { ...check, key: "Y_mag", params: { ...xp, ...hp, part: "Y", w }, rel_tol: 1e-2 },
    ]);
    const [X, H, Y] = rows.map((r) => r.value);
    let dc;
    let dcReason;
    let stab;
    let stabReason;
    if (md.sys) {
      const d0 = freqS(md.sys.num, md.sys.den, 0)[0];
      dc = Number.isFinite(d0) ? d0 : Infinity;
      dcReason = "H(s) at s = 0: the gain for a constant input.";
      stab = stability(md.poles);
      stabReason = "Every pole of H(s) in the open left half-plane: stable.";
    } else {
      [dc] = finite(() => md.hFt(0));
      dcReason = Number.isNaN(dc) ? "h(t) never dies out, so ∫h dt has no finite value." : "∫h dt over all time: H(jω) at ω = 0.";
      stab = md.hEndless ? "unknown" : "stable";
      stabReason = md.hEndless ? "h(t) has not died out within 20 s, so ∫|h| dt can't be judged here." : "h(t) dies out, so ∫|h| dt is finite: BIBO stable.";
    }
    readouts = [
      md.why
        ? { id: "y", label: `y(${fmt(tUsed)})`, value: NaN, text: "—", reason: md.why }
        : { id: "y", label: `y(${fmt(tUsed)})`, value: yNow, ...check, key: "y_t", params: { ...xp, ...hp, part: "y", t_eval: tUsed } },
      ...rows,
      { id: "dc", label: "H(0), DC gain", value: dc, reason: dcReason },
      { id: "stability", label: "Stability", value: stab, text: stab, reason: stabReason },
    ];
    const tLo = md.q0 / md.m;
    const tHi = md.q1 / md.m;
    formula = (
      <>
        <Tex block tex={`y(t) = \\int x(\\tau)\\,h(t-\\tau)\\,d\\tau \\quad\\longleftrightarrow\\quad Y(j\\omega) = X(j\\omega)\\,H(j\\omega),\\quad H(j\\omega) = H(s)\\big|_{s=j\\omega}`} />
        <div className="ss-formula-row">
          <Tex tex={`x(t) = \\texttt{${texText(x)}}`} />
          <Tex tex={md.sys ? `H(s) = \\texttt{${texText(hs)}},\\ \\text{poles } ${texText(rootsText(md.poles))}` : `h(t) = \\texttt{${texText(h)}}`} />
        </div>
      </>
    );
    note = md.sys
      ? "h(t) is the inverse Laplace transform of H(s); on the jω axis H(s) is the frequency response. Convolving in time is multiplying in frequency."
      : "Convolving with h(t) in time is multiplying by H(jω) = ∫h(t)e^(−jωt)dt in frequency.";
    reading = (
      <CursorReading>
        At t = {fmt(tUsed)} s: y(t) = {fmt(yNow, 4)}. At ω = {fmt(w)} rad/s: |X| = {fmt(X, 4)}, |H| = {fmt(H, 4)}, |Y| = {fmt(Y, 4)}.
      </CursorReading>
    );
    plots = (
      <>
        <Plot
          height={210}
          xLabel="t (s)"
          yLabel="amplitude"
          xDomain={[tLo, tHi]}
          markers={[{ x: tUsed, label: "t" }]}
          onDragX={(v) => setT(Number(v.toFixed(3)))}
          series={[
            { id: "x", label: "input x(t)", style: "muted", points: time.map((r) => [r[0], r[1]]) },
            { id: "h", label: md.sys ? "impulse response h(t) = L⁻¹{H(s)}" : "impulse response h(t)", style: "secondary", points: time.map((r) => [r[0], r[2]]) },
            { id: "y", label: "output y(t) = (x * h)(t)", style: "primary", points: time.map((r) => [r[0], r[3]]) },
            { id: "now", style: "primary", kind: "dots", points: Number.isFinite(yNow) ? [[tUsed, yNow]] : [], r: 4 },
          ]}
          ariaLabel={`Input, impulse response and output against time; at t = ${fmt(tUsed)} s, y = ${fmt(yNow)}`}
        />
        <Plot
          height={200}
          xLabel="ω (rad/s)"
          yLabel="magnitude"
          xDomain={[0, wmax]}
          markers={[{ x: w, label: "ω" }]}
          onDragX={(v) => setW(Number(Math.max(0, v).toFixed(3)))}
          series={[
            { id: "X", label: "|X(jω)|", style: "muted", points: freq.map((r) => [r[0], r[1]]) },
            { id: "H", label: "|H(jω)|", style: "secondary", points: freq.map((r) => [r[0], r[2]]) },
            { id: "Y", label: "|Y(jω)| = |X|·|H|", style: "primary", points: freq.map((r) => [r[0], r[3]]) },
          ]}
          ariaLabel={`Magnitude spectra of input, system and output; at ω = ${fmt(w)} rad/s, |Y| = ${fmt(Y)}`}
        />
      </>
    );
  } else {
    note = error || "";
  }

  // A dash in the results is explained in full here, not only in its tooltip.
  const refused = [...new Set(readouts.filter((r) => r.text === "—").map((r) => r.reason))];
  const tRange = ct && !ct.error ? [ct.md.q0 / ct.md.m, ct.md.q1 / ct.md.m] : [0, 10];
  return (
    <ViewLayout
      help={HELP.lti}
      formula={formula}
      note={[note, ...refused].join(" ")}
      inspector={
        <>
          <Segment label="System given as" value={system} options={SYSTEMS} onChange={setSystem} />
          {exampleSelect}
          {discrete ? (
            <>
              <ExprInput label="Input x[n]" variable="n" value={xn} onChange={setXn} starters={XN_STARTERS} />
              <SystemInput label="Difference equation" value={diffEq} onChange={setDiffEq} check={checkDiff} starters={DIFF_STARTERS} hint="In y[n−k] and x[n−k]; x[n] starts at n = −5." />
              <fieldset className="ss-group">
                <legend>Cursors</legend>
                <Slider label="Sample n" value={Math.min(n, n1)} min={0} max={n1} step={1} integer lo={0} hi={n1} onChange={setN} />
                <Slider label="Frequency Ω" value={omega} min={0} max={PI} step={0.01} unit="rad" onChange={setOmega} />
                <Slider label="Last n" value={n1} min={5} max={100} step={1} integer lo={5} hi={200} onChange={setN1} />
              </fieldset>
            </>
          ) : (
            <>
              <ExprInput label="Input x(t)" value={x} onChange={setX} starters={X_STARTERS} />
              {system === "hs" ? (
                <SystemInput label="H(s)" value={hs} onChange={setHs} check={checkHs} starters={HS_STARTERS} hint="A ratio of polynomials in s, e.g. 4/(s^2+2s+4). Proper: no more zeros than poles." />
              ) : (
                <ExprInput label="Impulse response h(t)" value={h} onChange={setH} starters={H_STARTERS} />
              )}
              <fieldset className="ss-group">
                <legend>Cursors</legend>
                <Slider label="Time t" value={t} min={tRange[0]} max={tRange[1]} step={0.01} unit="s" onChange={setT} />
                <Slider label="Frequency ω" value={w} min={0} max={ct && !ct.error ? ct.wmax : 20} step={0.05} unit="rad/s" lo={0} onChange={setW} />
              </fieldset>
            </>
          )}
          <p className="ss-hint">Arrow keys move a focused slider; drag on a plot to move its cursor.</p>
        </>
      }
      readouts={readouts}
    >
      {plots}
      {reading}
    </ViewLayout>
  );
}
