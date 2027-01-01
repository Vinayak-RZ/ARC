import { useEffect, useId, useMemo, useState } from "react";
import { parseValue } from "../../units/paramFields.js";
import { useLayout } from "../../store.js";
import { BENCH, asks, brief, fromSlider, inputs, opening, starts, toSlider } from "./fields.js";
import { Picture } from "./pictures.jsx";
import "../../explore/kit/explore.css";
import "./bench.css";
import { bcSubject, useStageTopBar } from "../../bcSubject.js";

/** One value: type it, or drag it. While the typing is not a number yet, the last good value stays. */
export function Value({ f, value, onChange }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const typed = draft === null ? null : parseValue(draft);
  const wrong = draft !== null && (typed === null || typed < f.min || typed > f.max);
  if (f.options) {
    return (
      <label className="bn-value is-choice"><span>{f.name}</span>
        <select className="rv-field" value={value} onChange={(e) => onChange(e.target.value)}>{f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </label>
    );
  }
  return (
    <div className="bn-value">
      <label htmlFor={id}>{f.name}</label>
      <span className="bn-number">
        <input id={id} type="text" inputMode="decimal" autoComplete="off" value={draft ?? String(value)} aria-invalid={wrong || undefined} aria-describedby={wrong ? `${id}-e` : undefined}
          onChange={(e) => { setDraft(e.target.value); const v = parseValue(e.target.value); if (v !== null && v >= f.min && v <= f.max) onChange(v); }} onBlur={() => setDraft(null)} />
        {f.unit ? <i>{f.unit}</i> : null}
      </span>
      <input type="range" aria-label={`${f.name}, slider`} aria-valuetext={`${value} ${f.unit}`.trim()} min={f.step === "log" ? 0 : f.min} max={f.step === "log" ? f.steps || 200 : f.max} step={f.step === "log" ? 1 : f.step} value={toSlider(f, value)} onChange={(e) => { setDraft(null); onChange(fromSlider(f, Number(e.target.value))); }} />
      {wrong ? <small id={`${id}-e`}>Between {f.min} and {f.max}{f.unit ? ` ${f.unit}` : ""}</small> : null}
    </div>
  );
}

/** The model's reply for these inputs. `answer` is the last good one: { kindId, p, out }. */
export function useAnswer(studio, kindId, body) {
  const [answer, setAnswer] = useState(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const r = await fetch(`/api/syllabus/${studio}`, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: stop.signal });
        const out = await r.json();
        if (!r.ok || out.ok === false) setProblem(out.error || "These values do not work together.");
        else { setProblem(""); setAnswer({ kindId, p: JSON.parse(body), out }); }
      } catch (e) {
        if (e.name !== "AbortError") setProblem("Arc is not answering. Check that it is still running.");
      }
    }, 60);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [studio, kindId, body]);
  return { answer, problem, setProblem };
}

/** A small studio: values on the left, what they lead to on the right. `studio` is a key of BENCH. `only` shows one of its studies, under a stage of the caller's own, and `kept` (a ref) holds the values while it is away. */
export function Bench({ studio, only, kept, onNavigate, extra }) {
  const { title, kinds } = BENCH[studio];
  const ids = Object.keys(kinds);
  const [first] = useState(() => opening(studio, useLayout.getState().studioPrefill));
  const [picked, setKindId] = useState(first.kindId);
  const kindId = only || picked;
  const [all, setAll] = useState(kept?.current || first.all);
  if (kept) kept.current = all;
  // Sent values are used once: opening the studio again later starts from its own values.
  useEffect(() => useLayout.getState().setStudioPrefill(null), []);
  const kind = kinds[kindId];
  const values = all[kindId];
  const change = (some) => setAll((a) => ({ ...a, [kindId]: { ...a[kindId], ...some } }));
  const body = useMemo(() => JSON.stringify({ ...inputs(kind, values), ...(ids.length > 1 ? { kind: kindId } : {}), skip_svg: true }), [kind, kindId, values, ids.length]);

  const { answer, problem, setProblem } = useAnswer(studio, kindId, body);

  const subjectKey = bcSubject(studio);
  useEffect(useStageTopBar(subjectKey), [subjectKey]);
  const now = answer?.kindId === kindId ? answer : null;
  return (
    <div className="bn">
      {only ? null : <div className="bn-bc-header" data-subject={subjectKey}>
        <h1>{title}</h1>
        {extra}
        {ids.length > 1 ? (
          <div className="bn-kinds" role="group" aria-label="What to study">
            {ids.map((k) => <button key={k} type="button" className={k === kindId ? "chip is-pressed" : "chip"} aria-pressed={k === kindId} onClick={() => { setProblem(""); setKindId(k); }}>{kinds[k].name}</button>)}
          </div>
        ) : null}
      </div>}
      <section className="bn-side" aria-label="Values">
        {asks(kind).map((f) => <Value key={`${kindId}-${f.key}`} f={f} value={values[f.key]} onChange={(v) => change({ [f.key]: v })} />)}
        <button type="button" className="rv-link bn-reset" onClick={() => change(starts(kind))}>Back to the starting values</button>
      </section>
      <section className={`bn-main${problem ? " is-stale" : ""}`} aria-label="Result">
        {problem ? <p className="bn-problem" role="alert">{problem}</p> : null}
        {now ? (
          <>
            <dl className="bn-tell">
              {kind.tell.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{brief(value(now.out, now.p), unit)}</dd></div>)}
            </dl>
            <p className="bn-say" aria-live="polite">{problem ? "" : kind.say(now.out, now.p)}</p>
            <div className="bn-picture"><Picture studio={studio} kindId={kindId} out={now.out} p={now.p} onMove={change} /></div>
          </>
        ) : problem ? null : <div className="rv-loading" aria-busy="true" />}
        <p className="bn-foot">
          <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: kind.lesson })}>Learn it by dragging</button>
          <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "solve", focus: `practice-${kind.practise}` })}>Practise a question</button>
          <span>Worked out from the usual formulas. Not checked a second way.</span>
        </p>
      </section>
    </div>
  );
}
