import { useEffect, useMemo, useState } from "react";
import { useLayout } from "../../store.js";
import { StudioStage } from "../../components/StudioStage.jsx";
import { Value, useAnswer } from "../bench/Bench.jsx";
import { BENCH, asks, brief, inputs, opening, starts } from "../bench/fields.js";
import { Picture } from "../bench/pictures.jsx";
import { BridgePicture, Phasor } from "./pictures.jsx";
import { CLOSE, FIRST, mystery, off } from "./model.js";
import "./measure.css";

const MODES = [...Object.keys(BENCH.bridge.kinds).map((id) => ["bridge", id]), ...Object.keys(BENCH.meter.kinds).map((id) => ["meter", id])];
const AC = new Set(["maxwell", "hay", "schering"]);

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
  const go = (s, id) => { setProblem(""); setShown(false); setStudio(s); setPicked((p) => ({ ...p, [s]: id })); };

  const fields = asks(kind).map((f) => (bridge ? { ...f, steps: 1000 } : f));
  const control = (f) => <Value key={`${kindId}-${f.key}`} f={f} value={values[f.key]} onChange={(v) => change({ [f.key]: v })} />;

  return (
    <div className="ms">
      <StudioStage subject="measure" title="Measurements">
        <div className="bn-kinds" role="group" aria-label="What to study">
          {MODES.map(([s, id]) => <button key={id} type="button" className={s === studio && id === kindId ? "chip is-pressed" : "chip"} aria-pressed={s === studio && id === kindId} onClick={() => go(s, id)}>{BENCH[s].kinds[id].name}</button>)}
        </div>
        {now ? (
          <dl className="ms-read">
            {bridge ? (
              <>
                <div className="ms-big"><dt>Detector</dt><dd>{brief(now.out.detector.fraction < 1e-9 ? 0 : now.out.detector.volts, "V")}</dd></div>
                <div><dt>Bridge</dt><dd>{balanced ? "Balanced" : "Not balanced"}</dd></div>
                {kind.unknown.map(([key, name, unit]) => <div key={key}><dt>{name}</dt><dd>{known ? brief(now.p[key], unit) : "?"}</dd></div>)}
              </>
            ) : kind.tell.map(([name, value, unit], i) => <div key={name} className={i ? undefined : "ms-big"}><dt>{name}</dt><dd>{brief(value(now.out, now.p), unit)}</dd></div>)}
          </dl>
        ) : null}
      </StudioStage>
      <div className="bn ms-work">
        <section className="bn-side" aria-label="Values">
          {bridge ? (
            <>
              <h2 className="ms-head">Turn until the detector reads nothing</h2>
              {fields.slice(0, kind.knobs).map(control)}
              <h2 className="ms-head">The other parts</h2>
              {fields.slice(kind.knobs).map(control)}
            </>
          ) : fields.map(control)}
          <button type="button" className="rv-link bn-reset" onClick={() => change(starts(kind))}>Back to the starting values</button>
        </section>
        <section className={`bn-main${problem ? " is-stale" : ""}`} aria-label="Result">
          {problem ? <p className="bn-problem" role="alert">{problem}</p> : null}
          {now ? (
            <>
              <p className="bn-say" aria-live="polite">{problem ? "" : bridge ? `${balanced ? "Balanced, to within 1%. " : ""}${kind.say}` : kind.say(now.out, now.p)}</p>
              {bridge ? (
                <>
                  <div className="ms-actions">
                    <button type="button" className="chip" onClick={() => { setShown(false); setTruths((t) => ({ ...t, [kindId]: mystery(kindId) })); }}>New mystery part</button>
                    <button type="button" className="chip" aria-pressed={shown} onClick={() => setShown((v) => !v)}>{shown ? "Hide the answer" : "Show the answer"}</button>
                  </div>
                  <div className="ms-drawings">
                    <div className="bn-picture"><BridgePicture kindId={kindId} out={now.out} p={now.p} known={known} balanced={balanced} /></div>
                    {AC.has(kindId) ? <Phasor detector={now.out.detector} balanced={balanced} /> : null}
                  </div>
                </>
              ) : <div className="bn-picture"><Picture studio={studio} kindId={kindId} out={now.out} p={now.p} onMove={change} /></div>}
            </>
          ) : problem ? null : <div className="rv-loading" aria-busy="true" />}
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
