import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Compare } from "./Compare.jsx";
import { EffCurve } from "./EffCurve.jsx";
import { Mark, Range, Typed, useCalm, useReach, useSize } from "./kit.jsx";
import { fix, trim } from "./numbers.js";
import { coil, onPress, zig } from "./toolkit.js";
import { createTransformer } from "./transFigure.js";
import { curveSentence, partSentence, sentence } from "./transWords.js";
import { LIMITS, LOADS, MOST, START, at, connected, inside, question, sentTransformer, share, top } from "./transformer.js";
import { reader, useServer } from "./useServer.js";
import "./transformer.css";

const WAVE = 2 * Math.PI * 50, SLOW = 100; // the mains at 50 Hz, and how much slower it is drawn

/** The transformer and its street. Tap a load to switch it, pull the copper down to load it by hand. */
function Figure({ figure, t, a, most, words, onSwitch, onLoad }) {
  const ref = useRef(null), now = useRef({});
  now.current = { x: a.x, onSwitch, onLoad };
  const go = (x) => now.current.onLoad(Math.min(MOST, Math.max(0, Math.round(x * 100) / 100)));
  useLayoutEffect(() => {
    const fig = createTransformer(ref.current), resize = new ResizeObserver(() => { fig.fit(); show.current(); }), pan = fig.parts.copper;
    figure.current = fig;
    fig.fit();
    resize.observe(ref.current);
    onPress(fig.items, (id) => now.current.onSwitch(id));
    let from = null;
    pan.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false }); // pulling the pan moves the pan, not the page
    pan.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); pan.focus({ preventScroll: true }); pan.setPointerCapture(e.pointerId); from = { y: e.clientY, x: now.current.x }; });
    pan.addEventListener("pointermove", (e) => { if (from) go(from.x + (e.clientY - from.y) / 110); });
    pan.addEventListener("lostpointercapture", () => { from = null; });
    pan.addEventListener("keydown", (e) => {
      const by = { ArrowDown: 0.05, ArrowRight: 0.05, ArrowUp: -0.05, ArrowLeft: -0.05 }[e.key], to = by ? now.current.x + by : { Home: 0, End: MOST }[e.key];
      if (to !== undefined) { e.preventDefault(); go(to); }
    });
    return () => { resize.disconnect(); figure.current = null; ref.current?.replaceChildren(); };
  }, [figure]);
  const show = useRef(() => {});
  show.current = () => figure.current?.show({ on: t.on, volts: `${trim(t.v_hv)} V in`, ratio: t.v_hv / t.v_lv, iron: a.iron, copper: a.copper, load: a.x, most, words });
  useLayoutEffect(() => show.current());
  return <svg ref={ref} className="mx-fig" role="group" preserveAspectRatio="xMidYMin meet" aria-label="Transformer with its tank and coils cut open. A yellow flux runs round the iron core and turns back and forth. Scales beside it weigh the loss in the iron against the loss in the copper. Three houses, a workshop and a car charger can be connected." />;
}

/** The circuit behind the two tests, and the values to type. */
function Circuit({ t, onSet }) {
  const box = useRef(null);
  const [w, height] = useSize(box);
  const c = inside(t), small = w < 600, high = 64, low = height - 20, x0 = small ? 24 : 40, xr = w - (small ? 20 : 60), l = small ? 46 : 92, h = (high + low) / 2, a = x0 + (xr - x0) * 0.2, b = x0 + (xr - x0) * 0.46, d = x0 + (xr - x0) * 0.66, e = x0 + (xr - x0) * 0.86, m = top(t);
  const ohm = (v) => `${Number.isFinite(v) ? trim(v, 1) : "no end of"} Ω`;
  const FIELDS = [["kva", "Rating, kVA", LIMITS.kva], ["v_hv", "High-voltage side, V", LIMITS.v_hv], ["oc_p", "Nothing connected, W", [LIMITS.oc_p[0], m.oc_p]], ["sc_p", `Output shorted at ${trim(t.sc_i, 2)} A, W`, [LIMITS.sc_p[0], m.sc_p]]];
  return (
    <>
      <div className="mx-circuit">
        <svg ref={box} role="img" aria-label="Equivalent circuit: resistance and reactance of the coils in the line, resistance and reactance of the core beside it">
          {w ? (
            <>
              <path d={`M${x0} ${high}H${a - l / 2}${zig(l, 1, 0)}H${b - l / 2}${coil(l, 1, 0)}H${xr}M${x0} ${low}H${xr}M${d} ${high}V${h - l / 2}${zig(l, 0, 1)}V${low}M${e} ${high}V${h - l / 2}${coil(l, 0, 1)}V${low}`} />
              {[[x0, high], [x0, low], [xr, high], [xr, low]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="5" />)}
              <text x={a} y={high - 24} textAnchor="middle">{small ? "Copper" : "Copper, both coils"}</text><text x={a} y={high + 36} textAnchor="middle">{ohm(c.req)}</text>
              <text x={b} y={high - 24} textAnchor="middle">Leakage</text><text x={b} y={high + 36} textAnchor="middle">{ohm(c.xeq)}</text>
              <text x={d - 22} y={h + 4} textAnchor="end">Iron</text><text x={d - 22} y={h + 27} textAnchor="end">{ohm(c.r0)}</text>
              <text x={small ? e - 8 : e + l / 8 + 12} y={small ? low - 30 : h + 4} textAnchor={small ? "end" : "start"}>{small ? "" : "Flux"}</text><text x={small ? e - 4 : e + l / 8 + 12} y={small ? low - 12 : h + 27} textAnchor={small ? "end" : "start"}>{ohm(c.x0)}</text>
            </>
          ) : null}
        </svg>
      </div>
      <div className="mx-fields">
        {FIELDS.map(([key, name, [lo, hi]]) => <div key={key}><span aria-hidden="true">{name}</span><Typed className="is-field" label={name} value={t[key]} min={lo} max={hi} digits={3} onSet={(v) => onSet({ [key]: v })} /></div>)}
      </div>
    </>
  );
}

/** The transformer feeds a street. Its state lives on this page only; Arc's model checks the numbers. */
export default function TransformerPlay({ stage, sent, kept, onNavigate }) {
  const calm = useCalm();
  const figure = useRef(null), floor = useRef(null), curveTitle = useRef(null);
  const [t, setT] = useState(() => kept.t || (sent ? sentTransformer(sent) : START));
  kept.t = t;
  const [was, setWas] = useState(null); // what was connected before everything was switched off
  const [home, setHome] = useState(0); // counts Reset, which also brings the sliders' ends back
  const sim = useRef({ wave: 1, seen: true }).current, live = useRef({});
  const a = at(t), x = a.x, words = sentence(t, a), idle = x < 1e-9, m = top(t), most = useReach(MOST, x, home); // the far end of the slider and of the curve, as a share of the rating
  live.current = { x };

  const server = useServer(question(t)), read = reader(server, true);
  const change = (values) => setT((old) => ({ ...old, ...values }));
  /** A load as a whole: what is switched on stays on, and the rest is the student's own. Below that, things go off. */
  const setShare = (to) => {
    setWas(null);
    setT((old) => {
      const want = to * old.kva, on = [...old.on];
      let sum = connected({ ...old, own: 0 });
      while (sum > want + 1e-9) { const last = on.pop(); sum -= LOADS.find((l) => l.id === last).kva; }
      return { ...old, on, own: want - sum };
    });
  };
  const press = (id) => { setWas(null); setT((old) => ({ ...old, on: LOADS.map((l) => l.id).filter((k) => (k === id ? !old.on.includes(id) : old.on.includes(k))) })); };
  const allOff = () => { if (idle && was) { change(was); setWas(null); } else { setWas({ on: t.on, own: t.own }); change({ on: [], own: 0 }); } };

  const turn = (dt) => figure.current?.turn({ wave: sim.wave, load: live.current.x, dt });
  useEffect(() => {
    if (calm) return undefined;
    const watch = new IntersectionObserver(([e]) => { sim.seen = e.isIntersecting; });
    watch.observe(floor.current);
    let before = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.05, Math.max(0, now - before) / 1000);
      before = now;
      if (!document.hidden) { sim.wave = (sim.wave + (WAVE / SLOW) * dt) % (2 * Math.PI); if (sim.seen) turn(dt); }
      id = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(id); watch.disconnect(); };
  }, [calm]);
  useLayoutEffect(() => turn(0)); // also while motion is off

  const shown = { eff: read("efficiency_pct", a.efficiency), iron: read("iron_w", a.iron), copper: read("copper_w", a.copper), given: read("p_out_w", a.given), best: read("best_load_pct", a.best * 100) };
  const watts = (v) => (v >= 10000 ? [trim(v / 1000), "kW"] : [fix(v), "W"]);
  const METERS = [
    ["Iron loss", ...watts(shown.iron.value), "Always there, as long as it is plugged in", shown.iron],
    ["Copper loss", ...watts(shown.copper.value), "Four times as much for twice the load", shown.copper],
    ["Gives", ...watts(shown.given.value), "Power that reaches the street", shown.given],
    ["Best load", fix(shown.best.value), "%", "Where iron and copper lose the same", shown.best],
  ];
  const load = connected(t), year = (a.iron * 8760) / 1000;
  const all = (offText, onText) => <button type="button" className="mx-btn is-white is-big" onClick={allOff} disabled={idle && !was}>{idle && was ? onText : offText}</button>;
  const sliders = [["Loss in the iron", "oc_p", 20, Math.min(440, m.oc_p)], [`Loss in the copper, at ${trim(t.sc_i, 2)} A`, "sc_p", 50, Math.min(470, m.sc_p)]];

  return (
    <div className="mx">
      {stage(server.online ? "" : "Arc is not answering. The transformer still works, but nothing is checked.")}
      <section className="mx-floor" ref={floor} aria-label="Transformer">
        <div className="mx-machine"><Figure figure={figure} t={t} a={a} most={most} words={`${fix(a.copper)} watts in the copper, ${fix(x * 100)} percent load`} onSwitch={press} onLoad={setShare} /></div>
        <div className="mx-side">
          <section className="mx-part is-first" aria-label="Feed the street">
            <p className="mx-speed"><b data-testid="mx-speed">{fix(shown.eff.value, 1)}</b><span>% of the power gets through <Mark status={shown.eff.status} /></span></p>
            <p className="mx-say" aria-live="polite">{words}</p>
            <div className="mx-ctl is-load">
              <div className="mx-ctl-top"><span>Connected</span><Typed label="Connected load" value={load} unit="kVA" min={0} max={Math.max(most * t.kva, load)} digits={2} onSet={(v) => setShare(v / t.kva)} /></div>
              <Range label="Connected load" low={0} high={most * t.kva} step={t.kva / 100} value={load} text={`${trim(load)} kilovolt-amperes`} fresh={home} onSet={(v) => setShare(v / t.kva)} />
            </div>
            <div className="mx-go">
              {all("All off", "Back on")}
              <button type="button" className="mx-link" onClick={() => { curveTitle.current.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); curveTitle.current.focus({ preventScroll: true }); }}>Ride the curve ↓</button>
            </div>
            <p className="mx-slow">{calm ? "Motion is off." : `The flux turns back and forth 50 times a second. It is drawn ${SLOW} times slower.`} The yellow flux is as strong with the street off as with it on.</p>
          </section>

          <section className="mx-part" aria-labelledby="tf-h-curve">
            <h2 id="tf-h-curve" ref={curveTitle} tabIndex={-1}>Ride the curve</h2>
            <p className="mx-lead">This is how much gets through at each load. Drag the point to the top and look at the scales.</p>
            <div>
              <EffCurve t={t} wide={most} onLoad={setShare} />
              <p className="mx-say is-curve" aria-live="polite">{curveSentence(t, a)}</p>
              <h3>Build it better</h3>
              {sliders.map(([name, key, lo, hi]) => (
                <div key={key} className="mx-ctl">
                  <div className="mx-ctl-top"><span>{name}</span><Typed label={name} value={t[key]} unit="W" min={LIMITS[key][0]} max={m[key]} digits={1} onSet={(v) => change({ [key]: v })} /></div>
                  <Range label={name} low={lo} high={hi} step={5} value={t[key]} text={`${trim(t[key])} watts`} fresh={home} onSet={(v) => change({ [key]: v })} />
                </div>
              ))}
              <p className="mx-hint">{t.oc_p === START.oc_p && t.sc_p === START.sc_p ? "Better steel loses less in the iron. Thicker wire loses less in the copper." : partSentence(t, a)}</p>
              <div className="mx-ctl">
                <div className="mx-ctl-top"><span>Power factor of the street</span><Typed label="Power factor of the street" value={t.pf} min={0} max={1} digits={3} onSet={(pf) => change({ pf })} /></div>
                <input className="mx-slider" type="range" aria-label="Power factor of the street, slider" min="0.5" max="1" step="0.01" value={t.pf} aria-valuetext={trim(t.pf, 2)} onChange={(e) => change({ pf: Number(e.target.value) })} />
                <p className="mx-hint">A low power factor needs the same current for less power, so the losses count for more.</p>
              </div>
            </div>
            <div className="mx-acts"><button type="button" className="mx-btn is-line" onClick={() => { setWas(null); setT(START); setHome(home + 1); }}>Reset</button></div>
          </section>

          <section className="mx-part" aria-labelledby="tf-h-night">
            <h2 id="tf-h-night">Everyone goes away</h2>
            <p className="mx-lead">The iron is pushed back and forth all the same, 50 times a second. Left plugged in with nothing connected for a year, it uses</p>
            <p className="tf-year"><b>{fix(year)}</b> kWh</p>
            <p className="mx-hint">{fix(a.iron)} W, for the 8760 hours of a year. That is why steel with a low loss pays for a transformer that is never switched off.</p>
            <div className="mx-acts">{all("Switch everything off", "Switch it back on")}</div>
          </section>

          <section className="mx-part" aria-labelledby="tf-h-read">
            <h2 id="tf-h-read">Meters</h2>
            <dl className="mx-meters">
              {METERS.map(([name, value, unit, what, { status: s, reason }]) => <div key={name}><dt>{name}</dt><dd className="value">{value} <small>{unit}</small></dd><dd className="what">{s === "unchecked" && reason ? reason : what}</dd><dd><Mark status={s} /></dd></div>)}
            </dl>
            <p className="mx-hint"><b>Verified</b> means two different methods agree: one adds up the losses, the other builds a circuit from the two tests and compares what goes in with what comes out. Both take the iron loss as the same at every load.</p>
          </section>
        </div>
      </section>

      <section className="mx-read" aria-labelledby="tf-h-circuit">
        <h2 id="tf-h-circuit">Change the parts inside</h2>
        <p>Two tests tell all of this. With nothing connected, {trim(t.oc_v)} V on the low side gives the iron loss. With the output shorted, {trim(t.sc_v)} V on the high side gives the copper loss. Type other readings and the transformer above changes. Iron and flux are seen from the low side here, copper and leakage from the high side.</p>
        <Circuit t={t} onSet={change} />
      </section>

      <section className="mx-read is-more" aria-label="More">
        <details><summary>Check a lab number</summary>
          <Compare none="" asks={[
            { id: "in", button: "I measured what goes in", lead: `With ${trim(load, 2)} kVA connected, my transformer took`, unit: "W", digits: 0, calc: a.taken, why: (mine) => (mine <= a.given ? `The street alone gets ${fix(a.given)} W, so it cannot take less. Check the power factor or the wattmeter.` : `That would be a loss of ${fix(mine - a.given)} W instead of ${fix(a.lost)}.`) },
            { id: "eff", button: "I worked out the efficiency", lead: `With ${trim(load, 2)} kVA connected, I got`, unit: "%", digits: 1, calc: a.efficiency, why: (mine) => (mine > 0 && mine < 100 ? `That would be a loss of ${fix((a.given * (100 - mine)) / mine)} W instead of ${fix(a.lost)}. Did you leave out one of the two?` : "An efficiency is between 0 and 100%.") },
          ]} />
        </details>
        <details><summary>Why is it best where both are equal?</summary>
          <div className="mx-two">
            <p>The iron loss comes from turning the flux round, and the voltage sets the flux. The voltage is always there, so this loss is too. At light load it is shared by very little useful power.</p>
            <p>The copper loss comes from the current. Twice the current loses four times as much. At heavy load it grows faster than the power that gets through. In between, where both are the same, the share that is lost is smallest.</p>
          </div>
          <div className="mx-maths">
            <p><b>P = x² × {trim(a.full)} W = {trim(a.copper)} W</b>The copper loss at x = {trim(x, 2)} of the full load.</p>
            <p><b>η = {fix(a.given)} / ({fix(a.given)} + {fix(a.iron)} + {fix(a.copper)})</b>What comes out, divided by what goes in: {fix(a.efficiency, 2)}%.</p>
            <p><b>x = √({trim(a.iron)} / {trim(a.full)}) = {trim(a.best, 3)}</b>The best load. There x² times the full copper loss is the iron loss.</p>
            <p><b>{trim(t.v_hv)} V / {trim(t.v_lv)} V = {trim(t.v_hv / t.v_lv, 2)}</b>The high side has this many turns for each turn of the low side, and carries that much less current.</p>
          </div>
          <p className="mx-links">
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: "transformer" })}>Learn it by dragging</button>
            <button type="button" className="mx-link" onClick={() => onNavigate?.({ view: "solve", focus: "practice-transformer_oc_sc" })}>Practise a question</button>
          </p>
        </details>
      </section>
    </div>
  );
}
