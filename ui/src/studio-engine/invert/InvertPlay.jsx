import { useEffect, useMemo, useRef, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value } from "../bench/Bench.jsx";
import { brief } from "../bench/fields.js";
import { Gauge, niceTop } from "../converter/Scene.jsx";
import { Scene, Spectrum, Wave } from "./Scene.jsx";
import { MISSIONS, SAMPLES, solve } from "./sim.js";
import { player } from "./sound.js";
import "../../explore/kit/explore.css";
import "../converter/converter.css";
import "../rectify/rectify.css";
import "./invert.css";

const field = (key, name, unit, min, max, step, factor = 1) => ({ key, name, unit, min, max, step, factor });
const WIDTH = field("width", "Pulse width", "°", 20, 180, 1);
const MA = field("ma", "Modulation index", "", 0.05, 1, 0.005);
const MF = field("mf", "Pulses per cycle", "", 5, 99, 2);
const VDC = field("vdc", "Battery", "V", 50, 600, 10);
const F = field("f", "Output frequency", "Hz", 20, 200, 1);
const R = field("r", "Load resistance", "Ω", 2, 200, "log");
const L = field("l", "Load inductance", "mH", 1, 500, "log", 1e-3);

export const START = { kind: "square", vdc: 400, f: 50, width: 120, ma: 0.8, mf: 21, r: 20, l: 20 };
const KINDS = [["square", "Square"], ["step", "Stepped"], ["pwm", "PWM"]];
const SAYS = { square: "Flip the battery every half cycle.", step: "Add a rest at zero between the flips.", pwm: "Switch fast, and let the pulse widths draw a sine." };
const n3 = (v) => Number(v.toPrecision(3));
const pct = (v) => `${(100 * v).toFixed(v < 0.1 ? 1 : 0)}%`;

/** The values live in the parent, so they are still there after a look at Circuit. */
export function InvertPlay({ values, setValues, modes }) {
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [slow, setSlow] = useState(false);
  const [hear, setHear] = useState(false);
  const [game, setGame] = useState("");
  const [won, setWon] = useState({});
  const p = useMemo(() => ({ ...values, l: values.l * L.factor }), [values]);
  const out = useMemo(() => solve(p), [p]);
  const [at, flow, turn] = useClock(playing, slow, out);

  const voice = useRef(null);
  useEffect(() => {
    if (!hear) return undefined;
    voice.current = player();
    return () => { voice.current?.close(); voice.current = null; };
  }, [hear]);
  // What is heard is the current: the sound of the load, which its inductance smooths.
  useEffect(() => { if (hear) voice.current?.play(out.i, p.f); }, [hear, out]);

  const mission = MISSIONS.find((m) => m.id === game);
  useEffect(() => { if (mission && !won[mission.id] && mission.check(p, out)) setWon((w) => ({ ...w, [mission.id]: true })); }, [out, game]);

  const set = (key, v) => setValues((all) => ({ ...all, [key]: v }));
  const play = (m) => {
    setGame(m?.id || "");
    if (!m) return;
    setWon((w) => ({ ...w, [m.id]: false }));
    setValues(START);
  };

  const k = Math.floor(at % SAMPLES);
  const knob = (f) => <div key={f.key} className="cp-knob"><Value f={f} value={values[f.key]} onChange={(v) => set(f.key, v)} /></div>;
  const main = values.kind === "step" ? WIDTH : values.kind === "pwm" ? MA : null;

  return (
    <div className="cp rc iv">
      <StudioStage subject="pe" title="Inverters">
        {modes}
        <div className="cp-chips" role="group" aria-label="Switching">
          {KINDS.map(([id, name]) => <button key={id} type="button" className={values.kind === id ? "chip is-pressed" : "chip"} aria-pressed={values.kind === id} onClick={() => set("kind", id)}>{name}</button>)}
        </div>
      </StudioStage>
      <div className="cp-bench" data-subject="pe">
        <div className="cp-games" role="group" aria-label="Games">
          <span>{SAYS[values.kind]} Try a game:</span>
          {MISSIONS.map((m) => <button key={m.id} type="button" className={game === m.id ? "is-on" : undefined} aria-pressed={game === m.id} onClick={() => play(game === m.id ? null : m)}>{won[m.id] ? "★ " : ""}{m.name}</button>)}
        </div>
        {mission ? <p className={`cp-mission${won[mission.id] ? " is-won" : ""}`} role="status">{won[mission.id] ? `★ Done: ${mission.name.toLowerCase()}.` : mission.brief}</p> : null}
        <div className="cp-top">
          <div className="cp-left">
            <Scene p={p} level={Math.round(out.v[k] / p.vdc)} current={out.i[k]} flow={flow} turn={turn} />
            {main ? knob(main) : null}
          </div>
          <div className="cp-meter">
            <Gauge v={out.rms} top={niceTop(p.vdc)} target={mission?.id === "mains" ? 230 : undefined} />
            <dl className="cp-read">
              <div className="cp-big"><dt>Output, first harmonic, rms</dt><dd>{brief(n3(out.rms), "V")}</dd></div>
              <div><dt>Voltage distortion</dt><dd>{pct(out.thdV)}</dd></div>
              <div><dt>Current distortion</dt><dd>{pct(out.thdI)}</dd></div>
            </dl>
          </div>
        </div>
        <div className="cp-actions">
          <button type="button" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>{playing ? "❚❚ Pause" : "▶ Run"}</button>
          <button type="button" aria-pressed={slow} className={slow ? "is-on" : undefined} onClick={() => setSlow((v) => !v)}>Slow motion</button>
          <button type="button" aria-pressed={hear} className={hear ? "is-on" : undefined} onClick={() => setHear((v) => !v)}>{hear ? "🔊 Listening" : "🔈 Hear the current"}</button>
        </div>
      </div>
      <div className="cp-sheet">
        <Wave out={out} vdc={p.vdc} at={at} />
        <Spectrum spectrum={out.spectrum} />
        <section className="cp-knobs" aria-label="Values">
          {[values.kind === "pwm" ? MF : null, VDC, F, R, L].filter(Boolean).map(knob)}
        </section>
        <p className="cp-foot">Ideal switches, shown far slower than life. <button type="button" className="rv-link" onClick={() => { play(null); setValues(START); }}>Back to the starting values</button></p>
      </div>
    </div>
  );
}

/** Where in two cycles the picture is, how far the dots have gone, and how far the fan has turned. */
function useClock(playing, slow, out) {
  const now = useRef(out);
  now.current = out;
  const [clock, setClock] = useState([SAMPLES / 8, 0, 0]);
  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const wall = Math.min(0.1, (t - last) / 1000);
      if (wall >= 0.032) {
        last = t;
        setClock(([at, flow, turn]) => {
          const o = now.current;
          const share = Math.abs(o.i[Math.floor(at % SAMPLES)]) / (o.peakI || 1);
          // The fan runs on the fundamental; harmonics only shake it.
          return [(at + (wall * SAMPLES) / (slow ? 24 : 6)) % (2 * SAMPLES), flow + wall * (20 + 110 * share), (turn + wall * Math.min(720, o.rms * 2)) % 360];
        });
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, slow]);
  return clock;
}
