import { useEffect, useMemo, useRef, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value } from "../bench/Bench.jsx";
import { brief } from "../bench/fields.js";
import { Gauge, niceTop } from "../converter/Scene.jsx";
import { Scene, Wave } from "./Scene.jsx";
import { MISSIONS, STEPS, TOPOLOGIES, formula, solve } from "./sim.js";
import "../../explore/kit/explore.css";
import "../converter/converter.css";
import "./rectify.css";

const field = (key, name, unit, min, max, step, start, factor = 1) => ({ key, name, unit, min, max, step, start, factor });
const ALPHA = field("alpha", "Firing angle", "°", 0, 150, 1, 0);
const VRMS = field("vrms", "Supply, rms", "V", 50, 415, 5, 230);
const R = field("r", "Load resistance", "Ω", 5, 500, "log", 100);
const C = field("c", "Capacitance", "µF", 10, 2200, "log", 100, 1e-6);
const L = field("l", "Inductance", "mH", 10, 2000, "log", 300, 1e-3);

export const START = { topology: "bridge", filter: "none", alpha: 0, vrms: 230, r: 100, c: 100, l: 300 };
const FILTERS = [["none", "Nothing"], ["cap", "Capacitor"], ["coil", "Coil"]];
const n3 = (v) => Number(v.toPrecision(3));

/** The values live in the parent, so they are still there after a look at Circuit. */
export function RectifyPlay({ values, setValues, modes }) {
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [slow, setSlow] = useState(false);
  const [game, setGame] = useState("");
  const [won, setWon] = useState({});
  const p = useMemo(() => ({ topology: values.topology, filter: values.filter, alpha: values.alpha, vrms: values.vrms, r: values.r, c: values.c * C.factor, l: values.l * L.factor, f: 50 }), [values]);
  const out = useMemo(() => solve(p), [p]);
  const [at, flow] = useClock(playing, slow, out);

  const mission = MISSIONS.find((m) => m.id === game);
  useEffect(() => { if (mission && !won[mission.id] && mission.check(p, out)) setWon((w) => ({ ...w, [mission.id]: true })); }, [out, game]);

  const set = (key, v) => setValues((all) => ({ ...all, [key]: v }));
  const play = (m) => {
    setGame(m?.id || "");
    if (!m) return;
    setWon((w) => ({ ...w, [m.id]: false }));
    setValues(START);
  };

  const t = TOPOLOGIES[values.topology];
  const peak = Math.SQRT2 * values.vrms;
  const sample = out.samples[Math.floor(at % STEPS)];
  const plain = values.filter === "none";
  const ideal = plain ? formula(p) : null;
  const knob = (f) => <div key={f.key} className="cp-knob"><Value f={f} value={values[f.key]} onChange={(v) => set(f.key, v)} /></div>;
  const chips = (list, key, label) => (
    <div className="cp-chips" role="group" aria-label={label}>
      {list.map(([id, name]) => <button key={id} type="button" className={values[key] === id ? "chip is-pressed" : "chip"} aria-pressed={values[key] === id} onClick={() => set(key, id)}>{name}</button>)}
    </div>
  );

  return (
    <div className="cp rc">
      <StudioStage subject="pe" title="Rectifiers">
        {modes}
        {chips(Object.entries(TOPOLOGIES).map(([id, x]) => [id, x.name]), "topology", "Topology")}
      </StudioStage>
      <div className="cp-bench" data-subject="pe">
        <div className="cp-games" role="group" aria-label="Games">
          <span>Turn AC into DC. Try a game:</span>
          {MISSIONS.map((m) => <button key={m.id} type="button" className={game === m.id ? "is-on" : undefined} aria-pressed={game === m.id} onClick={() => play(game === m.id ? null : m)}>{won[m.id] ? "★ " : ""}{m.name}</button>)}
        </div>
        {mission ? <p className={`cp-mission${won[mission.id] ? " is-won" : ""}`} role="status">{won[mission.id] ? `★ Done: ${mission.name.toLowerCase()}.` : mission.brief}</p> : null}
        <div className="cp-top">
          <div className="cp-left">
            <Scene p={p} sample={sample} flow={flow} />
            {knob(ALPHA)}
          </div>
          <div className="cp-meter">
            <Gauge v={Math.max(0, out.mean)} top={niceTop(peak * (t.three && t.bridge ? 1.05 : 1))} target={mission?.target} tol={0.03} />
            <dl className="cp-read">
              <div className="cp-big"><dt>Average output</dt><dd>{brief(n3(out.mean), "V")}</dd></div>
              <div><dt>Ripple</dt><dd>{brief(Number(out.ripple.toPrecision(2)), "V")}</dd></div>
              <div><dt>Load current</dt><dd>{brief(n3(out.current), "A")}</dd></div>
            </dl>
            <p className="cp-check">{ideal !== null ? `Formula: ${brief(n3(ideal), "V")}${Math.abs(out.mean - ideal) <= 0.01 * ideal + 0.5 ? " ✓ the circuit agrees" : ""}` : values.filter === "coil" ? (out.stops ? "The current stops in every pulse." : "The coil keeps the average and evens out what reaches the lamp.") : ""}</p>
          </div>
        </div>
        <div className="cp-actions">
          <button type="button" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>{playing ? "❚❚ Pause" : "▶ Run"}</button>
          <button type="button" aria-pressed={slow} className={slow ? "is-on" : undefined} onClick={() => setSlow((v) => !v)}>Slow motion</button>
          <span>Smooth it with</span>
          {chips(FILTERS, "filter", "Smoothing")}
        </div>
      </div>
      <div className="cp-sheet">
        <Wave p={p} out={out} at={at} />
        <section className="cp-knobs" aria-label="Values">
          {[{ ...VRMS, name: t.three ? "Supply, line to line, rms" : "Supply, rms" }, R, values.filter === "cap" ? C : values.filter === "coil" ? L : null].filter(Boolean).map(knob)}
        </section>
        <p className="cp-foot">Ideal devices at 50 Hz, shown about 200 times slower than life. <button type="button" className="rv-link" onClick={() => { play(null); setValues(START); }}>Back to the starting values</button></p>
      </div>
    </div>
  );
}

/** Where in the cycle the picture is, and how far the current dots have travelled. Runs over two cycles. */
function useClock(playing, slow, out) {
  const now = useRef(out);
  now.current = out;
  const [clock, setClock] = useState([STEPS / 4, 0]);
  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const wall = Math.min(0.1, (t - last) / 1000);
      if (wall >= 0.032) {
        last = t;
        setClock(([at, flow]) => {
          const s = now.current.samples[Math.floor(at % STEPS)];
          return [(at + (wall * STEPS) / (slow ? 16 : 4)) % (2 * STEPS), flow + wall * (s.on ? 30 + 90 * Math.min(1, s.source / (now.current.current || 1)) : s.io ? 30 : 0)];
        });
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, slow]);
  return clock;
}
