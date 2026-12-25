import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { MascotState } from "../components/MascotState.jsx";
import { findThe, showQuantity } from "../formatAnswer.js";
import { useForms } from "../solve/useForms.js";
import { FormulaList } from "./Formulas.jsx";
import { enough, kindsFor, newNumber, questions, readFocus } from "./paper.js";
import { useRevisionGraph } from "./useRevision.js";
import "./formula-sheet.css";
import "./paper.css";


async function fetchQuestion({ id, seed }) {
  const url = `/api/practice/${id}?seed=${seed}`;
  const get = (r) => (r.ok ? r.json() : Promise.reject(new Error("bad reply")));
  const [asked, shown] = await Promise.all([
    fetch(url).then(get),
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ show: true }) }).then(get),
  ]);
  return { ...asked, id, answer: shown.answer };
}

/** Six mixed questions from one course on a page made for printing. The answers go on a page of their own. */
export function PracticePaper({ focus, onNavigate }) {
  const asked = readFocus(focus);
  const [own] = useState(newNumber); // for an address without a number
  const subjectId = asked.subjectId;
  const number = asked.number ?? own;
  const graph = useRevisionGraph();
  const { forms, failed, reload } = useForms();
  const [list, setList] = useState(null);
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);

  const kinds = graph.data && forms ? kindsFor(forms, graph.data.concepts, subjectId) : null;
  const key = kinds && enough(kinds) ? kinds.join() : null;
  const load = useCallback(() => {
    if (!key) return undefined;
    let live = true;
    setList(null); setBroken(false); setOpen(false);
    Promise.all(questions(key.split(","), number).map(fetchQuestion)).then((l) => live && setList(l)).catch(() => live && setBroken(true));
    return () => { live = false; };
  }, [key, number]);
  useEffect(load, [load]);

  if (graph.error || failed || broken) return <MascotState kind="error" title="The paper did not load" message="Check that Arc is running, then try again." actionLabel="Try again" onAction={() => { if (graph.error) graph.reload(); if (failed) reload(); if (broken) load(); }} />;
  if (kinds && !enough(kinds)) return <MascotState title="Not enough questions for a paper in this course yet" actionLabel="Practise one at a time" onAction={() => onNavigate({ view: "solve", focus: "practice" })} />;
  if (!list) return <div className="rv-loading" aria-busy="true" />;
  const course = graph.data.subjects.find((s) => s.id === subjectId);
  return (
    <article className="fs pp" aria-label={`Practice paper ${number}, ${course?.title}`}>
      <div className="fs-bar">
        <button type="button" className="rv-link" onClick={() => onNavigate({ view: "learn", subject: subjectId })}><ArrowLeft size={14} aria-hidden /> {course?.code}</button>
        <button type="button" className="rv-link" onClick={() => onNavigate({ view: "learn", tab: "paper", focus: `${subjectId}:${newNumber()}` })}>New paper</button>
        <button type="button" className="rv-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide the answers" : "Show the answers"}</button>
        <button type="button" className="button-primary button-compact fs-print" onClick={() => window.print()}><Printer size={16} strokeWidth={1.5} aria-hidden /> Print or save as PDF</button>
      </div>
      <header className="fs-head">
        <h1>{course?.title}</h1>
        <p>Practice paper {number}. Six questions, about 40 minutes. The same number always gives the same paper. Printed, the answers go on a page of their own.</p>
      </header>
      <ol className="pp-list">
        {list.map((q, i) => (
          <li key={i}>
            <h2>{forms.find((f) => f.id === q.id)?.title}</h2>
            {q.about ? <p>{q.about}</p> : null}
            <dl className="pp-given">{q.given.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{showQuantity(r.value, r.unit)}</dd></div>)}</dl>
            <p className="pp-find">{`${findThe(q.quantity)}${q.unit ? `, in ${q.unit}` : ""}.`.replace("?.", "?")}</p>
          </li>
        ))}
      </ol>
      <section className={`pp-answers${open ? "" : " is-closed"}`} aria-label="Answers">
        <h2>Answers to paper {number}</h2>
        <ol className="pp-list">
          {list.map((q, i) => (
            <li key={i}>
              <p className="pp-find">{q.answer.quantity}: <strong>{showQuantity(q.answer.value, q.answer.unit)}</strong></p>
              <FormulaList formulas={q.formulas} />
            </li>
          ))}
        </ol>
        <p className="pp-note">Worked out by Arc's own formulas. Within 2% counts as right.</p>
      </section>
    </article>
  );
}
