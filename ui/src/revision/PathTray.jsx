import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Layers, X } from "lucide-react";
import { estimateMinutes } from "./graph.js";
import { FormulaList } from "./Formulas.jsx";

const SECTIONS = [
  ["formulas", "Formulas and key results"],
  ["idea", "The idea"],
  ["remember", "Remember"],
  ["watch", "Watch out"],
];

/** One concept at a time, one card per section, then on to the next concept in the path. */
function FlipCards({ index, ids, onBack, onSelect }) {
  const [at, setAt] = useState(0);
  const [step, setStep] = useState(0);
  const id = ids[at];
  const c = index.byId.get(id);
  useEffect(() => {
    onSelect(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const [key, label] = SECTIONS[step];
  const first = at === 0 && step === 0;
  const last = at === ids.length - 1 && step === SECTIONS.length - 1;
  function next() {
    if (step < SECTIONS.length - 1) setStep(step + 1);
    else if (at < ids.length - 1) {
      setAt(at + 1);
      setStep(0);
    }
  }
  function prev() {
    if (step > 0) setStep(step - 1);
    else if (at > 0) {
      setAt(at - 1);
      setStep(SECTIONS.length - 1);
    }
  }
  return (
    <div className="rm-flip" data-testid="rm-flip">
      <div className="rm-flip-head">
        <span className="rm-dock-label">
          {at + 1} of {ids.length}
        </span>
        <button type="button" className="rm-link-btn" onClick={onBack}>
          Back to list
        </button>
      </div>
      <h3 className="rm-flip-title">{c.title}</h3>
      <div className="rm-flip-card" data-subject={c.lane}>
        <span className="rm-dock-label">{label}</span>
        {key === "formulas" ? <FormulaList formulas={c.formulas} large /> : <p>{c[key]}</p>}
      </div>
      <div className="rm-flip-actions">
        <button type="button" className="rm-btn" onClick={prev} disabled={first}>
          <ChevronLeft size={14} aria-hidden /> Back
        </button>
        <button type="button" className="rm-btn is-primary" onClick={next} disabled={last}>
          Next <ChevronRight size={14} aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Ordered revision path to one target: flat Big colour header + crisp numbered steps. */
export function PathTray({ index, target, ids, onSelect, onClose }) {
  const [cards, setCards] = useState(false);
  const t = index.byId.get(target);
  const minutes = useMemo(() => estimateMinutes(index, ids), [index, ids]);
  useEffect(() => setCards(false), [target]);
  return (
    <aside className="rm-tray" data-subject={t?.lane || "circuits"} aria-label="Revision path" data-testid="rm-tray">
      <div className="rm-tray-head">
        <div>
          <span className="rm-tray-eyebrow">Revision path</span>
          <h3 className="rm-tray-title">To follow {t.title}</h3>
        </div>
        <button type="button" className="rm-tray-close" onClick={onClose} aria-label="Close revision path">
          <X size={16} />
        </button>
      </div>
      {!ids.length ? (
        <p className="rm-empty">A starting point. Nothing earlier is needed.</p>
      ) : cards ? (
        <FlipCards index={index} ids={ids} onBack={() => setCards(false)} onSelect={onSelect} />
      ) : (
        <div className="rm-tray-body">
          <p className="rm-tray-meta">
            {ids.length} concepts, earliest first · about {minutes} min
          </p>
          <ol className="rm-steps">
            {ids.map((id, i) => {
              const c = index.byId.get(id);
              return (
                <li key={id} data-subject={c.lane}>
                  <span className="rm-check" aria-hidden="true">
                    {i + 1}
                  </span>
                  <button type="button" className="rm-step-title" onClick={() => onSelect(id)}>
                    {c.title}
                  </button>
                  <span className="rm-link-sem">{index.subjects.get(c.subject)?.code}</span>
                </li>
              );
            })}
          </ol>
          <div className="rm-tray-actions">
            <button type="button" className="rm-btn is-primary" onClick={() => setCards(true)}>
              <Layers size={14} aria-hidden /> Flip through
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
