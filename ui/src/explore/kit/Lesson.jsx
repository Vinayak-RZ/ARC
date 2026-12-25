import { useContext, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Tex } from "../../slots/control_studio/Tex.jsx";
import { LessonId, markDone, stepsDone, useDone } from "../progress.js";
import "./explore.css";

/** A labelled slider. `shown` is the value with its unit, as the student reads it. */
export function Slider({ label, value, shown, onChange, ...range }) {
  return (
    <label className="cx-slider">
      <span>{label}</span>
      <input type="range" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={shown} {...range} />
      <output>{shown}</output>
    </label>
  );
}

/** Two to four named choices. `options` is [[value, label], ...]. */
export function Choice({ label, value, options, onChange }) {
  return (
    <div className="cx-slider is-choice">
      <span>{label}</span>
      <div className="rv-segmented" role="group" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

function Picture({ title, chart }) {
  return (
    <figure>
      <figcaption>{title}</figcaption>
      {chart}
    </figure>
  );
}

function Step({ step, note, onSolved }) {
  const v = step.use();
  useEffect(() => { if (v.goal.done) onSolved(); }, [v.goal.done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className={`cx-pictures${v.right ? "" : " is-single"}`}>
        <Picture {...v.left} />
        {v.right ? <Picture {...v.right} /> : null}
      </div>
      {v.controls ? <div className="cx-controls">{v.controls}</div> : null}
      <p className={`cx-say is-${v.say.tone}`} aria-live="polite" data-testid="cx-say">{v.say.text}</p>
      <p className={`cx-goal${v.goal.done ? " is-done" : ""}`} data-testid="cx-goal">
        <strong>{v.goal.done ? <><Check size={15} aria-hidden /> Done</> : "Try this"}</strong> {v.goal.text}
      </p>
      <details className="cx-why">
        <summary>Show the maths</summary>
        <dl>
          {v.why.map(([name, tex, text]) => (
            <div key={name}><dt>{name}</dt><dd><Tex tex={tex} plain={name} /><span>{text}</span></dd></div>
          ))}
        </dl>
        <p>{note || "These numbers are worked out in your browser and are unchecked."}</p>
      </details>
    </>
  );
}

/**
 * A short lesson: a few steps, each one question with one or two pictures.
 * A step is { id, tab, q, intro, use }, where use() is a hook returning
 * { left: {title, chart}, right?: {title, chart}, controls?, say: {tone, text}, goal: {text, done}, why: [[name, tex, text]] }.
 * tone is "good", "warn" or "bad".
 */
export function Lesson({ steps, note, onDone }) {
  const [i, setI] = useState(0);
  const step = steps[i];
  const lesson = useContext(LessonId);
  const solved = stepsDone(useDone(), lesson);
  return (
    <div className="cx-inner">
      <nav className="cx-steps" aria-label="Steps">
        {steps.map((s, n) => (
          <button key={s.id} type="button" aria-current={n === i ? "step" : undefined} onClick={() => setI(n)}>
            <span>{solved.includes(s.id) && n !== i ? <Check size={13} strokeWidth={2.5} aria-label="Solved, step" /> : n + 1}</span>{s.tab}
          </button>
        ))}
      </nav>
      <header className="cx-head">
        <h2>{step.q}</h2>
        <p>{step.intro}</p>
      </header>
      <Step key={step.id} step={step} note={note} onSolved={() => markDone(lesson, step.id, steps.length)} />
      <footer className="cx-foot">
        {i > 0 ? <button type="button" className="button-secondary" onClick={() => setI(i - 1)}><ArrowLeft size={15} aria-hidden /> Back</button> : <span />}
        {i < steps.length - 1 ? (
          <button type="button" className="button-primary" onClick={() => setI(i + 1)}>Next: {steps[i + 1].q} <ArrowRight size={15} aria-hidden /></button>
        ) : onDone ? (
          <button type="button" className="button-primary" onClick={onDone}>More lessons <ArrowRight size={15} aria-hidden /></button>
        ) : null}
      </footer>
    </div>
  );
}
