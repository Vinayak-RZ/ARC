import { useEffect, useMemo, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value, useAnswer } from "../bench/Bench.jsx";
import { brief } from "../bench/fields.js";
import { SAYS, TOPOLOGIES, indexAt, roughFor, stateOf, traces } from "./model.js";
import "../../explore/kit/explore.css";
import "./converter.css";

const field = (key, name, unit, min, max, step, start, factor = 1) => ({ key, name, unit, min, max, step, start, factor });
const FIELDS = [
  field("duty", "Duty: share of each period the switch is closed", "%", 5, 95, 1, 40, 0.01),
  field("vin", "Supply", "V", 3, 48, 1, 12),
  field("r_ohm", "Load resistance", "Ω", 1, 200, "log", 10),
  field("l_h", "Inductance", "µH", 5, 1000, "log", 100, 1e-6),
  field("c_f", "Capacitance", "µF", 5, 1000, "log", 100, 1e-6),
  field("fs_hz", "Switching frequency", "kHz", 5, 200, "log", 50, 1000),
];
export const START = Object.fromEntries(FIELDS.map((f) => [f.key, f.start]));

/* Where everything sits: the top rail at y 60, the return at y 230. */
const LOOPS = {
  buck: { on: "M60 60H500V230H60Z", off: "M230 60H500V230H230Z", idle: "M420 60H500V230H420Z" },
  boost: { on: "M60 60H230V230H60Z M420 60H500V230H420Z", off: "M60 60H500V230H60Z", idle: "M420 60H500V230H420Z" },
  // The buck-boost output is negative, so its load current runs upwards in every state.
  "buck-boost": { on: "M60 60H230V230H60Z M420 60V230H500V60Z", off: "M230 60V230H500V60Z", idle: "M420 60V230H500V60Z" },
};

/** A part drawn along a wire: centred on (x, y), lying flat or standing. */
function Part({ kind, x, y, upright, lit, flip, closed, name, value }) {
  const turn = `translate(${x} ${y})${upright ? " rotate(90)" : ""}`;
  return (
    <g>
      <g transform={turn}>
        <rect className="cp-gap" x="-34" y="-16" width="68" height="32" />
        {kind === "switch" ? (
          <><circle className="cp-dot" cx="-26" r="4" /><circle className="cp-dot" cx="26" r="4" /><path className={`cp-wire${lit ? " is-live" : ""}`} d={closed ? "M-26 0H26" : "M-26 0L20 -22"} /></>
        ) : kind === "diode" ? (
          <g transform={flip ? "scale(-1 1)" : undefined}><path className="cp-wire" d="M-34 0H34" /><path className={`cp-diode${lit ? " is-live" : ""}`} d="M-14 -14L12 0L-14 14Z" /><path className="cp-wire" d="M12 -14V14" /></g>
        ) : kind === "coil" ? (
          <path className={`cp-wire${lit ? " is-live" : ""}`} d="M-34 0H-28a7 9 0 0 1 14 0a7 9 0 0 1 14 0a7 9 0 0 1 14 0a7 9 0 0 1 14 0H34" />
        ) : kind === "cap" ? (
          <path className="cp-wire" d="M-34 0H-6M-6 -18V18M6 -18V18M6 0H34" />
        ) : (
          <><path className="cp-wire" d="M-34 0H-26M26 0H34" /><rect className="cp-box" x="-26" y="-11" width="52" height="22" rx="3" /></>
        )}
      </g>
      <text className="cp-name" x={upright ? x + 22 : x} y={upright ? y - 4 : y - 26} textAnchor={upright ? "start" : "middle"}>{name}</text>
      {value ? <text className="cp-value" x={upright ? x + 22 : x} y={upright ? y + 14 : y + 34} textAnchor={upright ? "start" : "middle"}>{value}</text> : null}
    </g>
  );
}

function Circuit({ topology, state, current, peak, p }) {
  const on = state === "on", off = state === "off";
  // Thicker, faster dots for more current.
  const strength = peak > 0 ? current / peak : 0;
  const sw = { kind: "switch", closed: on, lit: on, name: "Switch", value: on ? "closed" : "open" };
  const d = { kind: "diode", lit: off, name: "Diode" };
  const l = { kind: "coil", lit: on || off, name: "L", value: brief(p.l_h, "H") };
  return (
    <svg className="cp-circuit" viewBox="-34 20 624 232" role="img" aria-label={`${topology} converter, ${state === "on" ? "switch closed" : state === "off" ? "diode conducting" : "both off"}`}>
      <path className="cp-wire" d="M60 60H500M60 230H500M60 60V230M230 60V230M420 60V230M500 60V230" />
      <path className="cp-flow" d={LOOPS[topology][state]} style={{ strokeWidth: 4 + 4 * strength, animationDuration: `${1.6 - 1.2 * strength}s` }} />
      {topology === "buck" ? (<>
        <Part {...sw} x={150} y={60} />
        <Part {...d} x={230} y={145} upright flip />
        <Part {...l} x={325} y={60} />
      </>) : topology === "boost" ? (<>
        <path className="cp-gap-v" d="M230 110V180" />
        <Part {...l} x={145} y={60} />
        <Part {...sw} x={230} y={145} upright />
        <Part {...d} x={325} y={60} />
      </>) : (<>
        <Part {...sw} x={145} y={60} />
        <Part {...l} x={230} y={145} upright />
        <Part {...d} x={325} y={60} flip />
      </>)}
      <circle className="cp-source" cx="60" cy="145" r="24" /><text className="cp-sign" x="60" y="141" textAnchor="middle">+</text><text className="cp-sign" x="60" y="160" textAnchor="middle">−</text>
      <text className="cp-name" x="28" y="150" textAnchor="end">{brief(p.vin, "V")}</text>
      <Part kind="cap" x={420} y={145} upright name="C" />
      <Part kind="load" x={500} y={145} upright name="Load" value={brief(p.r_ohm, "Ω")} />
    </svg>
  );
}

/** One trace with the cursor on it. Press or drag anywhere on it to move through time. */
function Wave({ name, unit, y, at, onAt, steps }) {
  const hi = Math.max(0, ...y), lo = Math.min(0, ...y);
  const range = hi - lo || 1;
  const py = (v) => 66 - ((v - lo) / range) * 60;
  const d = y.map((v, i) => `${i ? "L" : "M"}${((i / (y.length - 1)) * 500).toFixed(1)} ${py(v).toFixed(1)}`).join("");
  const now = y[indexAt({ t: y }, at)];
  const move = (e) => {
    if (e.type === "pointermove" && !e.buttons) return;
    const box = e.currentTarget.getBoundingClientRect();
    onAt(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
  };
  return (
    <figure className="cp-wave">
      <figcaption><span>{name}</span><b>{steps ? steps[now > 0.5 ? 1 : 0] : brief(now, unit)}</b></figcaption>
      <svg viewBox="0 0 500 72" preserveAspectRatio="none" role="img" aria-label={`${name}, from ${brief(lo, unit)} to ${brief(hi, unit)}`} onPointerDown={move} onPointerMove={move}>
        <path className="cp-zero" d={`M0 ${py(0)}H500`} />
        <path className="cp-trace" d={d} />
        <path className="cp-cursor" d={`M${at * 500} 0V72`} />
      </svg>
    </figure>
  );
}

/** The values live in the parent, so they are still there after a look at Circuit. */
export function ConverterPlay({ topology, onTopology, values, setValues, modes }) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const body = useMemo(() => JSON.stringify({ topology, ...Object.fromEntries(FIELDS.map((f) => [f.key, Number((values[f.key] * f.factor).toPrecision(12))])), skip_svg: true }), [topology, values]);
  const { answer, problem } = useAnswer("dcdc", topology, body);

  // Two switching periods take eight seconds on screen.
  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const step = (now - last) / 8000;
      if (now - last > 30) { last = now; setAt((a) => (a + step) % 1); }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing]);

  const now = answer?.kindId === topology ? answer : null;
  const traced = now ? traces(now.out) : null;
  const i = traced ? indexAt(traced, at) : 0;
  const state = traced ? stateOf(traced.gate[i], traced.diode[i]) : "idle";
  const scrub = (v) => { setPlaying(false); setAt(v); };
  const control = (f) => <Value key={f.key} f={f} value={values[f.key]} onChange={(v) => setValues((all) => ({ ...all, [f.key]: v }))} />;

  return (
    <div className="cp">
      <StudioStage subject="pe" title="DC–DC converters">
        {modes}
        <div className="cp-chips" role="group" aria-label="Topology">
          {TOPOLOGIES.map(([id, name]) => <button key={id} type="button" className={id === topology ? "chip is-pressed" : "chip"} aria-pressed={id === topology} onClick={() => onTopology(id)}>{name}</button>)}
        </div>
        {now ? (
          <dl className="cp-read">
            <div className="cp-big"><dt>Output</dt><dd>{brief(now.out.vo_v, "V")}</dd></div>
            <div><dt>Current ripple</dt><dd>{brief(now.out.delta_il_a, "A")}</dd></div>
            <div><dt>Voltage ripple</dt><dd>{brief(now.out.delta_vo_v, "V")}</dd></div>
            <div><dt>Inductor current</dt><dd>{now.out.ccm ? "Never stops" : "Stops each period"}</dd></div>
          </dl>
        ) : null}
      </StudioStage>
      <div className="cp-work">
        <section className="cp-side" aria-label="Values">
          {FIELDS.map(control)}
          <button type="button" className="rv-link cp-reset" onClick={() => setValues(START)}>Back to the starting values</button>
        </section>
        <section className={`cp-main${problem ? " is-stale" : ""}`} aria-label="Converter">
          {problem ? <p className="bn-problem" role="alert">{problem}</p> : null}
          {traced ? (
            <>
              {roughFor(now.out) ? <p className="cp-rough" role="status">The capacitor is too small for these formulas, so the output and ripple shown are only rough.</p> : null}
              <div className="cp-bar">
                <button type="button" className="chip" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>{playing ? "Pause" : "Play"}</button>
                <input type="range" aria-label="Moment in time" min="0" max="1000" value={Math.round(at * 1000)} onChange={(e) => scrub(Number(e.target.value) / 1000)} />
                <span>{brief(traced.t[i], "")} µs</span>
              </div>
              <p className="cp-say" aria-live={playing ? "off" : "polite"}>{SAYS[topology][state]}</p>
              <Circuit topology={topology} state={state} current={Math.abs(traced.il[i])} peak={Math.max(...traced.il.map(Math.abs))} p={now.p} />
              <Wave name="Switch" unit="" y={traced.gate} at={at} onAt={scrub} steps={["open", "closed"]} />
              <Wave name="Inductor voltage" unit="V" y={traced.vl} at={at} onAt={scrub} />
              <Wave name="Inductor current" unit="A" y={traced.il} at={at} onAt={scrub} />
              <p className="cp-foot">Ideal switch and diode. Two switching periods, slowed down. Worked out from the converter formulas, not checked a second way.</p>
            </>
          ) : problem ? null : <div className="rv-loading" aria-busy="true" />}
        </section>
      </div>
    </div>
  );
}
