import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { SHAPES } from "../../studio-engine/signals/library.js";
import { fmt } from "./Plot.jsx";

/** True while the studio's Start/Stop clock runs. */
export const ClockContext = createContext(false);

/** While the studio clock runs, call step(dt) every animation frame, dt in seconds. */
export function useAnimate(step) {
  const running = useContext(ClockContext);
  const ref = useRef(step);
  ref.current = step;
  useEffect(() => {
    if (!running) return undefined;
    let raf = 0;
    let last;
    const tick = (now) => {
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
  return (
    <dl className="ss-readouts" aria-live="polite">
      {readouts.map((r) => {
        const c = r.solver ? checks[r.id] : { status: "unchecked", reason: r.reason };
        const pending = r.solver && !c;
        const verified = c?.status === "verified";
        return (
          <div key={r.id} className="ss-readout">
            <dt>{r.label}</dt>
            <dd className="tabular-nums">
              {typeof r.value === "boolean" ? (r.value ? "yes" : "no") : r.text ?? fmt(r.value, 4)}
              {r.unit ? <span className="ss-unit"> {r.unit}</span> : null}
            </dd>
            <span
              className={`ss-chip ${pending ? "is-pending" : verified ? "is-verified" : "is-unchecked"}`}
              title={pending ? "Checking…" : verified ? `Matches ${c.solver}` : c?.reason || "Not checked by a solver"}
            >
              {pending ? "checking" : verified ? "Verified" : "unchecked"}
            </span>
          </div>
        );
      })}
    </dl>
  );
}

/** Frame of every view: formula band and plots in the middle, controls on the right, numbers in the dock. */
export function ViewLayout({ formula, children, inspector, readouts, note }) {
  return (
    <div className="ss-body">
      <section className="ss-stage" aria-label="Plots">
        {formula ? <div className="ss-formula">{formula}</div> : null}
        {note ? <p className="ss-note">{note}</p> : null}
        <div className="ss-plots">{children}</div>
      </section>
      <aside className="ss-inspector" aria-label="Parameters">
        {inspector}
      </aside>
      <footer className="ss-dock">
        <Readouts readouts={readouts} />
      </footer>
    </div>
  );
}

/** Labelled range slider with the value beside it. */
export function Slider({ label, value, min, max, step = 0.01, unit, onChange, disabled }) {
  return (
    <label className="ss-field">
      <span className="ss-field-head">
        <span>{label}</span>
        <output className="tabular-nums">
          {fmt(value)}
          {unit ? ` ${unit}` : ""}
        </output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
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

/** One signal: shape + amplitude, width, shift, reversal. */
export function SignalPicker({ title, value, onChange, shapes }) {
  const ids = shapes || Object.keys(SHAPES).filter((id) => !SHAPES[id].periodic);
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <fieldset className="ss-group">
      <legend>{title}</legend>
      <Select label="Shape" value={value.shape} options={ids.map((id) => [id, SHAPES[id].label])} onChange={(shape) => set({ shape })} />
      <Slider label="Amplitude A" value={value.amp} min={-3} max={3} step={0.1} onChange={(amp) => set({ amp })} />
      <Slider label="Width w" value={value.width} min={0.2} max={4} step={0.05} unit="s" onChange={(width) => set({ width })} />
      <Slider label="Shift t₀" value={value.shift} min={-3} max={3} step={0.05} unit="s" onChange={(shift) => set({ shift })} />
      <Toggle label="Time-reverse x(−t)" checked={value.reverse} onChange={(reverse) => set({ reverse })} />
    </fieldset>
  );
}

/** TeX for one library signal with its parameters, e.g. 2\,\mathrm{rect}\!\left(\frac{t-1}{0.5}\right). */
export function signalTex(v, name = "x(t)") {
  const arg = `${v.reverse ? "-" : ""}${v.shift ? `(t ${v.shift > 0 ? "-" : "+"} ${texNum(Math.abs(v.shift))})` : "t"}`;
  const inner = v.width === 1 ? arg : `\\frac{${arg}}{${texNum(v.width)}}`;
  const amp = v.amp === 1 ? "" : v.amp === -1 ? "-" : `${texNum(v.amp)}\\,`;
  if (v.shape === "exp") return `${name} = ${amp}e^{-${v.width === 1 ? (arg === "t" ? "t" : `(${arg})`) : `\\left(${inner}\\right)`}}\\,u\\!\\left(${inner}\\right)`;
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
