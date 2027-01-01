import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Compare } from "./Compare.jsx";
import { DcLine } from "./DcLine.jsx";
import { MotorFigure } from "./MotorFigure.jsx";
import { LIMITS, ROPE, RPM, START, advance, at, free, holds, inertia, most, rush, sentDc, settle } from "./dc.js";
import { createDcFigure } from "./dcFigure.js";
import { lineSentence, sentence } from "./dcWords.js";
import { fitting } from "./figure.js";
import { Mark, Typed, useCalm, useSize } from "./kit.jsx";
import { fix, trim } from "./numbers.js";
import { zig } from "./toolkit.js";
import { reader, useServer } from "./useServer.js";
import "./dc.css";

const TAU = 2 * Math.PI;
const SLOW = 50, TRACE_S = 6; // turning is drawn this many times slower; the recorder shows this many seconds
const STARTERS = [[0, "No resistor"], [1, "Short resistor"], [2, "Long resistor"]]; // ohms added to the winding
const LABEL = "DC motor with its front cover off. Coils turn between a yellow and a pale magnet, two carbon brushes press on the commutator, and a drum on the shaft winds a rope with a load on it. Five things to hang stand beside it.";

/** The motor as a circuit, and its values to type. */
function Circuit({ m, a, onSet }) {
  const box = useRef(null);
  const [w, height] = useSize(box);
  const small = w < 600, top = 64, low = height - 20, x0 = small ? 24 : 40, xr = w - (small ? 142 : 230), mid = (x0 + xr) / 2, l = small ? 70 : 110, h = (top + low) / 2;
  const FIELDS = [["v", "Supply voltage, V"], ["ra", "Resistance in the line, Ω"], ["kt", "Motor constant, V·s/rad"]];
  return (
    <>
      <div className="mx-circuit">
        <svg ref={box} role="img" aria-label="Circuit of the motor: supply, resistance, and the voltage it makes itself">
          {w ? (
            <>
              <path d={`M${x0} ${h - 24}V${top}H${mid - l / 2}${zig(l, 1, 0)}H${xr}V${h - 34}M${xr} ${h + 34}V${low}H${x0}V${h + 24}M${x0 - 9} ${h - 5}h18M${x0 - 9} ${h + 7}h18`} /><circle cx={x0} cy={h} r="24" /><circle className="is-load" cx={xr} cy={h} r="34" />
              <text x={mid} y={top - 24} textAnchor="middle">Resistance, {trim(m.ra, 3)} Ω</text><text x={mid} y={top + 36} textAnchor="middle">{trim(m.v - a.back)} V lost here</text>
              <text x={x0 + 34} y={h + 6}>{trim(m.v)} V</text><text className="is-load" x={xr} y={h + 7} textAnchor="middle">M</text>
              <text className="is-load" x={xr + 46} y={h - 5}>Pushes</text><text className="is-load" x={xr + 46} y={h + 18}>back {trim(a.back)} V</text>
            </>
          ) : null}
        </svg>
      </div>
      <div className="mx-fields">
        {FIELDS.map(([key, name]) => <div key={key}><span aria-hidden="true">{name}</span><Typed className="is-field" label={name} value={m[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} digits={4} onSet={(v) => onSet({ [key]: v })} /></div>)}
      </div>
    </>
  );
}

/** The DC motor lifts things on a rope. Its state lives on this page only; Arc's model checks the settled numbers. */
export default function DcPlay({ stage, sent, kept, onNavigate }) {
  const calm = useCalm();
  const figure = useRef(null), trace = useRef(null), floor = useRef(null), lineTitle = useRef(null);
  const [m, setM] = useState(() => kept.m || (sent ? sentDc(sent) : START));
  const load = m.t_load;
  const [max] = useState(() => Math.max(ROPE, Math.ceil(load / 10) * 10));
  // It starts when the page opens, so that the rush of current is the first thing to see.
  const sim = useRef({ rpm: calm ? settle(m, load) : 0, angle: 0.15, pen: null, clock: 0, seen: true }).current;
  const [rpm, setRpm] = useState(sim.rpm);
  const [on, setOn] = useState(kept.on ?? true);
  Object.assign(kept, { m, on });
  const [peak, setPeak] = useState(calm ? 0 : rush(m)); // the most current since the last start
  const [hand, setHand] = useState(null); // degrees, while the picture is turned by hand
  const [pulled, setPulled] = useState(null); // what hangs there although it weighs something else: { id, load }

  const goal = on ? settle(m, load) : 0, a = on ? at(m, rpm) : { ...at({ ...m, v: 0 }, 0), rpm, back: (m.kt * rpm) / RPM };
  const settled = on && rpm === goal, still = settled && !holds(m, load);
  const server = useServer(settled ? { kind: "dc", v: m.v, ra: m.ra, kt: m.kt, t_load: still ? most(m) : load } : null);
  const read = reader(server, settled), reading = (key, value) => (on ? read(key, value) : { value, status: "off" });
  const words = sentence({ m, load, a, on, goal });
  const change = (values) => setM((old) => ({ ...old, ...values }));

  const now = useRef({});
  now.current = { m, load, on, calm, hand };
  const scale = () => Math.max(rush(START) * 0.35, 1);
  const turn = () => {
    const { m: q, on: live, hand: by } = now.current, amps = live ? at(q, sim.rpm).amps : 0;
    figure.current?.turn({ angle: by === null ? sim.angle : (by / 360) * TAU, amps: amps / scale(), push: (amps * q.kt) / (scale() * START.kt), follow: by !== null });
  };
  /** The current of the last seconds, as a pen recorder would draw it. */
  const record = (dt) => {
    const { m: q, on: live } = now.current, amps = live ? at(q, sim.rpm).amps : 0;
    sim.pen ||= [[-TRACE_S, amps]];
    sim.clock += dt;
    sim.pen.push([sim.clock, amps]);
    while (sim.pen.length > 1 && sim.pen[1][0] < sim.clock - TRACE_S) sim.pen.shift();
    const top = Math.max(rush(START), rush(q)), y = (i) => 58 - 54 * Math.min(1, Math.max(-0.02, i / top));
    trace.current?.setAttribute("d", sim.pen.map(([t, i], k) => `${k ? "L" : "M"}${(480 * (1 - Math.min(TRACE_S, sim.clock - t) / TRACE_S)).toFixed(1)} ${y(i).toFixed(1)}`).join(""));
  };
  useEffect(() => {
    if (calm) return undefined;
    const watch = new IntersectionObserver(([e]) => { sim.seen = e.isIntersecting; });
    watch.observe(floor.current);
    let last = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const dt = Math.min(0.05, Math.max(0, t - last) / 1000), { m: q, on: live } = now.current;
      last = t;
      if (!document.hidden) {
        sim.rpm = live ? advance(q, sim.rpm, q.t_load, dt) : Math.max(0, sim.rpm - 3600 * dt); // a brake, as every hoist has
        sim.angle = (sim.angle + (sim.rpm / RPM / SLOW) * dt) % TAU;
        record(dt);
        if (sim.seen) turn();
        setRpm(sim.rpm);
      }
      id = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(id); watch.disconnect(); };
  }, [calm]);
  // With reduced motion the motor is simply there, at the speed where it settles.
  useLayoutEffect(() => {
    if (calm) { sim.rpm = goal; setRpm(goal); }
    turn();
  }, [calm, m, on, hand]);

  const setLoad = (v, id) => {
    const to = Math.min(max, Math.max(0, Math.round(v * 100) / 100));
    setPulled(id ? { id, load: to } : null);
    change({ t_load: to });
  };
  const thing = pulled && pulled.load === load ? pulled.id : fitting(load);
  const start = (values = {}) => { sim.rpm = 0; setRpm(0); setOn(true); change(values); setPeak(rush({ ...m, ...values })); };
  const power = () => { if (!on) setPeak(Math.max(0, at(m, sim.rpm).amps)); setOn(!on); };
  const reset = () => { setM(START); setPulled(null); setOn(true); setHand(null); };

  const shown = { rpm: reading("speed_rpm", rpm), amps: reading("current_a", a.amps), pull: reading("torque_nm", a.torque), back: reading("back_emf_v", a.back), eff: reading("efficiency_pct", a.efficiency) };
  const METERS = [
    ["Current", "A", fix(shown.amps.value, 1), a.amps < -0.05 ? "Flowing back into the supply" : "Through the brushes and the coils", shown.amps],
    ["Pull", "N·m", trim(shown.pull.value), `${trim(m.kt, 3)} N·m for every amp`, shown.pull],
    ["Push back", "V", fix(shown.back.value, 1), "The voltage it makes by turning", shown.back],
    ["Efficiency", "%", shown.eff.value === null ? "–" : fix(shown.eff.value, 1), "Power lifting for power in", shown.eff],
  ];
  const share = Math.min(1, Math.max(0, a.back / m.v)), left = m.v - a.back;
  const spot = (((hand ?? 0) % 360) + 360) % 360, towards = (spot > 90 && spot < 270) === a.amps >= 0;
  const view = { on, share: Math.min(1, load / max), load, max, thing, label: trim(load, load < 100 ? 1 : 0), words: `${trim(load)} newton metres. ${words}`, sunk: load <= 0 ? 0 : Math.max(0, 1 - rpm / (goal > 0 ? 0.6 * goal : 600)) };
  const lab = `With ${trim(load, 2)} N·m on the rope, my motor`;

  return (
    <div className="mx">
      {stage(server.online ? "" : "Arc is not answering. The motor still runs, but nothing is checked.")}
      <section className="mx-floor" ref={floor} aria-label="DC motor">
        <div className="mx-machine"><MotorFigure figure={figure} view={view} calm={calm} create={createDcFigure} label={LABEL} onHang={(id, n) => setLoad(n, id)} onPull={(v) => setLoad(v, thing)} onCut={() => setLoad(0)} /></div>
        <div className="mx-side">
          <section className="mx-part is-first" aria-label="Lift it">
            <p className="mx-speed"><b data-testid="mx-speed">{fix(shown.rpm.value)}</b><span>turns a minute <Mark status={shown.rpm.status} /></span></p>
            <p className="mx-say" aria-live="polite">{words}</p>
            {calm ? null : <div className="mx-trace" aria-hidden="true"><svg viewBox="0 0 480 60" preserveAspectRatio="none"><path className="base" d="M0 60H480" /><path ref={trace} className="run" /></svg><span>Current, last {TRACE_S} seconds: now {fix(a.amps)} A</span></div>}
            <div className="mx-ctl is-load">
              <div className="mx-ctl-top"><span>Load on the rope</span><Typed label="Load on the rope" value={load} unit="N·m" min={0} max={max} digits={2} onSet={(v) => setLoad(v)} /></div>
              <input className="mx-slider" type="range" aria-label="Load on the rope, slider" min="0" max={max} step="1" value={load} aria-valuetext={`${trim(load)} newton metres`} onChange={(e) => setLoad(Number(e.target.value))} />
            </div>
            <div className="mx-go">
              <button type="button" className="mx-btn is-white is-big" onClick={power}>{on ? "Stop" : "Start"}</button>
              <button type="button" className="mx-link" onClick={() => { lineTitle.current.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); lineTitle.current.focus({ preventScroll: true }); }}>Move the line ↓</button>
            </div>
            <p className="mx-slow">{calm ? "Motion is off." : `Turning is drawn ${SLOW} times slower. The speed changes in real time.`} On this drum 1 kg pulls about 1 N·m.</p>
          </section>

          <section className="mx-part" aria-labelledby="dc-h-line">
            <h2 id="dc-h-line" ref={lineTitle} tabIndex={-1}>Move the line</h2>
            <p className="mx-lead">The line is its speed for every load. Drag its left end to change the voltage. Drag the point to change the load.</p>
            <div>
              <DcLine m={m} load={load} rpm={rpm} max={max} onLoad={(v) => setLoad(v)} onVolts={(v) => change({ v })} />
              <p className="mx-say is-curve" aria-live="polite">{lineSentence({ m, load }, START)}</p>
              {[["Voltage", "Supply voltage", "v", "V", 1, 300, 2, "volts"], ["Resistance in the line", "Resistance in the line", "ra", "Ω", 3, 3, 0.05, "ohms"], ["Strength of the magnets", "Strength of the magnets", "kt", "N·m per A", 3, 2.4, 0.05, "newton metres per amp"]].map(([name, label, key, unit, digits, hi, step, said]) => (
                <div key={key} className="mx-ctl">
                  <div className="mx-ctl-top"><span>{name}</span><Typed label={label} value={m[key]} unit={unit} min={LIMITS[key][0]} max={LIMITS[key][1]} digits={digits} onSet={(v) => change({ [key]: v })} /></div>
                  <input className="mx-slider" type="range" aria-label={`${label}, slider`} min={{ v: 10, ra: 0.1, kt: 0.6 }[key]} max={hi} step={step} value={m[key]} aria-valuetext={`${trim(m[key], 3)} ${said}`} onChange={(e) => change({ [key]: Number(e.target.value) })} />
                </div>
              ))}
            </div>
            <div className="mx-acts"><button type="button" className="mx-btn is-line" onClick={reset}>Reset</button></div>
          </section>

          <section className="mx-part" aria-labelledby="dc-h-rush">
            <h2 id="dc-h-rush">Tame the start</h2>
            <p className="mx-lead">A turning motor pushes back against the supply. Standing still it cannot, so the current is huge.</p>
            <div className="dc-volts" role="img" aria-label={`Of ${trim(m.v)} volts the motor pushes back ${trim(a.back)}. ${trim(left)} volts drive ${trim(a.amps)} amps.`}>
              <div className="bar"><i style={{ width: `${100 * share}%` }} /></div>
              <p><span>Pushed back<b>{fix(a.back)} V</b></span><span className="is-hi">{left < 0 ? "Too much by" : "Left to drive current"}<b>{on ? fix(Math.abs(left)) : 0} V</b></span></p>
            </div>
            <div className="mx-rotors" role="group" aria-label="Start it from rest with">
              {STARTERS.map(([more, name]) => {
                const ra = START.ra + more;
                return <button key={name} type="button" aria-pressed={m.ra === ra} onClick={() => start({ ra })}><svg className="dc-starter" viewBox="0 0 76 76" aria-hidden="true"><path d={`M2 38H${38 - more * 15}${"a7.5 13 0 0 1 15 0".repeat(more * 2)}H74`} /></svg>{name}<small>{fix(m.v / ra)} A</small></button>;
              })}
            </div>
            <p className="mx-hint">{peak ? `The last start took ${fix(peak)} A at most. Now it takes ${fix(a.amps)} A.` : "Choose one. The motor stops and starts again from rest."}{m.ra > START.ra ? " With the resistor left in, a load slows it more. A real starter takes it out once the motor runs." : ""}</p>
            <div className="mx-acts"><button type="button" className="mx-btn is-white is-big" onClick={() => start()}>Start from rest</button></div>
          </section>

          <section className="mx-part" aria-labelledby="dc-h-hand">
            <h2 id="dc-h-hand">Follow one wire</h2>
            <p className="mx-lead">A dot is current coming towards you, a cross is current going away. Stop the picture and turn the white wire past a brush.</p>
            <p className="mx-say is-curve" aria-live="polite">{hand === null ? `Each wire has its current turned round ${fix(rpm / 30)} times a second. The brushes do that.` : Math.abs(a.amps) < 0.05 ? "No current flows now. Hang something on the rope." : `Now it comes ${towards ? "towards you, under N" : "away from you, under S"}. Every wire under ${towards ? "N" : "S"} is pushed the same way, so the motor keeps turning.`}</p>
            {hand === null ? null : (
              <div className="mx-ctl"><div className="mx-ctl-top"><span>Turn it by hand</span><span>{hand}°</span></div>
                <input className="mx-slider" type="range" aria-label="Turn the armature by hand" min="0" max="360" step="3" value={hand} aria-valuetext={`${hand} degrees, current ${towards ? "towards" : "away from"} you`} onChange={(e) => setHand(Number(e.target.value))} /></div>
            )}
            <div className="mx-acts"><button type="button" className="mx-btn is-white is-big" onClick={() => setHand(hand === null ? 30 : null)}>{hand === null ? "Stop the picture" : "Let it turn"}</button></div>
          </section>

          <section className="mx-part" aria-labelledby="dc-h-read">
            <h2 id="dc-h-read">Meters</h2>
            <dl className="mx-meters">
              {METERS.map(([name, unit, value, what, { status: s, reason }]) => <div key={name}><dt>{name}</dt><dd className="value">{value} <small>{unit}</small></dd><dd className="what">{s === "unchecked" && reason ? reason : what}</dd><dd><Mark status={s} /></dd></div>)}
            </dl>
            <p className="mx-hint"><b>Verified</b> means two different methods agree: one goes from the pull to the current, the other adds up the power. Both leave out friction and iron losses, so a real motor does a little worse.</p>
          </section>
        </div>
      </section>

      <section className="mx-read" aria-labelledby="dc-h-circuit">
        <h2 id="dc-h-circuit">Change the parts inside</h2>
        <p>The motor is a resistance and a voltage of its own. Type a new value and the motor above changes. The motor constant says how many volts it makes for its speed, and how hard it pulls for each amp.</p>
        <Circuit m={m} a={a} onSet={change} />
      </section>

      <section className="mx-read is-more" aria-label="More">
        <details><summary>Check a lab number</summary>
          <Compare none="This load is too heavy for the motor. Hang something lighter, then compare." asks={[
            { id: "speed", button: "I measured speed", lead: `${lab} turned at`, unit: "turns a minute", digits: 0, calc: holds(m, load) ? settle(m, load) : null, why: (mine) => (mine >= free(m) ? `Even with no load this motor turns at only ${fix(free(m))}. Check the voltage, or the motor constant.` : `What would fit: a load of ${trim(at(m, mine).torque)} N·m${load > 0 ? `, or a resistance of ${trim((at(m, mine).torque * m.ra) / load, 2)} Ω instead of ${trim(m.ra, 3)}` : ""}.`) },
            { id: "current", button: "I measured current", lead: `${lab} took`, unit: "A", digits: 1, calc: holds(m, load) ? load / m.kt : null, why: (mine) => (load > 0 && mine > 0 ? `What would fit: a load of ${trim(mine * m.kt)} N·m, or a motor constant of ${trim(load / mine, 2)} instead of ${trim(m.kt, 3)}. A real motor also takes a little current for its own friction.` : "A real motor takes a little current for its own friction. This model leaves friction out.") },
          ]} />
        </details>
        <details><summary>Why is it a straight line?</summary>
          <div className="mx-two">
            <p>A heavier load needs more pull, and pull is current. Twice the load takes twice the current. The winding then eats twice the volts, and the motor turns slower by twice as much.</p>
            <p>At standstill it makes no voltage of its own. Only the small resistance of the winding holds the current back. That is why large DC motors need a starter.</p>
          </div>
          <div className="mx-maths">
            <p><b>I = T / k = {trim(a.torque)} / {trim(m.kt, 3)} = {trim(a.amps)} A</b>The pull decides the current. k is the motor constant.</p>
            <p><b>E = V − I R = {trim(a.back)} V</b>What is left of {trim(m.v)} V after the resistance is what the motor pushes back with.</p>
            <p><b>ω = E / k = {trim(a.rpm / RPM)} rad/s</b>That is {fix(a.rpm)} turns a minute.</p>
            <p><b>J dω/dt = k I − T</b>This is how the speed changes here, with J = {inertia(load).toFixed(2)} kg·m²: 1 for the armature and the drum, the rest for the weight on a drum of 10 cm radius.</p>
          </div>
          <p className="mx-links">
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: "dc-motor" })}>Learn it by dragging</button>
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "solve", focus: "practice-dc_speed" })}>Practise a question</button>
          </p>
        </details>
      </section>
    </div>
  );
}
