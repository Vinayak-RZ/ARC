import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { MascotState } from "../components/MascotState.jsx";
import { showQuantity } from "../formatAnswer.js";
import { useLayout } from "../store.js";
import { draftFrom, emptyDraft, isUsed, readDraft } from "./inputs.js";
import { useAgain } from "./again.js";
import { Practice } from "./Practice.jsx";
import { PractiseStage } from "./PractiseStage.jsx";
import { useForms } from "./useForms.js";
import "./solve.css";
import { bcSubject } from "../bcSubject.js";

const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function Field({ field, value, wrong, onChange }) {
  const id = `solve-${field.name}`;
  if (field.kind === "str") {
    return (
      <div className="sv-field">
        <label htmlFor={id}>{field.label}</label>
        <select id={id} className="rv-field rv-select" value={value} onChange={(e) => onChange(e.target.value)}>
          {field.choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
    );
  }
  const hint = field.kind === "list" ? "Separate them with commas" : !field.required ? (field.default === null || Array.isArray(field.default) ? "Optional" : `Uses ${field.default} if empty`) : "";
  return (
    <div className="sv-field">
      <label htmlFor={id}>{field.label}</label>
      <span className="sv-input">
        <input id={id} className="rv-field" type="text" autoComplete="off" value={value} aria-invalid={wrong || undefined} aria-describedby={wrong || hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} />
        {field.unit ? <span className="sv-unit">{field.unit}</span> : null}
      </span>
      {wrong ? <p id={`${id}-hint`} className="sv-hint is-wrong">Type a number, such as 4.7k or 0.1.</p> : hint ? <p id={`${id}-hint`} className="sv-hint">{hint}</p> : null}
    </div>
  );
}

function Solver({ form, onNavigate, onSaved }) {
  const [draft, setDraft] = useState(() => emptyDraft(form.fields));
  const [state, setState] = useState({});
  const [saving, setSaving] = useState(false);
  const heading = useRef(null);
  useEffect(() => heading.current?.focus(), []);
  const { inputs, missing, wrong } = useMemo(() => readDraft(form.fields, draft), [form, draft]);
  const ready = !missing.length && !wrong.length;
  const key = ready ? JSON.stringify(inputs) : "";

  // The answer follows what is typed. An older reply never replaces a newer one.
  useEffect(() => {
    if (!key) { setState({}); return undefined; }
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/solve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ solver: form.id, inputs: JSON.parse(key) }), signal: stop.signal });
        const body = await r.json();
        setState(r.ok ? { answer: body } : { error: body.error || "Arc could not solve this." });
      } catch (exc) {
        if (exc.name !== "AbortError") setState({ error: "Arc is not answering. Check that it is still running." });
      }
    }, 200);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [form.id, key]);

  async function save() {
    setSaving(true);
    try {
      const r = await post("/api/solve/save", { solver: form.id, inputs });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error);
      onSaved?.();
      onNavigate({ view: "problems", runId: body.run_id });
    } catch (exc) {
      setState({ error: exc.message || "Arc could not save this." });
      setSaving(false);
    }
  }

  const { answer, error } = state;
  return (
    <div className="page-column sv">
      <button type="button" className="rv-link sv-back" onClick={() => onNavigate({ view: "solve" })}><ArrowLeft size={14} aria-hidden /> Solve something else</button>
      <h1 ref={heading} tabIndex={-1}>{form.title}</h1>
      <div className="sv-columns">
        <form className="sv-panel" onSubmit={(e) => { e.preventDefault(); if (answer && !saving) save(); }}>
          <div className="sv-head">
            <h2>Your numbers</h2>
            <span>
              {form.practice ? <button type="button" className="rv-link" onClick={() => onNavigate({ view: "solve", focus: `practice-${form.id}` })}>Practise</button> : null}
              <button type="button" className="rv-link" onClick={() => setDraft({ ...emptyDraft(form.fields), ...draftFrom(form.example) })}>Use an example</button>
            </span>
          </div>
          {form.fields.filter((f) => isUsed(f, draft)).map((f) => (
            <Field key={f.name} field={f} value={draft[f.name] ?? ""} wrong={wrong.includes(f.name)} onChange={(v) => setDraft({ ...draft, [f.name]: v })} />
          ))}
          <p className="sv-hint">You can write 4.7k, 10m or 100u.</p>
        </form>
        <section className="sv-panel" aria-label="Answer" aria-live="polite">
          <h2>Answer</h2>
          {error ? <p className="sv-error">{error}</p> : null}
          {answer ? (
            <>
              <p className="sv-answer"><span>{answer.quantity}</span><strong>{showQuantity(answer.value, answer.unit)}</strong></p>
              {answer.also.length ? (
                <dl className="sv-also">
                  {answer.also.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{showQuantity(row.value, row.unit)}</dd></div>)}
                </dl>
              ) : null}
              <button type="button" className="button-primary rv-btn" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save and see the working"}</button>
            </>
          ) : error ? null : (
            <p className="sv-wait">{wrong.length ? "One of the values is not a number yet." : missing.length === 1 ? "One value to go." : `Fill in ${missing.length} values, and the answer appears here.`}</p>
          )}
        </section>
      </div>
    </div>
  );
}

/** Solve with your own numbers: pick a kind of problem, type values, and read the answer as you go. */
export function SolvePage({ onNavigate, onSaved }) {
  const picked = useLayout((s) => s.revisionFocus);
  const { forms, failed, reload } = useForms();
  const [query, setQuery] = useState("");
  const again = useAgain();
  if (failed) return <MascotState kind="error" title="The problems did not load" message="Check that Arc is running, then try again." actionLabel="Try again" onAction={reload} />;
  if (!forms) return <div className="rv-loading" aria-busy="true" />;
  const practice = picked?.startsWith("practice");
  const kind = practice ? picked.slice("practice-".length) : picked;
  const form = forms.find((f) => f.id === kind && (practice ? f.practice : !f.basic));
  if (practice && (form || kind === "mix" || kind === "again")) return <Practice key={picked} forms={forms} kind={form?.id} only={kind === "again" ? again : []} onNavigate={onNavigate} />;
  if (practice) {
    return (
      <PractiseStage
        headerPills={
          <>
            <button type="button" className="bc-pr-pill is-active" onClick={() => onNavigate({ view: "solve", focus: "practice" })}>
              Practise
            </button>
            <button type="button" className="bc-pr-pill" onClick={() => onNavigate({ view: "solve" })}>
              Your own numbers
            </button>
            <button type="button" className="bc-pr-pill" onClick={() => onNavigate({ view: "problems" })}>
              Saved runs
            </button>
          </>
        }
        onPickKind={(id) => onNavigate({ view: "solve", focus: `practice-${id}` })}
      />
    );
  }
  if (form) return <Solver key={form.id} form={form} onNavigate={onNavigate} onSaved={onSaved} />;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = forms.filter((f) => (practice ? f.practice : !f.basic) && words.every((w) => `${f.title} ${f.subject} ${f.fields.map((x) => x.label).join(" ")}`.toLowerCase().includes(w)));
  const subjects = [...new Set(hits.map((f) => f.subject))];
  const missed = practice && !words.length ? again.map((id) => forms.find((f) => f.id === id && f.practice)).filter(Boolean) : [];
  return (
    <div className="page-column sv">
      <div className="bc-page-stage" data-subject={practice ? "power" : "circuits"}>
        <div className="bc-page-stage-in">
          <div className="bc-stage-pills">
            <div className="rv-segmented" role="group" aria-label="What to do">
              <button type="button" aria-pressed={!practice} onClick={() => onNavigate({ view: "solve" })}>Your own numbers</button>
              <button type="button" aria-pressed={Boolean(practice)} onClick={() => onNavigate({ view: "solve", focus: "practice" })}>Practise</button>
            </div>
            {practice ? (
              <button type="button" className="bc-btn" style={{ minHeight: 38, paddingInline: 16, fontSize: 14 }} onClick={() => onNavigate({ view: "solve", focus: "practice-mix" })}>
                Surprise me
              </button>
            ) : null}
          </div>
          <h1>{practice ? "Practise" : "Solve with your own numbers"}</h1>
          <p className="bc-page-stage-lede">
            {practice
              ? "Pick a kind of problem. Arc makes up new numbers each time, and checks your answer."
              : "Pick a kind of problem. Arc works it out with a tested solver, no AI needed."}
          </p>
          <input
            className="rv-field sv-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search, for example relay or op-amp"
            aria-label="Search problems to solve"
          />
        </div>
      </div>
      <div className="bc-page-body">
        {missed.length ? (
          <section className="sv-subject is-again" data-subject="control" aria-label="To try again">
            <h2>To try again</h2>
            <div>
              {missed.map((f) => <button key={f.id} type="button" onClick={() => onNavigate({ view: "solve", focus: `practice-${f.id}` })}>{f.title}</button>)}
              <p>These went wrong last time. One leaves the list when you get a new question right first time. {missed.length > 1 ? <button type="button" className="rv-link" onClick={() => onNavigate({ view: "solve", focus: "practice-again" })}>Mix them</button> : null}</p>
            </div>
          </section>
        ) : null}
        {subjects.map((s) => (
          <section key={s} className="sv-subject" data-subject={bcSubject(s)} aria-label={s}>
            <h2>{s}</h2>
            <div>{hits.filter((f) => f.subject === s).map((f) => <button key={f.id} type="button" onClick={() => onNavigate({ view: "solve", focus: practice ? `practice-${f.id}` : f.id })}>{f.title}</button>)}</div>
          </section>
        ))}
        {hits.length ? null : <p className="sv-wait">Nothing matches that. Try one word, such as motor.</p>}
      </div>
    </div>
  );
}
