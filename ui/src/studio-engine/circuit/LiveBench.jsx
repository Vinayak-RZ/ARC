import { useEffect, useMemo, useRef, useState } from "react";
import { StudioStage } from "../../components/StudioStage.jsx";
import { brief } from "../bench/fields.js";
import { formatSchematicValue } from "./circuitUnits.js";
import { GAMES } from "./games.js";
import { ringing, slowed, valueAt, within } from "./live.js";
import { isLamp } from "./LivePart.jsx";
import { nowOf, useLive } from "./liveStore.js";
import { STEPS, stopOf } from "./steps.js";

const show = (v, unit) => brief(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(3)), unit);
const NAMES = { resistor: "resistance", capacitor: "capacitance", inductor: "inductance", source_v: "voltage", source_i: "current" };

/** What the chosen part does now: the voltage across it, the current through it and the power it takes. */
function PartNow({ id, kind }) {
  const text = useLive((s) => {
    const p = s.answer?.parts[id];
    if (!p || s.broken || s.held) return "";
    const v = nowOf(s, p.v), i = nowOf(s, p.i);
    return [v !== null && `${show(Math.abs(v), "V")}`, i !== null && `${show(Math.abs(i), "A")}`, kind === "resistor" && v !== null && i !== null && `${show(v * i, "W")}`].filter(Boolean).join(", ");
  });
  return <p className="lb-now">{text || "\u00a0"}</p>;
}

/** The one control: a slider for the chosen part. */
function Knob({ part, onTurn, disabled }) {
  const kind = part?.data?.kind;
  const steps = STEPS[kind];
  const name = part?.data?.displayLabel || part?.data?.refdes;
  if (kind === "switch") {
    const closed = Number(part.data.value) >= 0.5;
    return (
      <div className="lb-knob">
        <p className="lb-name">{name}<b>{closed ? "closed" : "open"}</b></p>
        <button type="button" disabled={disabled} onClick={() => onTurn(part.id, closed ? 0 : 1)}>{closed ? "Open the switch" : "Close the switch"}</button>
        <PartNow id={part.id} kind={kind} />
      </div>
    );
  }
  if (!steps) return <div className="lb-knob"><p className="lb-name">{part ? `${name} has nothing to turn.` : "Tap a part to turn it."}</p></div>;
  const value = formatSchematicValue(kind, part.data.value);
  return (
    <div className="lb-knob">
      <p className="lb-name">{name} {isLamp(part.data) ? "" : NAMES[kind]}<b>{value}</b></p>
      <input type="range" aria-label={`${name}, ${NAMES[kind]}`} aria-valuetext={value} min={0} max={steps.length - 1} step={1} disabled={disabled}
        value={stopOf(kind, Number(part.data.value))} onChange={(e) => onTurn(part.id, steps[Number(e.target.value)])} />
      <PartNow id={part.id} kind={kind} />
    </div>
  );
}

const W = 600, H = 100;

/** The voltage being read, drawn over the run. Drag anywhere on it to move through time. */
function Wave({ answer, y, name }) {
  const t = useLive((s) => s.t);
  const held = useLive((s) => s.held);
  const { d, at } = useMemo(() => {
    let lo = 0, hi = 0;
    const n = 320;
    const pts = Array.from({ length: n + 1 }, (_, k) => valueAt(answer, y, (k / n) * answer.end));
    for (const v of pts) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const pad = (hi - lo) * 0.1 || 1;
    const py = (v) => H - ((v - lo + pad) / (hi - lo + 2 * pad)) * H;
    return { d: pts.map((v, k) => `${k ? "L" : "M"}${((k / n) * W).toFixed(1)} ${py(v).toFixed(1)}`).join(""), at: py };
  }, [answer, y]);
  const now = within(answer, t);
  const v = valueAt(answer, y, now);
  const x = (now / answer.end) * 100;
  const go = (k) => useLive.setState({ playing: false, t: (k / 1000) * answer.end });
  return (
    <div className={`lb-wave${held ? " is-held" : ""}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="lb-zero" d={`M0 ${at(0)}H${W}`} />
        <path className="lb-curve" d={d} />
      </svg>
      <i className="lb-ball" style={{ left: `${x}%`, top: `${at(v)}%` }} aria-hidden="true" />
      <input type="range" min={0} max={1000} step={5} value={Math.round(x * 10)} aria-label="Time in the run" aria-valuetext={`${show(now, "")} milliseconds, ${name} ${show(v, "V")}`} onChange={(e) => go(Number(e.target.value))} />
    </div>
  );
}

function Clock({ answer }) {
  const t = useLive((s) => within(answer, s.t));
  return <span className="lb-clock">{t.toFixed(answer.end < 1 ? 3 : answer.end < 20 ? 2 : 1)} ms</span>;
}

/** Plays the wave as it is, at its real speed, a few times over. */
function play(answer, y) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return () => {};
  const ctx = new Audio();
  const seconds = answer.times.at(-1) / 1000;
  const buffer = ctx.createBuffer(1, Math.max(1, Math.round(seconds * ctx.sampleRate)), ctx.sampleRate);
  const rest = y[y.length - 1];
  const size = y.reduce((m, v) => Math.max(m, Math.abs(v - rest)), 1e-9);
  const data = buffer.getChannelData(0);
  for (let k = 0; k < data.length; k += 1) data[k] = ((valueAt(answer, y, (k / ctx.sampleRate) * 1000) - rest) / size) * 0.3;
  for (let k = 0; k < 6; k += 1) {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.connect(ctx.destination);
    s.start(ctx.currentTime + 0.05 + k * Math.max(0.16, seconds));
  }
  const close = setTimeout(() => ctx.close(), 1000 + 6000 * Math.max(0.16, seconds));
  return () => { clearTimeout(close); ctx.close().catch(() => {}); };
}

function Listen({ answer, y }) {
  const ring = useMemo(() => ringing(answer, y), [answer, y]);
  const stop = useRef(null);
  useEffect(() => () => stop.current?.(), []);
  if (!ring || ring.hz < 60 || ring.hz > 12000) return null;
  return <button type="button" onClick={() => { stop.current?.(); stop.current = play(answer, y); }}>Listen, {show(ring.hz, "")} Hz</button>;
}

function Reading({ y, name }) {
  const volts = useLive((s) => nowOf(s, y));
  const held = useLive((s) => s.held);
  return <p className={`lb-reading${held ? " is-held" : ""}`}><span>{name}</span><b data-testid="live-volts">{volts === null ? "…" : show(Math.abs(volts) < 0.0005 ? 0 : volts, "V")}</b></p>;
}

/**
 * Under the drawing: a slider for the chosen part, the voltage being read over the run, and its value now.
 * `watch` is the part to read while no wire is touched. `say` is one sentence, `check` is how far to trust it.
 */
export function LiveBench({ part, onTurn, watch, say, check, locked }) {
  const answer = useLive((s) => s.answer);
  const playing = useLive((s) => s.playing);
  const net = useLive((s) => (s.touched ? s.answer?.wires[s.touched.id]?.net : undefined));
  const wire = net !== undefined ? answer?.nets[net] : null;
  const seen = answer?.parts[watch?.id];
  const y = locked ? null : wire || seen?.v;
  const name = wire ? "This wire" : watch ? `Across ${watch.data.displayLabel || watch.data.refdes}` : "";
  return (
    <section className="lb" aria-label="Live circuit">
      <div className="lb-line">
        <p className="lb-say" role="status" data-testid="live-says">{say}</p>
        <p className="lb-check" data-testid="live-check">{locked ? "" : check}</p>
      </div>
      <Knob part={part} onTurn={onTurn} disabled={locked} />
      {y ? (
        <>
          <div className="lb-run">
            <div className="lb-bar">
              <button type="button" aria-pressed={playing} onClick={() => useLive.setState({ playing: !playing })}>{playing ? "Pause" : "Play"}</button>
              <button type="button" onClick={() => useLive.setState({ t: 0, playing: true })}>Switch on again</button>
              <Listen answer={answer} y={y} />
              <Clock answer={answer} />
              <small>Slowed {show(slowed(answer), "")} times</small>
            </div>
            <Wave answer={answer} y={y} name={name} />
          </div>
          <Reading y={y} name={name} />
        </>
      ) : null}
    </section>
  );
}

/** The voltage of the touched wire, beside the finger. */
export function WireTag() {
  const touched = useLive((s) => s.touched);
  const text = useLive((s) => {
    if (!s.touched) return "";
    const net = s.answer?.wires[s.touched.id]?.net;
    if (!s.answer || s.held || !s.answer.nets[net]) return "Not computed";
    return net === 0 ? "0 V, the ground" : show(nowOf(s, s.answer.nets[net]), "V");
  });
  if (!touched) return null;
  return <output className="lb-tag" data-testid="wire-volts" style={{ left: touched.x, top: touched.y }}>{text}</output>;
}

/** The name of the studio with its games, and below it the goal of the one being played. */
export function GameStage({ title, games, verdict, off }) {
  const { game, won, broke, next, play, leave } = games;
  const done = !broke && Boolean(verdict?.won);
  return (
    <>
      <StudioStage subject="circuits" title={title}>
        {off ? null : (
          <div className="lb-games" role="group" aria-label="Games">
            {GAMES.map((g) => (
              <button key={g.id} type="button" className={game === g ? "chip is-pressed" : "chip"} aria-pressed={game === g} onClick={() => (game === g ? leave() : play(g.id))}>
                {won[g.id] ? "★ " : ""}{g.name}
              </button>
            ))}
          </div>
        )}
      </StudioStage>
      {game ? (
        <div className={`lb-game${done ? " is-won" : ""}`} role="status" data-testid="game-goal">
          <p><b>{done ? "★ Done." : game.goal}</b> {broke || verdict?.says || ""}</p>
          {broke ? <button type="button" onClick={() => play(game.id)}>Fit a new lamp</button> : null}
          {done && next ? <button type="button" onClick={() => play(next.id)}>Next: {next.name}</button> : null}
          <button type="button" className="is-quiet" onClick={leave}>Leave the game</button>
        </div>
      ) : null}
    </>
  );
}
