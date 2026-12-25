import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { MascotState } from "../components/MascotState.jsx";
import { Tex } from "./Formulas.jsx";
import { useRevisionGraph } from "./useRevision.js";
import "./formula-sheet.css";

/** Some results are a sentence, not an equation. Those are set as text, so they wrap. */
const sentence = (tex) => tex.match(/^\\text\{([^{}$\\]+)\}$/)?.[1];

const MODES = [["formulas", "Formulas"], ["notes", "With reminders"], ["test", "Test yourself"]];

/** Every formula of one course on a page made for printing. `subjectId` is a course id such as eec-204. */
export function FormulaSheet({ subjectId, onNavigate }) {
  const { data, error, reload } = useRevisionGraph();
  const [mode, setMode] = useState("formulas");
  const [shown, setShown] = useState(() => new Set());
  /** Show one formula, and put the focus on it so a keyboard keeps its place. */
  function reveal(key, row) {
    setShown(new Set(shown).add(key));
    requestAnimationFrame(() => row?.querySelector("dd")?.focus());
  }
  if (error) return <MascotState kind="error" title="The formulas did not load" actionLabel="Try again" onAction={reload} />;
  if (!data) return <div className="rv-loading" aria-busy="true" />;
  const topics = data.concepts.filter((c) => c.subject === subjectId && c.formulas?.length);
  const course = data.subjects.find((s) => s.id === subjectId);
  if (!topics.length) {
    return <MascotState title="No formulas for this course yet" actionLabel="Open the revision map" onAction={() => onNavigate({ view: "learn", tab: "revision" })} />;
  }
  return (
    <article className="fs" aria-label={`Formula sheet, ${course?.title}`}>
      <div className="fs-bar">
        <button type="button" className="rv-link" onClick={() => onNavigate({ view: "learn", subject: subjectId })}>
          <ArrowLeft size={14} aria-hidden /> {course?.code}
        </button>
        <div className="rv-segmented" role="group" aria-label="What to include">
          {MODES.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setShown(new Set()); }}>{label}</button>
          ))}
        </div>
        <button type="button" className="button-primary button-compact fs-print" onClick={() => window.print()}>
          <Printer size={16} strokeWidth={1.5} aria-hidden /> Print or save as PDF
        </button>
      </div>
      <header className="fs-head">
        <h1>{course?.title}</h1>
        <p>{mode === "test" ? "Write each formula on paper first, then tap to check. Printed, this is a blank practice sheet." : `${course?.code} formula sheet`}</p>
      </header>
      <div className="fs-columns">
        {topics.map((t) => (
          <section key={t.id} className="fs-topic">
            <h2>{t.title}</h2>
            <dl>
              {t.formulas.map((f) => (
                <div key={f.label} className="fs-row">
                  <dt>{f.label}</dt>
                  {mode === "test" && !shown.has(`${t.id}/${f.label}`) ? (
                    <dd className="fs-hidden">
                      <button type="button" aria-label={`Show ${f.label}`} onClick={(e) => reveal(`${t.id}/${f.label}`, e.currentTarget.closest(".fs-row"))}>Show</button>
                    </dd>
                  ) : (
                    <dd tabIndex={-1}>{sentence(f.tex) || <Tex tex={f.tex} />}</dd>
                  )}
                </div>
              ))}
            </dl>
            {mode === "notes" && t.watch ? <p className="fs-watch"><strong>Watch out.</strong> {t.watch}</p> : null}
          </section>
        ))}
      </div>
    </article>
  );
}
