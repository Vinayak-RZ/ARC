import { useEffect, useMemo, useRef, useState } from "react";
import { useLayout } from "../../store.js";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value, useAnswer } from "../bench/Bench.jsx";
import { BENCH, asks, brief, inputs, opening, starts } from "../bench/fields.js";
import { Picture } from "../bench/pictures.jsx";
import { BridgePicture, Dial, Phasor, swing } from "./pictures.jsx";
import { hum } from "./sound.js";
import { CLOSE, FIRST, deflection, mystery, off } from "./model.js";
import "./measure.css";

const MODES = [...Object.keys(BENCH.bridge.kinds).map((id) => ["bridge", id]), ...Object.keys(BENCH.meter.kinds).map((id) => ["meter", id])];
const AC = new Set(["maxwell", "hay", "schering"]);

/** Hear the detector, as a lab does with headphones on an AC bridge. */
function Listen({ loud }) {
  const [on, setOn] = useState(false);
  const voice = useRef(null);
  useEffect(() => {
    if (!on) return undefined;
    voice.current = hum();
    return () => { voice.current?.close(); voice.current = null; };
  }, [on]);
  useEffect(() => { if (on) voice.current?.set(loud); }, [on, loud]);
  return <button type="button" className="chip" aria-pressed={on} onClick={() => setOn((v) => !v)}>{on ? "🔊 Listening" : "🔈 Listen"}</button>;
}

/** Measurements: balance a bridge on a part you cannot see, or stretch a meter's range. `tab` picks where you start. */
export function Measure({ tab, onNavigate }) {
  const [first] = useState(() => {
    const sent = useLayout.getState().studioPrefill;
    return { bridge: opening("bridge", sent), meter: opening("meter", sent) };
  });
  useEffect(() => useLayout.getState().setStudioPrefill(null), []);
  const [studio, setStudio] = useState(tab === "meter" ? "meter" : "bridge");
  const [picked, setPicked] = useState({ bridge: first.bridge.kindId, meter: first.meter.kindId });
  const [all, setAll] = useState({ bridge: first.bridge.all, meter: first.meter.all });
  const [truths, setTruths] = useState(FIRST);
  const [shown, setShown] = useState(false);

  const kindId = picked[studio];
  const kind = BENCH[studio].kinds[kindId];
  const values = all[studio][kindId];
  const bridge = studio === "bridge";
  const truth = bridge ? truths[kindId] : null;
  const change = (some) => setAll((a) => ({ ...a, [studio]: { ...a[studio], [kindId]: { ...a[studio][kindId], ...some } } }));
  const body = useMemo(() => JSON.stringify({ ...inputs(kind, values), ...truth, kind: kindId, skip_svg: true }), [kind, kindId, values, truth]);
  const { answer, problem, setProblem } = useAnswer(studio, kindId, body);

  const now = answer?.kindId === kindId ? answer : null;
  const balanced = bridge && now?.out.detector ? off(kindId, now.out, now.p) < CLOSE : false;
  const known = shown || balanced;

  // The hunt: timed from the first turn of a knob. Parts found without asking for the answer count.
  const [began, setBegan] = useState(null);
  const [took, setTook] = useState(null);
  const [found, setFound] = useState(0);
  // A part whose value has been seen, by asking or by finding it, is not counted again.
  const seen = useRef(new Set());
  const part = `${kindId} ${JSON.stringify(truth)}`;
  useEffect(() => {
    if (!balanced || shown || began === null || took !== null || seen.current.has(part)) return;
    seen.current.add(part);
    setTook(Math.max(1, Math.round((Date.now() - began) / 1000)));
    setFound((n) => n + 1);
  }, [balanced]);
  const fresh = () => { setShown(false); setBegan(null); setTook(null); };
  const turn = (some) => { if (began === null) setBegan(Date.now()); change(some); };
  const go = (s, id) => { setProblem(""); fresh(); setStudio(s); setPicked((p) => ({ ...p, [s]: id })); };

  // A meter is tried out: put something through it and see where the needle goes.
  const [feed, setFeed] = useState(0.6);

  const fields = asks(kind).map((f) => (bridge ? { ...f, steps: 1000 } : f));
  const control = (f, set = change) => <Value key={`${kindId}-${f.key}`} f={f} value={values[f.key]} onChange={(v) => set({ [f.key]: v })} />;

  // Within the 1% that counts as balanced, the needle, the dots and the hum are all at rest.
  const size = bridge && now && !balanced ? deflection(now.out.detector.fraction) : 0;
  const amps = kindId === "ammeter_shunt";
  const full = !bridge && now ? now.p[amps ? "i_range" : "v_range"] : 0;
  const unit = amps ? "A" : "V";

  return (
    <div className="ms">
      <StudioStage subject="measure" title="Measurements">
        <div className="bn-kinds" role="group" aria-label="What to study">
          {MODES.map(([s, id]) => <button key={id} type="button" className={s === studio && id === kindId ? "chip is-pressed" : "chip"} aria-pressed={s === studio && id === kindId} onClick={() => go(s, id)}>{BENCH[s].kinds[id].name}</button>)}
        </div>
      </StudioStage>
      <div className={`ms-stage${problem ? " is-stale" : ""}`} data-subject="measure">
        {bridge ? (
          <p className={`ms-goal${took !== null ? " is-won" : ""}`} role="status">
            {took !== null ? `★ Found it in ${took} s.` : "A part is hidden in the bridge. Turn until the needle stands still, and you know what it is."}
            <span>Parts found: {found}</span>
          </p>
        ) : null}
        {now ? (
          <div className="ms-top">
            <div className="ms-drawings">
              <div className="bn-picture">{bridge ? <BridgePicture kindId={kindId} out={balanced ? { ...now.out, detector: { ...now.out.detector, fraction: 0 } } : now.out} p={now.p} known={known} balanced={balanced} /> : <Picture studio={studio} kindId={kindId} out={now.out} p={now.p} onMove={change} />}</div>
              {bridge && AC.has(kindId) ? <Phasor detector={now.out.detector} balanced={balanced} /> : null}
            </div>
            <div className="ms-meter">
              {bridge
                ? <Dial zero at={swing(kindId, now.out.detector) * size} ends={["", ""]} label={balanced ? "Needle at zero" : "Needle away from zero"} />
                : <Dial at={Math.min(1.1, feed) * 2 - 1} ends={["0", brief(full, unit)]} label={`Needle reads ${brief(Number((Math.min(1.1, feed) * full).toPrecision(3)), unit)}`} />}
              <dl className="ms-read">
                {bridge ? (
                  <>
                    <div className="ms-big"><dt>Detector</dt><dd>{brief(now.out.detector.fraction < 1e-9 ? 0 : now.out.detector.volts, "V")}</dd></div>
                    <div><dt>Bridge</dt><dd>{balanced ? "Balanced" : "Not balanced"}</dd></div>
                    {kind.unknown.map(([key, name, u]) => <div key={key}><dt>{name}</dt><dd>{known ? brief(now.p[key], u) : "?"}</dd></div>)}
                  </>
                ) : kind.tell.map(([name, value, u], i) => <div key={name} className={i ? undefined : "ms-big"}><dt>{name}</dt><dd>{brief(value(now.out, now.p), u)}</dd></div>)}
              </dl>
            </div>
          </div>
        ) : problem ? null : <div className="rv-loading" aria-busy="true" />}
        <div className="ms-knobs">
          {bridge ? fields.slice(0, kind.knobs).map((f) => control(f, turn)) : (
            <label className="ms-feed">
              <span>Put through it<b>{brief(Number((feed * full).toPrecision(3)), unit)}</b></span>
              <input type="range" min="0" max="1.5" step="0.01" value={feed} onChange={(e) => setFeed(Number(e.target.value))} />
              <small>{feed > 1 ? "Past full scale: the needle hits the stop." : "The needle shows it on the new scale."}</small>
            </label>
          )}
        </div>
        {bridge ? (
          <div className="ms-actions">
            <button type="button" className="chip" onClick={() => { fresh(); setTruths((t) => ({ ...t, [kindId]: mystery(kindId) })); }}>New mystery part</button>
            <button type="button" className="chip" aria-pressed={shown} onClick={() => { seen.current.add(part); setShown((v) => !v); }}>{shown ? "Hide the answer" : "Show the answer"}</button>
            {AC.has(kindId) ? <Listen loud={size} /> : null}
          </div>
        ) : null}
      </div>
      <div className="bn ms-work">
        <section className="bn-side" aria-label="Values">
          {bridge ? <h2 className="ms-head">The other parts</h2> : null}
          {fields.slice(bridge ? kind.knobs : 0).map((f) => control(f))}
          <button type="button" className="rv-link bn-reset" onClick={() => change(starts(kind))}>Back to the starting values</button>
        </section>
        <section className="bn-main" aria-label="Result">
          {problem ? <p className="bn-problem" role="alert">{problem}</p> : null}
          {now ? <p className="bn-say" aria-live="polite">{problem ? "" : bridge ? `${balanced ? "Balanced, to within 1%. " : ""}${kind.say}` : kind.say(now.out, now.p)}</p> : null}
          <p className="bn-foot">
            <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: kind.lesson })}>Learn it by dragging</button>
            <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "solve", focus: `practice-${kind.practise}` })}>Practise a question</button>
            <span>{now?.out.status === "verified" ? "Checked a second way with the circuit solver." : "Not checked a second way."}</span>
          </p>
        </section>
      </div>
    </div>
  );
}
