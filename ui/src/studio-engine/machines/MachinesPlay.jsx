import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Curve } from "./Curve.jsx";
import { MotorFigure } from "./MotorFigure.jsx";
import { Circuit, LabNumber, Typed } from "./Parts.jsx";
import { fitting } from "./figure.js";
import { EXAMPLES, METALS, START, advance, at, derive, fix, inertia, rest, settle, trim } from "./motor.js";
import { sessionName, useChecked, useSession } from "./useSession.js";
import { curveSentence, rotorSentence, sentence, supplySentence } from "./words.js";

const TAU = 2 * Math.PI;
const SLOW = 50; // turning is drawn this many times slower
const SWAP_MS = 1500, TRACE_S = 12;
const STANDING = { torque: 0, current: 0, rotorCurrent: 0, efficiency: 0 };
const ease = (x) => x * x * (3 - 2 * x);

/* Whether it is switched off, or stands still under a load it could only carry once running. Arc's state does not say, so this tab remembers. */
const memoryKey = (name) => `arc-machines-motor:${name}`;
function remembered(name) {
  try { return JSON.parse(sessionStorage.getItem(memoryKey(name))) || {}; } catch { return {}; }
}
function remember(name, how) {
  try { sessionStorage.setItem(memoryKey(name), JSON.stringify(how)); } catch { /* no storage: it starts running */ }
}

function useCalm() {
  const query = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  const [calm, setCalm] = useState(query.matches);
  useEffect(() => { const read = () => setCalm(query.matches); query.addEventListener("change", read); return () => query.removeEventListener("change", read); }, [query]);
  return calm;
}

const SAYS = { verified: "Verified", unchecked: "Unchecked", checking: "Checking", changing: "Changing", off: "Switched off" };
function Mark({ status }) {
  return (
    <span className="mx-mark" data-status={status}>
      {status === "verified" ? <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9.5l4 4 8-9" /></svg> : null}{SAYS[status]}
    </span>
  );
}

function Rotor({ metal, r2, pressed, disabled, onClick }) {
  return (
    <button type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill={metal.id === "aluminium" ? "var(--m2)" : `var(--metal-${metal.id})`} /><circle r="27" className="m7" />{Array.from({ length: 14 }, (_, i) => <rect key={i} className="m6" x="32" y="-4" width="11" height="8" rx="4" transform={`rotate(${(i * 360) / 14})`} />)}<circle r="10" className="m0" /></svg>
      {metal.name}<small>{trim(r2, 2)} Ω</small>
    </button>
  );
}

/** The induction motor lifts things on a rope. `stage` draws the coloured bar above it, with a note in it. `sent` holds values another page asked for. */
export function MachinesPlay({ stage, sent, onSent, onNavigate }) {
  const calm = useCalm();
  const figure = useRef(null), trace = useRef(null), floor = useRef(null), swapTitle = useRef(null);
  const [running] = useState(() => settle(derive(START).c, START.load_nm).rpm); // shown until the shared motor arrives
  const sim = useRef({ rpm: running, lost: 0.9, field: -TAU / 4, pen: [[-TRACE_S, running]], clock: 0, swapAt: 0, seen: true }).current;
  const [rpm, setRpm] = useState(running);
  const [on, setOn] = useState(true);
  const [swap, setSwap] = useState(null); // the rotor going in: { id, name, r2, from }
  const [hand, setHand] = useState(null); // the speed a finger holds it at
  const [lamp, setLamp] = useState(false);
  const [pulled, setPulled] = useState(null); // what hangs there although it weighs something else: { id, load }
  const [slid, setSlid] = useState(null);

  const go = (n) => { sim.rpm = n; setRpm(n); };
  const jump = (doc) => { const x = derive(doc); go(x.chosen ?? settle(x.c, doc.load_nm)?.rpm ?? 0); };
  const [name] = useState(sessionName);
  const [before] = useState(() => (sent ? {} : remembered(name)));
  const session = useSession(name, (doc, first) => {
    setSlid(null);
    if (!first) return;
    jump(doc);
    if (before.off) setOn(false);
    if (before.off || (before.still && doc.speed_rpm === null && doc.slip === null && !rest(derive(doc).c, 0, doc.load_nm))) go(0);
    sim.pen = [[-TRACE_S, sim.rpm]];
  });
  const { doc, server, online, notice, edit, act } = session;
  useEffect(() => { if (sent) { edit(sent); onSent(); } }, []); // once, not again after a look at another machine

  const d = useMemo(() => derive(doc), [doc]);
  const runs = on && !swap;
  const held = runs ? hand ?? d.chosen : null;
  const speed = held ?? rpm, slip = 1 - speed / d.ns;
  const a = runs ? at(d.c, slip) : STANDING;
  const load = held === null ? doc.load_nm : Math.max(0, a.torque);
  const max = Math.max(d.loadMax, Math.ceil((server?.load_nm || 0) / 10) * 10);
  const goal = runs && held === null ? rest(d.c, speed, load) : null;
  const stalled = runs && held === null && !goal && speed < 0.5;
  const still = held === null && !goal;
  useEffect(() => { if (server) remember(name, { off: !on, still }); }, [Boolean(server), on, still]);
  const settled = held !== null || stalled || (goal !== null && speed === goal.rpm);
  const checked = useChecked(session, settled ? slip : null);
  const status = !runs ? "off" : !settled ? "changing" : online ? "checking" : "unchecked";
  const reading = (key, value) => checked?.[key] ?? { value, status };
  const moment = { d, rpm: speed, load, torque: a.torque, on, swap: swap?.name, hand: hand !== null, held: held !== null, stalled, goal, slid };
  const words = sentence(moment);

  const now = useRef({});
  now.current = { d, load, on, runs, swap, held, lamp, calm, edit };

  /** Turn the drawing to where the field and the rotor are now. */
  const turn = () => {
    const { d: x, runs: live } = now.current, s = 1 - sim.rpm / x.ns, q = live ? at(x.c, s) : STANDING, full = at(x.c, 1);
    figure.current?.turn({ field: sim.field, lost: sim.lost, stator: Math.min(1, (q.current / full.current) * 1.6), bars: Math.min(1, (2.7 * q.rotorCurrent) / full.rotorCurrent), lag: Math.atan((s * x.c.x2) / x.c.r2) });
  };
  // The speed of the last seconds, as a pen recorder would draw it.
  const record = (dt) => {
    const { pen } = sim, top = Math.max(now.current.d.ns, now.current.d.homeNs);
    sim.clock += dt;
    pen.push([sim.clock, sim.rpm]);
    while (pen.length > 1 && pen[1][0] < sim.clock - TRACE_S) pen.shift();
    const skip = Math.max(1, Math.floor(pen.length / 240));
    trace.current?.setAttribute("d", pen.filter((_, i) => i % skip === 0 || i === pen.length - 1).map(([t, n], i) => `${i ? "L" : "M"}${(480 * (1 - Math.min(TRACE_S, sim.clock - t) / TRACE_S)).toFixed(1)} ${(58 - 54 * Math.min(1, Math.max(0, n / top))).toFixed(1)}`).join(""));
  };
  const swapStep = (t) => {
    const { swap: s } = now.current, u = Math.min(1, (t - sim.swapAt) / SWAP_MS);
    if (u >= 0.55 && !sim.fitted) { sim.fitted = true; edit({ r2_ohm: s.r2 }); }
    figure.current?.rotor(u < 0.55 ? s.from : s.id, u < 0.2 ? 0 : u < 0.55 ? ease((u - 0.2) / 0.35) : 1 - ease((u - 0.55) / 0.45));
    if (u >= 1) { sim.rpm = 0; sim.lost = 0; setSwap(null); setOn(true); }
  };

  // Leaving before the new rotor is in: it is fitted all the same. A layout effect, so that it comes before the session sends its last edit.
  useLayoutEffect(() => {
    const finish = () => { const { swap: s } = now.current; if (s && !sim.fitted) { sim.fitted = true; edit({ r2_ohm: s.r2 }); } };
    window.addEventListener("pagehide", finish);
    return () => { window.removeEventListener("pagehide", finish); finish(); };
  }, []);

  useEffect(() => {
    if (calm) return undefined;
    const watch = new IntersectionObserver(([e]) => { sim.seen = e.isIntersecting; });
    watch.observe(floor.current);
    let last = performance.now();
    let id = requestAnimationFrame(function tick(t) {
      const dt = Math.min(0.05, Math.max(0, t - last) / 1000), { d: x, load: l, runs: live, swap: s, held: h, lamp: frozen } = now.current;
      last = t;
      if (!document.hidden) {
        if (h !== null) sim.rpm = h;
        else if (live) sim.rpm = advance(x.c, sim.rpm, l, dt);
        else sim.rpm = Math.max(0, sim.rpm - x.ns * (s ? 10 : 2.4) * dt); // a brake, as every hoist has
        if (s) swapStep(t);
        const w = ((x.ns / 60) * TAU) / SLOW, share = 1 - sim.rpm / x.ns;
        if (live) { if (!frozen) sim.field += w * dt; sim.lost = (sim.lost + w * share * dt) % TAU; } else sim.field += w * (1 - share) * dt;
        record(dt);
        if (sim.seen) turn();
        setRpm(sim.rpm);
      }
      id = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(id); watch.disconnect(); };
  }, [calm]);
  // With reduced motion the motor is simply there, and the wedge shows how far the rotor falls behind in five turns of the field.
  useLayoutEffect(() => {
    if (!calm) return;
    go(held ?? (on ? rest(d.c, sim.rpm, load)?.rpm ?? 0 : 0));
    sim.field = -TAU / 4;
    sim.lost = on ? Math.min(0.999, Math.max(0, 1 - sim.rpm / d.ns) * 5) * TAU : 0;
    turn();
  }, [calm, d, load, on, held]);

  const free = d.chosen === null ? {} : { follow_load: true };
  const setLoad = (v, id) => {
    const to = Math.min(max, Math.max(0, Math.round(v * 100) / 100));
    setSlid(null);
    setPulled(id ? { id, load: to } : null);
    edit({ load_nm: to, ...free });
  };
  const thing = pulled && pulled.load === load ? pulled.id : fitting(load);
  const power = () => { setSlid(null); setOn(!on); if (on) { if (d.chosen !== null) edit(free); } else sim.lost = 0; };
  const fit = (metal) => {
    const r2 = Number((metal.k * d.home.r2).toFixed(3));
    setSlid(null);
    if (calm) { sim.rpm = 0; setOn(true); edit({ r2_ohm: r2, ...free }); return; }
    if (d.chosen !== null) edit(free);
    Object.assign(sim, { swapAt: performance.now(), fitted: false });
    setSwap({ id: metal.id, name: metal.name.toLowerCase(), r2, from: d.metal });
  };
  /** The shaft is free again, with the load it was just holding. Left of the peak 3 N·m more tips it over. */
  const letGo = (from) => {
    const far = from < d.peak.rpm - 0.5, pull = Math.max(0, at(d.c, 1 - from / d.ns).torque);
    go(Math.max(0, from));
    setSlid(far ? Math.round(from) : null);
    setHand(null);
    edit({ load_nm: Math.round(pull * 100) / 100 + (far ? 3 : 0), follow_load: true });
  };
  const holdByHand = (n) => { setOn(true); setSlid(null); setHand(n); };
  const history = async (step) => {
    const after = await act(step);
    if (!after) return;
    setSwap(null); setSlid(null); setPulled(null);
    // Back to how it was. It may have been running with a load that it cannot start from rest.
    const x = derive(after);
    if (on && x.chosen === null && !rest(x.c, sim.rpm, after.load_nm)) jump(after);
  };
  const open = async (example) => {
    const after = await act("example", { example });
    if (!after) return;
    setSwap(null); setSlid(null); setPulled(null); setHand(null); setOn(true);
    jump(after);
  };
  useEffect(() => {
    const onKey = (e) => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.repeat || e.target.closest?.("input[type=text]") || !["z", "y"].includes(key)) return;
      e.preventDefault();
      keys.current(key === "y" || e.shiftKey ? "redo" : "undo");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const keys = useRef(history);
  keys.current = history;

  const shown = { rpm: reading("speed_rpm", speed), torque: reading("torque_nm", a.torque), current: reading("current_a", a.current), slip: reading("slip", runs ? slip : 0), eff: reading("efficiency_pct", a.efficiency) };
  const light = Math.min(80, d.peak.torque * 0.5);
  const behind = Math.round(d.ns) - Math.round(speed);
  const METERS = [
    ["Torque", "N·m", trim(shown.torque.value), "The pull at the shaft", shown.torque],
    ["Current", "A", shown.current.value.toFixed(1), stalled ? `${(a.current / settle(d.c, light).current).toFixed(1)} times what ${trim(light)} N·m takes. It would overheat.` : "In each supply wire", shown.current],
    ["Slip", "%", fix(shown.slip.value * 100, 1), behind < 0 ? `${-behind} turns a minute ahead of the field` : `${runs ? behind : 0} turns a minute behind the field`, shown.slip],
    ["Efficiency", "%", shown.eff.value === null ? "–" : fix(shown.eff.value, 1), slip < 0 && runs ? "Electric power out for shaft power in" : "Power out for power in", shown.eff],
  ];
  const note = !online ? "Arc is not answering. The motor still runs, but nothing is checked or saved." : notice;
  const view = { on: runs, lamp, metal: swap ? swap.from : d.metal, swapping: Boolean(swap), share: Math.min(1, load / max), load, max, thing, label: trim(load, load < 100 ? 1 : 0), words: `${trim(load)} newton metres. ${words}`, sunk: load <= 0 || speed >= d.peak.rpm ? 0 : d.peak.rpm < 1 ? Number(speed < 1) : 1 - Math.max(0, speed) / d.peak.rpm };

  return (
    <div className="mx">
      {stage(note)}
      <section className="mx-floor" ref={floor} aria-label="Induction motor">
        {/* The motor stays on screen while the left side scrolls. */}
        <div className="mx-machine"><MotorFigure figure={figure} view={view} calm={calm} onHang={(id, n) => setLoad(n, id)} onPull={(v) => setLoad(v, thing)} onCut={() => setLoad(0)} /></div>
        <div className="mx-side">
          <section className="mx-part is-first" aria-label="Lift it">
            <p className="mx-speed"><b data-testid="mx-speed">{fix(shown.rpm.value)}</b><span>turns a minute <Mark status={shown.rpm.status} /></span></p>
            <p className="mx-say" aria-live="polite">{words}</p>
            {calm ? null : <div className="mx-trace" aria-hidden="true"><svg viewBox="0 0 480 60" preserveAspectRatio="none"><path className="base" d="M0 60H480" /><path ref={trace} className="run" /></svg><span>Speed, last {TRACE_S} seconds</span></div>}
            <div className="mx-ctl is-load">
              <div className="mx-ctl-top"><span>Load on the rope</span><Typed label="Load on the rope" value={load} unit="N·m" min={0} max={max} digits={2} onSet={(v) => setLoad(v)} /></div>
              <input className="mx-slider" type="range" aria-label="Load on the rope, slider" min="0" max={max} step="1" value={load} aria-valuetext={`${trim(load)} newton metres`} onChange={(e) => setLoad(Number(e.target.value))} />
            </div>
            <div className="mx-go">
              <button type="button" className="mx-btn is-white is-big" disabled={Boolean(swap)} onClick={power}>{on ? "Stop" : "Start"}</button>
              <button type="button" className="mx-link" onClick={() => { swapTitle.current.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); swapTitle.current.focus({ preventScroll: true }); }}>Swap the rotor ↓</button>
            </div>
            <p className="mx-slow">{calm ? "Motion is off. The yellow wedge shows how far the rotor falls behind in five turns of the field." : `Turning is drawn ${SLOW} times slower. The speed changes in real time.`} On this drum 1 kg pulls about 1 N·m.</p>
          </section>

          <section className="mx-part" aria-labelledby="mx-h-swap">
            <h2 id="mx-h-swap" ref={swapTitle} tabIndex={-1}>Swap the rotor</h2>
            <p className="mx-lead">The line is how hard it pulls at each speed. You can drag the point too.</p>
            <div>
              <Curve d={d} load={load} rpm={speed} torque={a.torque} onHold={holdByHand} onLetGo={letGo} />
              <p className="mx-say is-curve" aria-live="polite">{curveSentence(moment)}</p>
              <div className="mx-rotors" role="group" aria-label="Rotors to fit">
                {METALS.map((q) => { const r2 = Number((q.k * d.home.r2).toFixed(3)); return <Rotor key={q.id} metal={q} r2={r2} pressed={Math.abs(doc.motor.r2_ohm - r2) < 0.0006} disabled={Boolean(swap)} onClick={() => fit(q)} />; })}
              </div>
              <div className="mx-ctl">
                <div className="mx-ctl-top"><span>Rotor resistance</span><Typed label="Rotor resistance" value={doc.motor.r2_ohm} unit="Ω" min={0.001} max={10000} digits={3} onSet={(v) => edit({ r2_ohm: v })} /></div>
                <input className="mx-slider" type="range" aria-label="Rotor resistance, slider" min="0.1" max="2.4" step="0.02" value={doc.motor.r2_ohm} aria-valuetext={`${trim(doc.motor.r2_ohm, 3)} ohms`} onChange={(e) => edit({ r2_ohm: Number(e.target.value) })} />
                <p className="mx-hint">{rotorSentence(d, doc.motor.r2_ohm)}</p>
              </div>
              <h3>Change the supply</h3>
              <div className="mx-ctl">
                <div className="mx-ctl-top"><span>Frequency</span><Typed label="Supply frequency" value={doc.motor.f_hz} unit="Hz" min={1} max={1000} onSet={(v) => edit({ f_hz: v })} /></div>
                <input className="mx-slider" type="range" aria-label="Supply frequency, slider" min="10" max="75" step="1" value={doc.motor.f_hz} aria-valuetext={`${trim(doc.motor.f_hz)} hertz`} onChange={(e) => edit({ f_hz: Number(e.target.value) })} />
                <div className="mx-seg" role="group" aria-label="Supply voltage">
                  <button type="button" aria-pressed={doc.v_follows_f} onClick={() => edit({ v_follows_f: true })}>Voltage follows</button><button type="button" aria-pressed={!doc.v_follows_f} onClick={() => edit({ v_follows_f: false })}>Voltage stays</button>
                </div>
                <p className="mx-hint">{supplySentence(d, doc.motor)}</p>
              </div>
              <div className="mx-pick">
                <span>Hold it at</span><Typed label="Hold it at, turns a minute" value={Math.round(speed)} min={0} max={Math.floor(d.ns)} digits={0} onSet={(v) => { setOn(true); setSlid(null); edit({ speed_rpm: v }); }} /><span>turns a minute</span>
                {d.chosen !== null && runs ? <button type="button" className="mx-btn is-white" onClick={() => letGo(speed)}>Let go</button> : null}
              </div>
            </div>
            <div className="mx-acts">
              <button type="button" className="mx-btn is-line" disabled={!server?.can_undo && session.saved} onClick={() => history("undo")}>Undo</button>
              <button type="button" className="mx-btn is-line" disabled={!server?.can_redo || !session.saved} onClick={() => history("redo")}>Redo</button>
              <button type="button" className="mx-btn is-line" onClick={() => open(d.base)}>Reset</button>
            </div>
          </section>

          <section className="mx-part" aria-labelledby="mx-h-slip">
            <h2 id="mx-h-slip">Freeze the field</h2>
            <p className="mx-lead">A lamp that blinks in step with the field makes it look still. The rotor creeps backwards. That creep is the slip.</p>
            <div className="mx-sum">
              <div><b>{Math.round(d.ns)}</b><span>field</span></div><div><b><i>−</i>{fix(speed)}</b><span>rotor</span></div><div className="is-hi"><b><i>=</i>{fix(behind)}</b><span>lost every minute</span></div>
            </div>
            <button type="button" className="mx-btn is-white is-big" aria-pressed={lamp} onClick={() => { if (!lamp) sim.field = -TAU / 4; setLamp(!lamp); }}>{lamp ? "Switch the lamp off" : "Switch the lamp on"}</button>
          </section>

          <section className="mx-part" aria-labelledby="mx-h-read">
            <h2 id="mx-h-read">Meters</h2>
            <dl className="mx-meters">
              {METERS.map(([name, unit, value, what, { status: s, reason }]) => <div key={name}><dt>{name}</dt><dd className="value">{value} <small>{unit}</small></dd><dd className="what">{s === "unchecked" && reason ? reason : what}</dd><dd><Mark status={s} /></dd></div>)}
            </dl>
            <p className="mx-hint"><b>Verified</b> means two different methods agree on the working. The circuit is still a model of the motor: it leaves out friction and iron losses, so a real one does a little worse.</p>
          </section>
        </div>
      </section>

      <section className="mx-read" aria-labelledby="mx-h-circuit">
        <h2 id="mx-h-circuit">Change the parts inside</h2>
        <p>One of the three phases, as a circuit. Type a new value and the motor above changes. R2 / slip is the part that moves with the load.</p>
        <Circuit motor={doc.motor} c={d.c} slip={slip} onSet={edit} />
      </section>

      <section className="mx-read is-more" aria-label="More">
        <details><summary>Check a lab number</summary><LabNumber d={d} load={load} /></details>
        <details><summary>Load a course motor</summary>
          <div className="mx-seg is-ink is-tall" role="group" aria-label="Course motors">
            {[["400v_50hz", "Arc's sample motor"], ["460v_60hz", "Reference motor"]].map(([id, name]) => { const { motor: m } = EXAMPLES[id]; return <button key={id} type="button" aria-pressed={d.base === id} onClick={() => open(id)}>{name}<small>{m.v_line_v} V, {m.f_rated_hz} Hz</small></button>; })}
          </div>
        </details>
        <details><summary>Why does it stall?</summary>
          <div className="mx-two">
            <p>The field sweeps past the bars of the rotor and drives a current in them. That current is what pulls. With no slip there is no current, and no pull.</p>
            <p>Add weight and the rotor slips more, so more current flows and it pulls harder. This works up to the peak. Past it the rotor current lags too far behind the field, so slipping more gives less pull. The load wins and the motor stops.</p>
          </div>
          <div className="mx-maths">
            <p><b>s = ({Math.round(d.ns)} − {fix(speed)}) / {Math.round(d.ns)} = {slip.toFixed(4)}</b>Slip: the part of the field's speed that the rotor loses.</p>
            <p><b>T = 3 I² (R2 / s) / ω</b>Here I is the rotor current, {a.rotorCurrent.toFixed(1)} A, and ω is the field's speed, {((TAU * d.ns) / 60).toFixed(1)} rad/s. That gives {trim(a.torque)} N·m.</p>
            <p><b>s at the peak ∝ R2</b>The height of the peak does not contain R2 at all. That is why it slides and keeps its height.</p>
            <p><b>J dω/dt = T − load</b>This is how the speed changes here, with J = {inertia(d.c, load).toFixed(2)} kg·m²: {inertia(d.c, 0).toFixed(1)} for the rotor and drum, the rest for the weight on a drum of 10 cm radius.</p>
          </div>
          <p className="mx-links">
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: "induction-motor" })}>Learn it by dragging</button>
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "solve", focus: "practice-induction_torque_slip" })}>Practise a question</button>
          </p>
        </details>
      </section>
    </div>
  );
}
