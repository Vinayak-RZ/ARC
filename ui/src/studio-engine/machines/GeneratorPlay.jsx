import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Compare } from "./Compare.jsx";
import { GenArrows } from "./GenArrows.jsx";
import { arrowSentence, partsSentence, sentence } from "./genWords.js";
import { createGenerator } from "./genFigure.js";
import { LIMITS, LOADS, START, question, sentGenerator, solve, total, withLoad } from "./generator.js";
import { Mark, Range, Typed, useCalm, useSize } from "./kit.jsx";
import { fix, trim } from "./numbers.js";
import { createPen } from "./pen.js";
import { coil, onPress, zig } from "./toolkit.js";
import { reader, useServer } from "./useServer.js";
import "./generator.css";

const TAU = 2 * Math.PI;
const TURNS = TAU * 50, SLOW = 100, TRACE_S = 12; // a two-pole magnet at 50 Hz, and how much slower it is drawn

/** The generator and its loads. Tap a load to switch it. */
function Figure({ figure, g, now, onSwitch }) {
  const ref = useRef(null), press = useRef(onSwitch);
  press.current = onSwitch;
  useLayoutEffect(() => {
    const fig = createGenerator(ref.current), resize = new ResizeObserver(() => fig.fit());
    figure.current = fig;
    fig.fit();
    resize.observe(ref.current);
    onPress(fig.items, (id) => press.current(id));
    return () => { resize.disconnect(); figure.current = null; ref.current?.replaceChildren(); };
  }, [figure]);
  useLayoutEffect(() => figure.current.show({ on: g.on, volts: now.v / g.v, magnet: (g.e / g.v) / (START.e / START.v) }));
  return <svg ref={ref} className="mx-fig" role="group" preserveAspectRatio="xMidYMin meet" aria-label="Synchronous generator with its front cover off. Water turns a wheel, and the wheel turns a magnet inside a ring of coils. Two lamps, two fans and a capacitor on the bench can be switched on." />;
}

/** One phase as a circuit, and its values to type. */
function Circuit({ g, now, onSet }) {
  const box = useRef(null);
  const [w, height] = useSize(box);
  const small = w < 600, top = 64, low = height - 20, x0 = small ? 24 : 40, xr = w - (small ? 70 : 190), l = small ? 50 : 92, a = x0 + (xr - x0) * 0.27, b = x0 + (xr - x0) * 0.7, h = (top + low) / 2;
  const FIELDS = [["e", "Voltage inside, V"], ["xs", "Reactance of the coils, Ω"], ["ra", "Resistance of the coils, Ω"], ["v", "Voltage it should give, V"]];
  return (
    <>
      <div className="mx-circuit">
        <svg ref={box} role="img" aria-label="Circuit of one phase: the voltage the magnet makes, resistance and reactance of the coils, and the load">
          {w ? (
            <>
              <path d={`M${x0} ${h - 24}V${top}H${a - l / 2}${zig(l, 1, 0)}H${b - l / 2}${coil(l, 1, 0)}H${xr}V${h - 34}M${xr} ${h + 34}V${low}H${x0}V${h + 24}M${x0 - 11} ${h}q5.5 -12 11 0t11 0`} /><circle cx={x0} cy={h} r="24" />
              <path className="is-load" d={`M${xr - 15} ${h - 34}h30v68h-30Z`} />
              <text x={a} y={top - 24} textAnchor="middle">{small ? "Ra" : "Ra resistance"}</text><text x={a} y={top + 36} textAnchor="middle">{trim(g.ra, 3)} Ω</text>
              <text x={b} y={top - 24} textAnchor="middle">{small ? "Xs" : "Xs reactance"}</text><text x={b} y={top + 36} textAnchor="middle">{trim(g.xs, 3)} Ω</text>
              <text x={x0 + 32} y={h + 6}>{fix(g.e)} V</text>
              <text className="is-load" x={small ? xr - 24 : xr + 28} y={h - 5} textAnchor={small ? "end" : "start"}>{now.wild ? "–" : fix(now.v)} V</text><text className="is-load" x={small ? xr - 24 : xr + 28} y={h + 18} textAnchor={small ? "end" : "start"}>{now.wild ? "–" : trim(now.amps)} A</text>
            </>
          ) : null}
        </svg>
      </div>
      <div className="mx-fields">
        {FIELDS.map(([key, name]) => <div key={key}><span aria-hidden="true">{name}</span><Typed className="is-field" label={name} value={g[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} digits={key === "e" || key === "v" ? 2 : 4} onSet={(v) => onSet({ [key]: v })} /></div>)}
      </div>
    </>
  );
}

/** The synchronous generator feeds what you switch on. Its state lives on this page only; Arc's model checks the numbers. */
export default function GeneratorPlay({ stage, sent, kept, onNavigate }) {
  const calm = useCalm();
  const figure = useRef(null), trace = useRef(null), floor = useRef(null), arrowTitle = useRef(null);
  const [g, setG] = useState(() => kept.g || (sent ? sentGenerator(sent) : START));
  kept.g = g;
  const [last, setLast] = useState(null);
  const [off, setOff] = useState(null); // what was switched on before everything was let go: { on, own }
  const [home, setHome] = useState(0); // counts Reset, which also brings the sliders' ends back
  const load = total(g), now = solve(g), rated = Math.hypot(load.p, load.q), idle = !g.on.length && rated < 1e-9;
  const sim = useRef({ angle: -0.5, pen: createPen(TRACE_S), seen: new Set() }).current;
  const live = useRef({});
  live.current = { g, now };

  const server = useServer(question(g)), read = reader(server, true);
  const change = (values) => { setLast(null); setG((old) => ({ ...old, ...values })); };
  const setLoad = (want) => { setOff(null); setLast(null); setG((old) => withLoad(old, want)); };
  const press = (id) => {
    const on = !g.on.includes(id), next = { ...g, on: LOADS.map((l) => l.id).filter((k) => (k === id ? on : g.on.includes(k))) }, then = solve(next);
    setOff(null);
    setLast(now.wild || then.wild ? null : { name: LOADS.find((l) => l.id === id).name, on, by: then.v - now.v });
    setG(next);
  };
  const letGo = () => { if (idle && off) { change(off); setOff(null); } else { setOff({ on: g.on, own: g.own }); change({ on: [], own: { p: 0, q: 0 } }); } };

  const turn = (dt) => {
    const { g: q, now: s } = live.current, most = (q.e / q.xs) / 2.4; // the drawing's full scale
    figure.current?.turn({ angle: sim.angle, ahead: s.wild ? 0 : (s.angle * Math.PI) / 180, late: s.late, amps: s.amps / most, water: s.wild ? 0 : (s.power / 3 + s.amps * s.amps * q.ra) / (q.v * most), volts: s.v / q.v, dt });
  };
  const record = (dt) => {
    sim.pen(dt, 58 - 36 * Math.min(1.5, live.current.now.v / live.current.g.v), sim.seen.has(trace.current) ? trace.current : null);
  };
  useEffect(() => {
    if (calm) return undefined;
    const watch = new IntersectionObserver((all) => { for (const e of all) sim.seen[e.isIntersecting ? "add" : "delete"](e.target); });
    watch.observe(floor.current); watch.observe(trace.current);
    let before = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const dt = Math.min(0.05, Math.max(0, t - before) / 1000);
      before = t;
      if (!document.hidden) {
        sim.angle = (sim.angle + (TURNS / SLOW) * dt) % TAU;
        record(dt);
        if (sim.seen.has(floor.current)) turn(dt);
      }
      id = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(id); watch.disconnect(); };
  }, [calm]);
  useLayoutEffect(() => turn(0)); // also while motion is off

  const mine = (key, value) => read(key, now.wild ? null : value), print = (value, how) => (value === null ? "–" : how(value));
  const shown = { v: mine("voltage_v", now.v), amps: mine("current_a", now.amps), power: mine("power_w", now.power), angle: mine("angle_deg", now.angle), reg: mine("regulation_pct", now.regulation) };
  const kilo = Math.abs(shown.power.value) >= 1000;
  const METERS = [
    ["Current", "A", print(shown.amps.value, trim), "In each of the three phases", shown.amps],
    ["Power", kilo ? "kW" : "W", print(shown.power.value, (p) => (kilo ? trim(p / 1000, 2) : fix(p))), "All three phases together. The water brings this, and the heat in the coils", shown.power],
    ["Angle", "°", print(shown.angle.value, (x) => fix(x, 1)), "How far the voltage inside is ahead of the one that comes out", shown.angle],
    ["Regulation", "%", print(shown.reg.value, (x) => fix(x, 1)), "How far the voltage jumps when all is switched off", shown.reg],
  ];
  // Everything switched off: the jump is that of the load that was there.
  const loaded = idle && off ? solve({ ...g, ...off }) : now, ends = Math.max(g.e, loaded.v);
  const all = (offText, onText) => <button type="button" className="mx-btn is-white is-big" onClick={letGo} disabled={idle && !off}>{idle && off ? onText : offText}</button>;
  const setRated = (i, pf, lead) => setLoad({ p: i * pf, q: (lead ? -1 : 1) * i * Math.sqrt(Math.max(0, 1 - pf * pf)) });

  return (
    <div className="mx">
      {stage(server.online ? "" : "Arc is not answering. The generator still runs, but nothing is checked.")}
      <section className="mx-floor" ref={floor} aria-label="Synchronous generator">
        <div className="mx-machine"><Figure figure={figure} g={g} now={now} onSwitch={press} /></div>
        <div className="mx-side">
          <section className="mx-part is-first" aria-label="Feed them">
            <p className="mx-speed"><b data-testid="mx-speed">{print(shown.v.value, fix)}</b><span>volts at the lamps <Mark status={shown.v.status} /></span></p>
            <p className="mx-say" aria-live="polite">{sentence(g, now, last)}</p>
            {calm ? null : <div className="mx-trace" aria-hidden="true"><svg viewBox="0 0 480 60" preserveAspectRatio="none"><path className="base" d="M0 22H480" /><path ref={trace} className="run" /></svg><span>Voltage, last {TRACE_S} seconds. The thin line is {trim(g.v)} V.</span></div>}
            <div className="mx-ctl is-load">
              <div className="mx-ctl-top"><span>Magnet makes</span><Typed label="Voltage the magnet makes" value={g.e} unit="V" min={LIMITS.e[0]} max={LIMITS.e[1]} digits={1} onSet={(e) => change({ e })} /></div>
              <Range label="Voltage the magnet makes" low={0.4 * g.v} high={2 * g.v} step={g.v / 230} value={g.e} text={`${fix(g.e)} volts inside`} fresh={home} onSet={(e) => change({ e })} />
            </div>
            <div className="mx-go">
              {all("All off", "Back on")}
              <button type="button" className="mx-link" onClick={() => { arrowTitle.current.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); arrowTitle.current.focus({ preventScroll: true }); }}>Drag the current ↓</button>
            </div>
            <p className="mx-slow">{calm ? "Motion is off." : `At 50 Hz this magnet turns 3000 times a minute. It is drawn ${SLOW} times slower.`} The voltage changes at once here. In a real one it takes a moment.</p>
          </section>

          <section className="mx-part" aria-labelledby="gen-h-arrow">
            <h2 id="gen-h-arrow" ref={arrowTitle} tabIndex={-1}>Drag the current</h2>
            <p className="mx-lead">A fan or a motor takes its current late, a capacitor takes it early. Pull the white knob down, then up, and watch what comes out.</p>
            <div>
              <GenArrows g={g} now={now} onLoad={setLoad} />
              <p className="mx-say is-curve" aria-live="polite">{arrowSentence(g, now)}</p>
              <div className="mx-ctl">
                <div className="mx-ctl-top"><span>It takes, at {trim(g.v)} V</span><Typed label={`Current of the load at ${trim(g.v)} volts`} value={rated} unit="A" min={0} max={LIMITS.i[1]} digits={2} onSet={(i) => setRated(i, now.pf, load.q < 0)} /></div>
                <Range label="Current of the load" low={0} high={g.v / 11.5} step={g.v / 2300} value={rated} text={`${trim(rated)} amps`} fresh={home} onSet={(i) => setRated(i, now.pf, load.q < 0)} />
              </div>
              <div className="mx-pick">
                <span>Power factor</span><Typed label="Power factor" value={now.pf} min={0} max={1} digits={3} onSet={(pf) => setRated(rated || g.v / 23, pf, load.q < 0)} />
                <div className="mx-seg" role="group" aria-label="Kind of load">
                  {[["lag", "Late"], ["lead", "Early"]].map(([id, name]) => <button key={id} type="button" aria-pressed={now.type === id} disabled={now.type === "unity"} onClick={() => setLoad({ p: load.p, q: Math.abs(load.q) * (id === "lead" ? -1 : 1) })}>{name}</button>)}
                </div>
              </div>
            </div>
            <div className="mx-acts"><button type="button" className="mx-btn is-line" onClick={() => { setOff(null); change(START); setHome(home + 1); }}>Reset</button></div>
          </section>

          <section className="mx-part" aria-labelledby="gen-h-jump">
            <h2 id="gen-h-jump">Let it all go</h2>
            <p className="mx-lead">Switch everything off at once and the coils lose nothing any more. All the magnet makes stands at the terminals.</p>
            <dl className="gen-jump">
              <div><dt>With the load <b>{loaded.wild ? "–" : fix(loaded.v)} V</b></dt><dd><i style={{ width: `${(100 * loaded.v) / ends}%` }} /></dd></div>
              <div className="is-hi"><dt>Switched off <b>{fix(g.e)} V</b></dt><dd><i style={{ width: `${(100 * g.e) / ends}%` }} /></dd></div>
            </dl>
            <p className="mx-hint">{loaded.wild ? "The load made the voltage run away, so there is no jump to measure." : loaded.amps < 1e-6 ? (g.on.length ? "No current flows in the coils, so nothing jumps." : "Switch something on first.") : `${loaded.regulation < 0 ? `It falls by ${fix(loaded.v - g.e)} V` : `It jumps up by ${fix(g.e - loaded.v)} V`}, which is ${trim(loaded.regulation)}% of ${fix(loaded.v)} V. Engineers call that the voltage regulation.`}</p>
            <div className="mx-acts">{all("Switch everything off", "Switch it back on")}</div>
          </section>

          <section className="mx-part" aria-labelledby="gen-h-read">
            <h2 id="gen-h-read">Meters</h2>
            <dl className="mx-meters">
              {METERS.map(([name, unit, value, what, { status: s, reason }]) => <div key={name}><dt>{name}</dt><dd className="value">{value} <small>{unit}</small></dd><dd className="what">{s === "unchecked" && reason ? reason : what}</dd><dd><Mark status={s} /></dd></div>)}
            </dl>
            <p className="mx-hint"><b>Verified</b> means two different methods agree: one adds up the arrows, the other uses the closed formula. Both treat the coils as one fixed reactance. In a real one the iron fills up, so its voltage changes a little less.</p>
          </section>
        </div>
      </section>

      <section className="mx-read" aria-labelledby="gen-h-circuit">
        <h2 id="gen-h-circuit">Change the parts inside</h2>
        <p>One of the three phases, as a circuit. Type a new value and the generator above changes. {partsSentence(g, now)}</p>
        <Circuit g={g} now={now} onSet={change} />
      </section>

      <section className="mx-read is-more" aria-label="More">
        <details><summary>Check a lab number</summary>
          <Compare none="With this load the voltage runs away. Change it, then compare." asks={[
            { id: "v", button: "I measured voltage", lead: "With this load, one phase of my generator gave", unit: "V", digits: 1, calc: now.wild ? null : now.v, why: (mine) => `What would fit: a magnet that makes ${trim((g.e * mine) / now.v)} V inside instead of ${trim(g.e)}. Did you measure from line to line? That reads ${trim(now.v * Math.sqrt(3))} V.` },
            { id: "e", button: "I measured with no load", lead: "With everything switched off, one phase gave", unit: "V", digits: 1, calc: g.e, why: (mine) => (now.amps < 1e-6 || now.wild ? "Check the strength of the magnet." : `With this load that would be a regulation of ${trim((100 * (mine - now.v)) / now.v)}%.`) },
          ]} />
        </details>
        <details><summary>Why does a fan pull it down more than a lamp?</summary>
          <div className="mx-two">
            <p>The coils of the generator are a reactance, so what they lose is a quarter turn ahead of the current. A lamp&apos;s current is in step with the voltage. Its loss stands sideways and hardly shortens the arrow.</p>
            <p>A fan&apos;s current is late. Its loss then points along the voltage and comes straight off it. A capacitor&apos;s current is early, and the loss turns into a gain.</p>
          </div>
          <div className="mx-maths">
            <p><b>E = V + I (Ra + jXs)</b>The arrows, added up for one phase: {trim(g.e)} V inside, {now.wild ? "–" : trim(now.v)} V outside.</p>
            <p><b>E² = (V cos φ + I Ra)² + (V sin φ ± I Xs)²</b>The closed formula. Plus is for a late current, minus for an early one.</p>
            <p><b>(E − V) / V = {now.wild ? "–" : trim(now.regulation)}%</b>The voltage regulation.</p>
            <p><b>P = 3 V I cos φ = {now.wild ? "–" : trim(now.power, 0)} W</b>This is what the water has to bring, besides the heat in the coils.</p>
          </div>
          <p className="mx-links">
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: "rubber-band" })}>Learn it by dragging</button>
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "solve", focus: "practice-synchronous_regulation" })}>Practise a question</button>
          </p>
        </details>
      </section>
    </div>
  );
}
