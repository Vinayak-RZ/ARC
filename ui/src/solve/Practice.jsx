import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { MascotState } from "../components/MascotState.jsx";
import { findThe, showQuantity } from "../formatAnswer.js";
import { lessonsForTopic } from "../explore/registry.js";
import { FormulaList } from "../revision/Formulas.jsx";
import { parseValue } from "../units/paramFields.js";
import { noteAnswer } from "./again.js";

const fresh = () => Math.floor(Math.random() * 1e6);
const pickFrom = (kinds, not) => { const rest = kinds.filter((k) => k !== not); return rest[Math.floor(Math.random() * rest.length)] || not; };

/** One kind of question after another, or a mix of `only` (all kinds, if empty). The answer stays with Arc until it is found or asked for. */
export function Practice({ forms, kind, only = [], onNavigate }) {
  const [kinds] = useState(() => { const all = forms.filter((f) => f.practice).map((f) => f.id); const some = all.filter((id) => only.includes(id)); return some.length ? some : all; });
  const missed = useRef(false);
  const [q, setQ] = useState(() => ({ id: kind || pickFrom(kinds), seed: fresh() }));
  const [asked, setAsked] = useState(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState({});
  const heading = useRef(null);
  const input = useRef(null);
  const form = forms.find((f) => f.id === q.id);
  const url = `/api/practice/${q.id}?seed=${q.seed}`;

  const load = useCallback(() => {
    const stop = new AbortController();
    setAsked(null); setText(""); setResult({}); missed.current = false;
    fetch(url, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad reply"))))
      .then(setAsked)
      .catch((e) => { if (e.name !== "AbortError") setAsked({ failed: true }); });
    return () => stop.abort();
  }, [url]);
  useEffect(load, [load]);
  useEffect(() => heading.current?.focus(), [q]);

  async function send(body) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      setResult(r.ok ? { ...d, shown: Boolean(body.show), tried: true } : { tried: true, error: d.error });
      if (r.ok) {
        noteAnswer(q.id, { right: Boolean(d.right), first: !missed.current });
        missed.current ||= !d.right;
      }
      if (r.ok && !d.answer) input.current?.focus();
    } catch {
      setResult({ tried: true, error: "Arc is not answering. Check that it is still running." });
    }
  }
  function check(e) {
    e.preventDefault();
    const value = parseValue(text);
    if (value === null) setResult({ ...result, error: "Type a number, such as 4.7k or 0.1." });
    else send({ answer: value });
  }

  if (asked?.failed) return <MascotState kind="error" title="The question did not load" message="Check that Arc is running, then try again." actionLabel="Try again" onAction={load} />;
  const { answer, right, hint, error, tried, shown } = result;
  const lesson = missed.current && form.topic ? lessonsForTopic(form.topic)[0] : null;
  return (
    <div className="page-column sv">
      <button type="button" className="rv-link sv-back" onClick={() => onNavigate({ view: "solve", focus: "practice" })}><ArrowLeft size={14} aria-hidden /> Practise something else</button>
      <h1 ref={heading} tabIndex={-1}>{form.title}</h1>
      {asked ? (
        <div className="sv-columns">
          <section className="sv-panel" aria-label="Question">
            {asked.about ? <p className="sv-about">{asked.about}</p> : null}
            <h2>Given</h2>
            <dl className="sv-also sv-given">
              {asked.given.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{showQuantity(r.value, r.unit)}</dd></div>)}
            </dl>
            <details key={`${q.id}${q.seed}`} className="sv-formulas"><summary>Show the formulas</summary><FormulaList formulas={asked.formulas} /></details>
          </section>
          <section className="sv-panel">
            <h2>{findThe(asked.quantity)}</h2>
            <form className="sv-try" onSubmit={check}>
              <span className="sv-input">
                <input ref={input} className="rv-field" type="text" autoComplete="off" aria-label="Your answer" placeholder="Your answer" value={text} disabled={Boolean(answer)} onChange={(e) => { setText(e.target.value); if (error || tried) setResult({}); }} />
                {asked.unit ? <span className="sv-unit">{asked.unit}</span> : null}
              </span>
              {answer ? null : <button type="submit" className="button-primary rv-btn">Check</button>}
            </form>
            <div aria-live="polite">
              {error ? <p className="sv-error">{error}</p> : null}
              {right ? <p className="sv-right"><Check size={17} strokeWidth={2.5} aria-hidden /> That is right.</p> : null}
              {tried && !right && !shown && !error ? <p className="sv-wait">{hint || "Not yet. Open the formulas, or try again."}</p> : null}
              {!tried && !error ? <p className="sv-hint sv-note">Within 2% counts as right. You can write 4.7k, 10m or 100u.</p> : null}
              {answer ? (
                <>
                  <p className="sv-answer"><span>{answer.quantity}</span><strong>{showQuantity(answer.value, answer.unit)}</strong></p>
                  {answer.also.length ? <dl className="sv-also">{answer.also.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{showQuantity(r.value, r.unit)}</dd></div>)}</dl> : null}
                </>
              ) : null}
            </div>
            <div className="sv-next">
              {answer ? <button type="button" className="button-primary rv-btn" onClick={() => setQ({ id: kind || pickFrom(kinds, q.id), seed: fresh() })}>Next question</button> : null}
              {tried && !answer ? <button type="button" className="rv-link" onClick={() => send({ show: true })}>Show the answer</button> : null}
              {lesson ? <button type="button" className="rv-link" onClick={() => onNavigate({ view: "learn", tab: "explore", focus: lesson.id })}>Learn it by dragging: {lesson.title}</button> : null}
            </div>
          </section>
        </div>
      ) : <div className="rv-loading" aria-busy="true" />}
    </div>
  );
}
