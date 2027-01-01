import { useEffect, useMemo, useRef, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value } from "../bench/Bench.jsx";
import { brief } from "../bench/fields.js";
import { Gauge, Scene, Scope, niceTop } from "./Scene.jsx";
import { MISSIONS, formula, pulseFormula, met } from "./sim.js";
import { useBench } from "./useBench.js";
import "../../explore/kit/explore.css";
import "./converter.css";

export const TOPOLOGIES = [["buck", "Buck"], ["boost", "Boost"], ["buck-boost", "Buck-boost"]];
const SAYS = {
  buck: "Steps the voltage down.",
  boost: "Steps the voltage up.",
  "buck-boost": "Steps up or down, and turns the sign over.",
};

const field = (key, name, unit, min, max, step, start, factor = 1) => ({ key, name, unit, min, max, step, start, factor });
const FIELDS = [
  field("duty", "Duty", "%", 5, 90, 1, 40, 0.01),
  field("vin", "Supply", "V", 3, 48, 1, 12),
  field("r_ohm", "Load resistance", "Ω", 1, 200, "log", 10),
  field("l_h", "Inductance", "µH", 5, 1000, "log", 100, 1e-6),
  field("c_f", "Capacitance", "µF", 5, 1000, "log", 100, 1e-6),
  field("fs_hz", "Switching frequency", "kHz", 5, 200, "log", 50, 1000),
];
export const START = Object.fromEntries(FIELDS.map((f) => [f.key, f.start]));

/** The values live in the parent, so they are still there after a look at Circuit. */
export function ConverterPlay({ topology, onTopology, values, setValues, modes }) {
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [slow, setSlow] = useState(false);
  const [heavy, setHeavy] = useState(false);
  const [auto, setAuto] = useState(null);
  const [game, setGame] = useState("");
  const [won, setWon] = useState({});
  const si = useMemo(() => Object.fromEntries(FIELDS.map((f) => [f.key, Number((values[f.key] * f.factor).toPrecision(12))])), [values]);
  const p = { topology, vin: si.vin, l: si.l_h, c: si.c_f, fs: si.fs_hz, r: heavy ? si.r_ohm / 2 : si.r_ohm };
  const [frame, powerUp, skip] = useBench({ p, duty: si.duty, auto, slow, playing });

  const mission = MISSIONS.find((m) => m.id === game && m.topology === topology);
  const reading = frame?.reading;
  // A game is won by staying on the target, not by swinging through it.
  const steady = useRef(0);
  useEffect(() => {
    steady.current = mission && reading && met(mission, topology, reading) ? steady.current + 1 : 0;
    if (mission && !won[mission.id] && steady.current >= (playing ? 24 : 1)) setWon((w) => ({ ...w, [mission.id]: true }));
  }, [frame]);

  const set = (key, v) => setValues((all) => ({ ...all, [key]: v }));
  const play = (m) => {
    setGame(m?.id || ""); setAuto(null); setHeavy(false);
    if (!m) return;
    setWon((w) => ({ ...w, [m.id]: false }));
    onTopology(m.topology);
    setValues({ ...START, duty: 20 });
  };
  const pickTopology = (id) => { setGame(""); setAuto(null); onTopology(id); };

  const target = mission?.target ?? auto ?? undefined;
  const sign = topology === "buck-boost" ? -1 : 1;
  const top = niceTop(Math.max(si.vin * (topology === "buck" ? 1.1 : 2.2), (target || 0) * 1.4, (reading?.v || 0) * 1.15));
  const ideal = reading ? (reading.stops ? pulseFormula : formula)(p, frame.duty) : null;
  const vTop = frame ? niceTop(Math.max(...frame.slots.map((s) => s.v[1]), target || 0) * 1.05) : 10;
  const iTop = frame ? Math.max(...frame.slots.map((s) => s.i[1]), 0.1) * 1.15 : 1;
  const shown = auto === null ? values : { ...values, duty: Math.round((frame?.duty ?? si.duty) * 100) };

  const knob = (f) => (
    <fieldset key={f.key} className="cp-knob" disabled={f.key === "duty" && auto !== null}>
      <Value f={f} value={shown[f.key]} onChange={(v) => set(f.key, v)} />
    </fieldset>
  );

  // What still stands between the player and the star.
  const need = (m) => {
    if (topology !== m.topology) return "";
    if (Math.abs(reading.v / m.target - 1) > m.tol) return ` Now ${brief(Number((sign * reading.v).toPrecision(3)), "V")}.`;
    if (reading.ripple / m.target > m.ripple) return ` The voltage is right, but the ripple is ${brief(Number(reading.ripple.toPrecision(2)), "V")}; it must be under ${brief(Number((m.target * m.ripple).toPrecision(2)), "V")}.`;
    return " Hold it there.";
  };

  return (
    <div className="cp">
      <StudioStage subject="pe" title="DC–DC converters">
        {modes}
        <div className="cp-chips" role="group" aria-label="Topology">
          {TOPOLOGIES.map(([id, name]) => <button key={id} type="button" className={id === topology ? "chip is-pressed" : "chip"} aria-pressed={id === topology} onClick={() => pickTopology(id)}>{name}</button>)}
        </div>
      </StudioStage>
      <div className="cp-bench" data-subject="pe">
        <div className="cp-games" role="group" aria-label="Games">
          <span>{SAYS[topology]} Try a game:</span>
          {MISSIONS.map((m) => <button key={m.id} type="button" className={game === m.id ? "is-on" : undefined} aria-pressed={game === m.id} onClick={() => play(game === m.id ? null : m)}>{won[m.id] ? "★ " : ""}{m.name}</button>)}
        </div>
        {mission ? <p className={`cp-mission${won[mission.id] ? " is-won" : ""}`} role="status">{won[mission.id] ? `★ Done. ${brief(mission.target * sign, "V")}, steady. ` : `${mission.brief} Keep the ripple under ${mission.ripple * 100}%.${reading ? need(mission) : ""}`}</p> : null}
        {frame ? (
          <>
            <div className="cp-top">
              <div className="cp-left">
                <Scene topology={topology} frame={frame} p={p} blend={!slow} />
                {knob(FIELDS[0])}
              </div>
              <div className="cp-meter">
                <Gauge v={reading.v} top={top} target={target} negative={sign < 0} />
                <dl className="cp-read">
                  <div className="cp-big"><dt>Output</dt><dd>{brief(Number((sign * reading.v).toPrecision(3)), "V")}</dd></div>
                  <div><dt>Ripple</dt><dd>{brief(Number(reading.ripple.toPrecision(2)), "V")}</dd></div>
                  <div><dt>Coil current</dt><dd>{reading.stops ? "stops each period" : "never stops"}</dd></div>
                </dl>
                {frame.still && playing ? <p className="cp-check">Still settling. <button type="button" className="rv-link" onClick={skip}>Skip ahead</button></p> : null}
                <p className="cp-check">{ideal ? `${reading.stops ? "Formula for a current that stops" : "Formula"}: ${brief(Number((sign * ideal).toPrecision(3)), "V")}${Math.abs(reading.v / ideal - 1) < 0.02 ? " ✓ the circuit agrees" : " (still moving, or the ripple is too large for it)"}` : ""}</p>
              </div>
            </div>
            <div className="cp-actions">
              <button type="button" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>{playing ? "❚❚ Pause" : "▶ Run"}</button>
              <button type="button" onClick={() => { setSlow(false); setPlaying(true); powerUp(); }}>Power up from zero</button>
              <button type="button" aria-pressed={slow} className={slow ? "is-on" : undefined} onClick={() => setSlow((v) => !v)}>Slow motion</button>
              <button type="button" aria-pressed={heavy} className={heavy ? "is-on" : undefined} onClick={() => setHeavy((v) => !v)}>Add a second lamp</button>
              <button type="button" disabled={Boolean(mission && !won[mission.id])} aria-pressed={auto !== null} className={auto !== null ? "is-on" : undefined} onClick={() => { setAuto(auto === null ? mission?.target ?? Number(reading.v.toPrecision(3)) : null); if (auto !== null) set("duty", Math.min(90, Math.max(5, Math.round(frame.duty * 100)))); }}>{auto === null ? "Hold the output" : `Holding ${brief(sign * auto, "V")}`}</button>
            </div>
          </>
        ) : <div className="rv-loading" aria-busy="true" />}
      </div>
      <div className="cp-sheet">
        {frame ? (
          <>
            <Scope name="Output voltage" value={brief(Number((sign * reading.v).toPrecision(3)), "V")} slots={frame.slots} pick={(s) => s.v} lo={0} hi={vTop} target={target} tone="v" />
            <Scope name="Coil current" value={brief(Number(reading.i.toPrecision(3)), "A")} slots={frame.slots} pick={(s) => s.i} lo={0} hi={iTop} tone="i" />
            <p className="cp-time">The screen shows {slow ? `${brief(frame.window * 1e6, "")} µs, three switching periods` : `${brief(frame.window * 1e3, "")} ms`}</p>
          </>
        ) : null}
        <section className="cp-knobs" aria-label="Values">
          {FIELDS.slice(1).map(knob)}
        </section>
        <p className="cp-foot">Ideal switch and diode, followed step by step in your browser. <button type="button" className="rv-link" onClick={() => { play(null); setValues(START); }}>Back to the starting values</button></p>
      </div>
    </div>
  );
}
