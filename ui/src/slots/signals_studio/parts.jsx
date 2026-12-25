import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { CUSTOM, DEFAULT_EXPR, SHAPES } from "../../studio-engine/signals/library.js";
import { FUNCTION_NAMES, compileExpr, exprNames } from "../../studio-engine/signals/expr.js";
import { parseNumber } from "../../studio-engine/signals/parseNumber.js";
import { useSharedMeta, signalsApi } from "./shared.jsx";
import { WorkspaceBar } from "./WorkspaceBar.jsx";
import { HelpButton } from "../../components/HelpButton.jsx";
import { HELP } from "./help.js";
import { fmt } from "./Plot.jsx";
import { useResizable } from "../../shell/useResizable.js";
import { Splitter } from "../../shell/Splitter.jsx";

/** True while the studio's Start/Stop clock runs. */
export const ClockContext = createContext(false);

/**
 * Frequency unit for axes, readouts and frequency boxes: "f" (Hz) or "w" (ω, rad/s), as the
 * course notes write X(ω). Values are stored in Hz either way; this only changes what is shown.
 */
export const FreqContext = createContext("f");
export function useFreq() {
  const unit = useContext(FreqContext);
  const w = unit === "w";
  return { unit, k: w ? 2 * Math.PI : 1, sym: w ? "ω" : "f", u: w ? "rad/s" : "Hz", axis: w ? "ω (rad/s)" : "f (Hz)" };
}

/** A frequency slider that shows and takes ω (rad/s) when the studio is set to ω. */
export function FreqSlider({ value, min, max, step = 0.1, lo = -Infinity, hi = Infinity, onChange, ...rest }) {
  const { k, u } = useFreq();
  return (
    <Slider
      {...rest}
      value={value * k}
      min={min * k}
      max={max * k}
      step={step * k}
      lo={lo * k}
      hi={hi * k}
      unit={u}
      onChange={(v) => onChange(v / k)}
    />
  );
}

// KaTeX draws its rules before its fonts arrive; wait for the fonts so a formula never flashes
// as bare lines. ponytail: give up after 2 s and show whatever has loaded.
const KATEX_FONTS = ["1em KaTeX_Main", "italic 1em KaTeX_Math", "1em KaTeX_Size1", "1em KaTeX_Size2", "1em KaTeX_Caligraphic", "1em KaTeX_AMS"];
let fontsLoaded = typeof document === "undefined" || !document.fonts;
const fontsPromise = fontsLoaded
  ? Promise.resolve()
  : Promise.race([Promise.all(KATEX_FONTS.map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => setTimeout(r, 2000))]).then(() => {
      fontsLoaded = true;
    });
function useFontsReady() {
  const [ready, setReady] = useState(fontsLoaded);
  useEffect(() => {
    if (ready) return undefined;
    let alive = true;
    fontsPromise.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready;
}

/** While the studio clock runs, call step(dt) every animation frame, dt in seconds. */
export function useAnimate(step) {
  const running = useContext(ClockContext);
  const ref = useRef(step);
  ref.current = step;
  // Set during render, so Stop takes effect on the next frame rather than when the effect cleans up.
  const live = useRef(running);
  live.current = running;
  useEffect(() => {
    if (!running) return undefined;
    let raf = 0;
    let last;
    const tick = (now) => {
      if (!live.current) return;
      // ponytail: cap dt so a backgrounded tab doesn't jump the animation when it comes back.
      const dt = last === undefined ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      ref.current(dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return running;
}

/** v wrapped into [lo, hi). */
export function wrap(v, lo, hi) {
  const span = hi - lo;
  return lo + ((((v - lo) % span) + span) % span);
}

/**
 * Send the readouts, with their Verified / unchecked status, to the shared state, so an MCP agent
 * reads the same numbers the student sees. Waits until checks finish and edits are saved, so
 * each report belongs to the revision it is filed under.
 */
function useReportResults(readouts, checks) {
  const { revision, online, view, dirty } = useSharedMeta();
  const report = readouts.map((r) => {
    const c = r.solver ? checks[r.id] : { status: "unchecked", reason: r.reason };
    const status = r.solver && !c ? "checking" : c?.status === "verified" ? "verified" : "unchecked";
    return {
      id: r.id,
      label: r.label,
      value: r.value,
      text: r.text,
      unit: r.unit,
      status,
      solver: r.solver,
      reason: status === "verified" ? `Matches ${c.solver}` : c?.reason || r.reason,
    };
  });
  const payload = JSON.stringify(report);
  const settled = !report.some((r) => r.status === "checking");
  useEffect(() => {
    if (!online || !view || !settled) return undefined;
    const id = setTimeout(() => {
      if (dirty()) return;
      fetch(signalsApi("results"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ view, revision, readouts: JSON.parse(payload) }),
      }).catch(() => {});
    }, 700);
    return () => clearTimeout(id);
  }, [payload, revision, online, view, settled, dirty]);
}

/** KaTeX formula. The TeX is built from our own numbers, and KaTeX escapes anything it can't parse. */
export function Tex({ tex, block = false, className = "" }) {
  const html = useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: block, output: "htmlAndMathml" }),
    [tex, block],
  );
  return <span className={`ss-tex ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Number → TeX, e.g. 1.5e-4 → 1.5 \times 10^{-4}. */
export function texNum(v, digits = 3) {
  const s = fmt(v, digits);
  const m = /^(-?[\d.]+)e([+-]\d+)$/.exec(s);
  return m ? `${m[1]}\\times10^{${Number(m[2])}}` : s;
}

/**
 * Shapes the quadrature solvers check (finite area, support known exactly). The studio cuts sinc,
 * step and ramp to a window, so those stay unchecked. Same list as QUAD_SHAPES in compute.py.
 */
export const QUAD_SHAPES = ["rect", "tri", "gaussian", "exp"];

/** The fields of a signal the solvers read. */
export const quadSig = (s) => ({ shape: s.shape, amp: s.amp ?? 1, width: s.width ?? 1, shift: s.shift ?? 0, reverse: Boolean(s.reverse) });

/**
 * Ask /api/signals/check about readouts that name a solver.
 * Returns { [id]: { status: "verified" | "unchecked", reason, value } }.
 * Readouts without a solver are always unchecked, with their own reason.
 */
export function useChecks(readouts) {
  const payload = JSON.stringify(
    readouts
      .filter((r) => r.solver)
      .map(({ id, solver, params, key, value, rel_tol }) => ({ id, solver, params, key, value, rel_tol })),
  );
  const [result, setResult] = useState({});
  useEffect(() => {
    const checks = JSON.parse(payload);
    if (!checks.length) {
      setResult({});
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/signals/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checks }),
        });
        const data = res.ok ? await res.json() : {};
        if (cancelled) return;
        const got = Object.fromEntries((data.checks || []).map((c) => [c.id, c]));
        setResult(Object.fromEntries(checks.map((c) => [c.id, got[c.id] || { status: "unchecked", reason: `Solver check failed (HTTP ${res.status}).` }])));
      } catch {
        if (!cancelled) setResult(Object.fromEntries(checks.map((c) => [c.id, { status: "unchecked", reason: "Could not reach the solver." }])));
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [payload]);
  return result;
}

/** Bottom dock: each number with a Verified or `unchecked` chip. */
export function Readouts({ readouts }) {
  const checks = useChecks(readouts);
  useReportResults(readouts, checks);
  const { k, u } = useFreq();
  return (
    <dl className={`ss-readouts${readouts.length > 4 ? " is-compact" : ""}`} aria-live="polite">
      {readouts.map((r) => {
        const c = r.solver ? checks[r.id] : { status: "unchecked", reason: r.reason };
        const pending = r.solver && !c;
        const verified = c?.status === "verified";
        // Hz readouts follow the f / ω switch; the solver still checks the Hz value.
        const inW = r.unit === "Hz" && k !== 1 && typeof r.value === "number";
        const unit = inW ? u : r.unit;
        return (
          <div key={r.id} className="ss-readout">
            <dt>{r.label}</dt>
            <dd className="tabular-nums">
              {r.text ?? (typeof r.value === "boolean" ? (r.value ? "yes" : "no") : fmt(r.unit === "dB" && Math.abs(r.value) < 1e-6 ? 0 : inW ? r.value * k : r.value, 4))}
              {unit ? <span className="ss-unit"> {unit}</span> : null}
            </dd>
            <dd className="ss-status">
              <span
                className={`ss-chip ${pending ? "is-pending" : verified ? "is-verified" : "is-unchecked"}`}
                title={pending ? "Checking…" : verified ? `Matches ${c.solver}` : c?.reason || "Not checked by a solver"}
              >
                {pending ? "Checking" : verified ? "Verified" : "Unchecked"}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * Frame of every view: formula band and plots in the middle; on the right, the results card
 * (pinned, so the numbers stay in sight beside the controls that change them) over the parameters.
 */
export function ViewLayout({ formula, children, inspector, readouts, note, help }) {
  const fonts = useFontsReady();
  const bodyRef = useRef(null);
  const sideSplit = useResizable({
    key: "signals.inspector", cssVar: "--ss-inspector-w", axis: "x", defaultPx: 340, minPx: 260, maxPx: 640,
    side: "end", containerRef: bodyRef, minOtherPx: 400,
  });
  return (
    <div className="ss-body" ref={bodyRef}>
      <section className="ss-stage" aria-label="Plots">
        {formula ? <div className={`ss-formula${fonts ? "" : " is-loading"}`}>{formula}</div> : null}
        {note ? <p className="ss-note">{note}</p> : null}
        <div className="ss-plots">{children}</div>
      </section>
      <aside className="ss-side">
        <section className={`ss-results${readouts.length > 4 ? " is-roomy" : ""}`} aria-label="Results">
          <h3 className="ss-results-title">
            <span className="ss-results-name">
              Results
              <HelpButton topic={HELP.results} label="What does this mean?" testId="help-results" />
            </span>
            <span className="ss-results-key">
              Each value is tagged once a solver cross-checks it
            </span>
          </h3>
          <Readouts readouts={readouts} />
        </section>
        <div className="ss-inspector" aria-label="Parameters">
          {help ? (
            <div className="ss-inspector-head">
              <span>Parameters</span>
              <HelpButton topic={help} label="What do these mean?" testId="help-params" />
            </div>
          ) : null}
          {inspector}
        </div>
        <WorkspaceBar />
      </aside>
      <Splitter
        resizable={sideSplit}
        label="Resize parameters panel"
        media="(min-width: 901px)"
        frameStyle={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "var(--ss-inspector-w)" }}
      />
    </div>
  );
}

/**
 * Slider plus a number box. Type any value the parameter allows (plain numbers or arithmetic
 * such as 10/(2*pi)) and press Enter; the slider's range stretches to include it.
 * min/max only set the slider's default range. lo/hi, positive and integer are the hard limits.
 */
export function Slider({ label, value, min, max, step = 0.01, unit, onChange, disabled, lo = -Infinity, hi = Infinity, positive = false, integer = false }) {
  const [text, setText] = useState(null); // null while not editing
  const startText = useRef("");
  const cancelled = useRef(false);
  const typed = text === null ? value : parseNumber(text);
  const valid =
    text === null || (Number.isFinite(typed) && typed >= lo && typed <= hi && (!positive || typed > 0) && (!integer || Number.isInteger(typed)));
  const problem = valid ? "" : limitText({ lo, hi, positive, integer });
  // Focused but untouched: follow the value if it changes elsewhere (an agent, the animation).
  // Once the student types, their text stays until Enter, Escape or leaving the box.
  useEffect(() => {
    if (text === null || text !== startText.current) return;
    const live = String(Number(value.toPrecision(10)));
    if (live !== text) {
      startText.current = live;
      setText(live);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function commit() {
    if (!cancelled.current && text !== null && text !== startText.current && valid) onChange(typed);
    cancelled.current = false;
    setText(null);
  }

  return (
    <div className="ss-field">
      <span className="ss-field-head">
        <span>{label}</span>
        <span className={`ss-num${valid ? "" : " is-invalid"}`}>
          <input
            type="text"
            inputMode="decimal"
            spellCheck={false}
            aria-label={`${label} value`}
            aria-invalid={!valid}
            title={problem || "Type any value and press Enter, e.g. 4, 1e-3 or 10/(2*pi)"}
            disabled={disabled}
            value={text ?? fmt(value)}
            onFocus={(e) => {
              startText.current = String(Number(value.toPrecision(10)));
              setText(startText.current);
              requestAnimationFrame(() => e.target.select());
            }}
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
          {unit ? <span className="ss-unit">{unit}</span> : null}
        </span>
      </span>
      {problem ? <span className="ss-field-error">{problem}</span> : null}
      <input
        type="range"
        min={Math.min(min, value)}
        max={Math.max(max, value)}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function limitText({ lo, hi, positive, integer }) {
  const kind = integer ? "a whole number" : "a number";
  if (positive && Number.isFinite(hi)) return `Enter ${kind} above 0 and up to ${fmt(hi)}.`;
  if (positive) return `Enter ${kind} above 0.`;
  if (Number.isFinite(lo) && Number.isFinite(hi)) return `Enter ${kind} from ${fmt(lo)} to ${fmt(hi)}.`;
  if (Number.isFinite(lo)) return `Enter ${kind} of at least ${fmt(lo)}.`;
  return `Enter ${kind}.`;
}

export function Select({ label, value, options, onChange }) {
  return (
    <label className="ss-field">
      <span className="ss-field-head">
        <span>{label}</span>
      </span>
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Toggle({ label, checked, onChange }) {
  return (
    <label className="ss-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** Formulas to start from, one click each. */
const STARTERS = ["exp(-2t)*u(t)", "rect(t/2)", "t*rect(t-0.5)", "sin(2*pi*t)*u(t)", "tri(t)+0.5*rect(t-1.5)", "exp(-abs(t))"];

/**
 * A box for a typed signal, e.g. exp(-2t)*u(t). Checks as you type; applies on Enter or when
 * you leave the box, and only if it reads. The same language as the MCP tools take.
 * Optional: `vars` (an object) turns on named parameters: a new name in the formula gets the value
 * 1, and onChange(text, vars) receives the parameters the formula uses. `impulses` lets the
 * formula hold delta(t − t₀). An error shows its position with a caret under the text.
 */
export function ExprInput({ label, value, onChange, variable = "t", starters = STARTERS, vars, impulses = false }) {
  const [text, setText] = useState(null); // null while not editing
  const cancelled = useRef(false);
  const errId = useId();
  const shown = text ?? value;
  const withParams = vars !== undefined;
  const varsFor = (t) => (withParams ? Object.fromEntries(exprNames(t, variable).map((n) => [n, Number.isFinite(vars[n]) ? vars[n] : 1])) : undefined);
  const result = text === null ? null : compileExpr(text, variable, { vars: varsFor(text), impulses });
  const error = result?.error || "";
  function commit() {
    if (!cancelled.current && text !== null && !error && text.trim() !== value) {
      if (withParams) onChange(text.trim(), varsFor(text));
      else onChange(text.trim());
    }
    cancelled.current = false;
    setText(null);
  }
  const chips = [...starters, ...(withParams ? PARAM_STARTERS : []), ...(impulses ? IMPULSE_STARTERS : [])];
  const caret = error && result?.at ? Array.from(shown) : null;
  return (
    <div className="ss-field ss-expr">
      <span className="ss-field-head">
        <span>{label}</span>
      </span>
      <input
        type="text"
        spellCheck={false}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errId : undefined}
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
      {caret ? (
        <pre className="ss-expr-caret" aria-hidden="true">
          {caret.join("")}
          {"\n"}
          {" ".repeat(Math.max(0, result.at - 1))}^
        </pre>
      ) : null}
      {error ? (
        <span className="ss-field-error" id={errId} role="alert">
          {error}
        </span>
      ) : null}
      <div className="ss-chips" role="group" aria-label="Formulas to try">
        {chips.map((f) => (
          <button key={f} type="button" onClick={() => (withParams ? onChange(f, varsFor(f)) : onChange(f))}>
            {f}
          </button>
        ))}
      </div>
      <details>
        <summary>What can I type?</summary>
        <p>
          Use <code>{variable}</code>, numbers, <code>pi</code>, <code>e</code>, <code>+ − * / ^</code> and brackets; <code>2{variable}</code> means 2×
          {variable}. Functions:{" "}
          <code>{FUNCTION_NAMES.filter((n) => (variable === "n" ? true : n !== "delta" && n !== "d")).join(", ")}</code>.
          {variable === "n" ? " For sequences u(0) = 1 and delta(n) is 1 at n = 0." : " u(0) = ½."} Comparisons such as <code>{variable}&lt;1</code> are 1 or 0;{" "}
          <code>pw({variable}&lt;0, 0, {variable}&lt;1, {variable}, 1)</code> picks the first value whose condition holds, else the last;{" "}
          <code>min</code> and <code>max</code> take two or more values.
          {withParams ? (
            <>
              {" "}
              Any other name, such as <code>a</code> in <code>exp(-a {variable})</code>, is a parameter with its own slider (write <code>a {variable}</code> or{" "}
              <code>a*{variable}</code>, since <code>a{variable}</code> reads as one name).
            </>
          ) : null}
          {impulses ? (
            <>
              {" "}
              <code>delta({variable}-1)</code> is an impulse of area 1 at {variable} = 1, drawn as an arrow; scale it with a number or a signal (<code>exp(-{variable})*delta({variable}-1)</code>).
            </>
          ) : variable === "n" ? null : (
            " For an impulse here use a narrow rect, e.g. rect(t/0.01)/0.01."
          )}
        </p>
      </details>
    </div>
  );
}

const PARAM_STARTERS = ["exp(-a t)*u(t)", "pw(t<0, 0, t<1, t, 1)"];
const IMPULSE_STARTERS = ["delta(t-1)", "delta(t) - exp(-t)*u(t)"];

/**
 * One signal: shape + amplitude, width, shift, reversal; or a formula the student types.
 * Optional: `params` gives a typed formula named parameters (value.vars) with a slider each;
 * `impulses` lets it hold delta(t − t₀). Views that leave them off are unchanged.
 */
export function SignalPicker({ title, value, onChange, shapes, params = false, impulses = false }) {
  const ids = shapes || [...Object.keys(SHAPES).filter((id) => !SHAPES[id].periodic), "custom"];
  const set = (patch) => onChange({ ...value, ...patch });
  const label = (id) => (id === "custom" ? CUSTOM.label : SHAPES[id].label);
  return (
    <fieldset className="ss-group">
      <legend>{title}</legend>
      <Select label="Shape" value={value.shape} options={ids.map((id) => [id, label(id)])} onChange={(shape) => set({ shape })} />
      {value.shape === "custom" ? (
        <ExprInput
          label={`Formula ${title.match(/[a-z]\(t\)/)?.[0]?.[0] || "g"}(t)`}
          value={value.expr || DEFAULT_EXPR}
          vars={params ? value.vars || {} : undefined}
          impulses={impulses}
          onChange={(expr, vars) => set(vars ? { expr, vars } : { expr })}
        />
      ) : null}
      {params && value.shape === "custom" ? <ParamSliders vars={value.vars || {}} onChange={(vars) => set({ vars })} /> : null}
      <Slider label="Amplitude A" value={value.amp} min={-3} max={3} step={0.1} onChange={(amp) => set({ amp })} />
      {value.shape === "custom" ? (
        <Slider label="Time scale w" value={value.width} min={0.2} max={4} step={0.05} positive onChange={(width) => set({ width })} />
      ) : value.shape === "exp" ? (
        // The course writes e^(−at)u(t), so the exponential is set by its decay rate a = 1/w.
        <Slider label="Decay rate a" value={1 / value.width} min={0.25} max={5} step={0.05} unit="1/s" positive onChange={(a) => set({ width: 1 / a })} />
      ) : (
        <Slider label="Width w" value={value.width} min={0.2} max={4} step={0.05} unit="s" positive onChange={(width) => set({ width })} />
      )}
      <Slider label="Shift t₀" value={value.shift} min={-3} max={3} step={0.05} unit="s" onChange={(shift) => set({ shift })} />
      <Toggle label="Time-reverse x(−t)" checked={value.reverse} onChange={(reverse) => set({ reverse })} />
    </fieldset>
  );
}

/** TeX for one library signal with its parameters, e.g. 2\,\mathrm{rect}\!\left(\frac{t-1}{0.5}\right). */
export function signalTex(v, name = "x(t)") {
  if (v.shape === "custom") {
    const g = `\\texttt{${texText(v.expr || DEFAULT_EXPR)}}`;
    const plain = v.amp === 1 && v.width === 1 && !v.shift && !v.reverse;
    if (plain) return `${name} = ${g}`;
    const a = `${v.reverse ? "-" : ""}${v.shift ? `(t ${v.shift > 0 ? "-" : "+"} ${texNum(Math.abs(v.shift))})` : "t"}`;
    const inner = v.width === 1 ? a : `\\frac{${a}}{${texNum(v.width)}}`;
    const amp = v.amp === 1 ? "" : v.amp === -1 ? "-" : `${texNum(v.amp)}\\,`;
    return `${name} = ${amp}g\\!\\left(${inner}\\right),\\quad g(t) = ${g}`;
  }
  const arg = `${v.reverse ? "-" : ""}${v.shift ? `(t ${v.shift > 0 ? "-" : "+"} ${texNum(Math.abs(v.shift))})` : "t"}`;
  const inner = v.width === 1 ? arg : `\\frac{${arg}}{${texNum(v.width)}}`;
  const amp = v.amp === 1 ? "" : v.amp === -1 ? "-" : `${texNum(v.amp)}\\,`;
  if (v.shape === "exp") {
    // e^{−a(t − t₀)} u(t − t₀), with a = 1/w as the course writes it.
    const a = 1 / v.width;
    const rate = Math.abs(a - 1) < 1e-12 ? "" : texNum(a);
    const core = v.shift ? `t ${v.shift > 0 ? "-" : "+"} ${texNum(Math.abs(v.shift))}` : "t";
    const uArg = v.reverse ? (v.shift ? `-(${core})` : "-t") : core;
    return `${name} = ${amp}e^{-${rate}${uArg === "t" ? "t" : `(${uArg})`}}\\,u\\!\\left(${uArg}\\right)`;
  }
  const fn = {
    rect: "\\mathrm{rect}",
    tri: "\\Lambda",
    gaussian: "\\mathrm{gauss}",
    exp: "e^{-(\\cdot)}u",
    sinc: "\\mathrm{sinc}",
    step: "u",
    ramp: "r",
  }[v.shape] || `\\mathrm{${v.shape}}`;
  return `${name} = ${amp}${fn}\\!\\left(${inner}\\right)`;
}

/** Plain text for \\texttt{}: escape what TeX would read as commands. */
export function texText(text) {
  return String(text).replace(/[\\{}^_%#&$~]/g, (c) =>
    ({ "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "^": "\\textasciicircum{}", _: "\\_", "%": "\\%", "#": "\\#", "&": "\\&", $: "\\$", "~": "\\textasciitilde{}" })[c],
  );
}

/**
 * Keyboard path and text readout for a plot cursor. It is a focusable slider: ←/→ move the cursor
 * by `step` (Shift: ×10), Home/End jump to the ends. The values at the cursor are shown under the
 * plot and read out by screen readers. `items`: [{ label, value, unit }].
 */
export function CursorReadout({ label, value, min, max, step, unit = "", onChange, items, symbol = "t", digits = 4 }) {
  const clamp = (v) => Math.min(max, Math.max(min, v));
  const text = items.map((it) => `${it.label} = ${fmt(it.value, digits)}${it.unit ? ` ${it.unit}` : ""}`).join(", ");
  const at = `${symbol} = ${fmt(value, digits)}${unit ? ` ${unit}` : ""}`;
  return (
    <div
      className="ss-cursor"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${at}: ${text}`}
      title="Arrow keys move the cursor (Shift: 10 steps); Home and End jump to the ends"
      onKeyDown={(e) => {
        const big = e.shiftKey ? 10 : 1;
        let next = null;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") next = value + step * big;
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = value - step * big;
        else if (e.key === "PageUp") next = value + step * 10;
        else if (e.key === "PageDown") next = value - step * 10;
        else if (e.key === "Home") next = min;
        else if (e.key === "End") next = max;
        if (next === null) return;
        e.preventDefault();
        onChange(clamp(Math.round(next / step) * step));
      }}
    >
      <span className="ss-cursor-at">{at}</span>
      {items.map((it) => (
        <span key={it.label} className="ss-cursor-item tabular-nums">
          {it.label} = <b>{fmt(it.value, digits)}</b>
          {it.unit ? ` ${it.unit}` : ""}
        </span>
      ))}
    </div>
  );
}

/** Buttons that pick one of a few options (radio group), e.g. Values / Formula. */
export function Segment({ label, value, options, onChange }) {
  return (
    <div className="ss-field">
      <span className="ss-field-head">
        <span>{label}</span>
      </span>
      <div className="ss-segment" role="radiogroup" aria-label={label}>
        {options.map(([id, text]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? "is-active" : ""} onClick={() => onChange(id)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}


/**
 * One slider per named parameter of a typed formula (vars), e.g. a in exp(-a t)*u(t).
 * The slider spans 0…5 (or ±, for a negative value) and stretches to any value typed in its box.
 */
export function ParamSliders({ vars, onChange }) {
  const names = Object.keys(vars || {});
  if (!names.length) return null;
  return (
    <div className="ss-params" role="group" aria-label="Formula parameters">
      {names.map((name) => {
        const v = vars[name];
        const span = Math.max(5, 2 * Math.abs(v));
        return (
          <Slider
            key={name}
            label={`Parameter ${name}`}
            value={v}
            min={v < 0 ? -span : 0}
            max={span}
            step={span / 500}
            onChange={(nv) => onChange({ ...vars, [name]: nv })}
          />
        );
      })}
    </div>
  );
}

/**
 * A cursor you can move with the keyboard (its slider, with a value box) or by dragging the plots it
 * marks, and the values the plots take there, read aloud as they change. CursorReadout (above) is
 * the compact form: the readout itself is the focusable slider.
 * readings: [{ label, value, unit?, text? }].
 */
export function CursorSlider({ label, value, min, max, step, unit, onChange, readings }) {
  return (
    <div className="ss-cursor">
      <Slider label={label} value={value} min={min} max={max} lo={min} hi={max} step={step} unit={unit} onChange={onChange} />
      <p className="ss-cursor-values tabular-nums" aria-live="polite">
        {readings.map((r) => (
          <span key={r.label}>
            {r.label} = <b>{r.text ?? fmt(r.unit === "dB" && Math.abs(r.value) < 1e-6 ? 0 : r.value, 4)}</b>
            {r.unit ? ` ${r.unit}` : ""}
          </span>
        ))}
      </p>
    </div>
  );
}
