import { useEffect, useMemo, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value } from "../bench/Bench.jsx";
import { brief } from "../bench/fields.js";
import { Chart, Line } from "./Scene.jsx";
import { MISSIONS, solve } from "./sim.js";
import "../../explore/kit/explore.css";
import "../converter/converter.css";
import "./lines.css";

const field = (key, name, unit, min, max, step) => ({ key, name, unit, min, max, step });
const LOAD = [field("r", "Load resistance", "Ω", 0, 500, 1), field("x", "Load reactance", "Ω", -300, 300, 1), field("z0", "Impedance of the line", "Ω", 25, 300, 1)];
const STUB = [field("at", "Stub distance from the load", "λ", 0, 0.5, 0.005), field("length", "Stub length", "λ", 0.01, 0.49, 0.005)];

export const START = { r: 150, x: 0, z0: 50, stub: false, at: 0.1, length: 0.1 };
const pct = (v) => `${Math.round(100 * v)}%`;

/** The values live in the parent, so they are still there after a look at the chart study. */
export function LinesPlay({ values, setValues, modes }) {
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [parts, setParts] = useState(false);
  const [game, setGame] = useState("");
  const [won, setWon] = useState({});
  const s = useMemo(() => solve(values), [values]);
  const phase = useClock(playing);

  const mission = MISSIONS.find((m) => m.id === game);
  useEffect(() => { if (mission && !won[mission.id] && mission.check(values, s)) setWon((w) => ({ ...w, [mission.id]: true })); }, [values, game]);

  const set = (key, v) => setValues((all) => ({ ...all, [key]: v }));
  const play = (m) => {
    setGame(m?.id || "");
    if (!m) return;
    setWon((w) => ({ ...w, [m.id]: false }));
    setValues({ ...START, stub: m.stub, ...m.start });
  };
  const knob = (f) => <div key={f.key} className="cp-knob"><Value f={f} value={values[f.key]} onChange={(v) => set(f.key, v)} /></div>;

  return (
    <div className="cp ln">
      <StudioStage subject="measure" title="Transmission lines">
        {modes}
      </StudioStage>
      <div className="cp-bench" data-subject="measure">
        <div className="cp-games" role="group" aria-label="Games">
          <span>A wave runs to the load, and what the load cannot take comes back. Try a game:</span>
          {MISSIONS.map((m) => <button key={m.id} type="button" className={game === m.id ? "is-on" : undefined} aria-pressed={game === m.id} onClick={() => play(game === m.id ? null : m)}>{won[m.id] ? "★ " : ""}{m.name}</button>)}
        </div>
        {mission ? <p className={`cp-mission${won[mission.id] ? " is-won" : ""}`} role="status">{won[mission.id] ? `★ Done: ${mission.name.toLowerCase()}.` : mission.brief}</p> : null}
        <div className="cp-top">
          <div className="cp-left">
            <Line p={values} s={s} phase={phase} parts={parts} />
          </div>
          <div className="cp-meter">
            <Chart load={s.load} seen={s.seen} stub={values.stub} />
            <dl className="cp-read">
              <div className="cp-big"><dt>Voltage sent back</dt><dd>{pct(s.back)}</dd></div>
              <div><dt>Power through</dt><dd>{pct(s.power)}</dd></div>
              <div><dt>Standing wave ratio</dt><dd>{s.vswr < 100 ? s.vswr.toFixed(2) : "∞"}</dd></div>
            </dl>
          </div>
        </div>
        <div className="cp-actions">
          <button type="button" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>{playing ? "❚❚ Pause" : "▶ Run"}</button>
          <button type="button" aria-pressed={parts} className={parts ? "is-on" : undefined} onClick={() => setParts((v) => !v)}>Show the two waves</button>
          <button type="button" aria-pressed={values.stub} className={values.stub ? "is-on" : undefined} onClick={() => set("stub", !values.stub)}>Add a stub</button>
        </div>
      </div>
      <div className="cp-sheet">
        {values.stub ? <section className="cp-knobs" aria-label="Stub">{STUB.map(knob)}</section> : null}
        <section className="cp-knobs" aria-label="Values">{LOAD.map(knob)}</section>
        <p className="cp-foot">A lossless line at one frequency. λ is one wavelength. The shaded band is how far the voltage swings at each place. <button type="button" className="rv-link" onClick={() => { play(null); setValues(START); }}>Back to the starting values</button></p>
      </div>
    </div>
  );
}

/** The phase of the source, about one cycle every two seconds. */
function useClock(playing) {
  const [phase, setPhase] = useState(0.6);
  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const wall = Math.min(0.1, (t - last) / 1000);
      if (wall >= 0.032) {
        last = t;
        setPhase((v) => (v + wall * Math.PI) % (2 * Math.PI));
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing]);
  return phase;
}
