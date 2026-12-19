import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, Layers, X } from "lucide-react";
import { estimateMinutes } from "./graph.js";
import { FormulaList } from "./Formulas.jsx";

const SECTIONS = [
  ["formulas", "Formulas and key results"],
  ["idea", "The idea"],
  ["remember", "Remember"],
  ["watch", "Watch out"],
];

function FlipCards({ index, id, conf, onSolid, onShaky, onBack, position, total }) {
  const c = index.byId.get(id);
  const [step, setStep] = useState(0);
  useEffect(() => setStep(0), [id]);
  const [key, label] = SECTIONS[step];
  const last = step === SECTIONS.length - 1;
  return (
    <div className="rm-flip" data-testid="rm-flip">
      <div className="rm-flip-head">
        <span className="rm-eyebrow">
          {position} of {total}
        </span>
        <button type="button" className="rm-link-btn" onClick={onBack}>
          Back to list
        </button>
      </div>
      <h3 className="rm-flip-title">{c.title}</h3>
      <div className="rm-flip-card">
        <span className="rm-eyebrow">{label}</span>
        {key === "formulas" ? <FormulaList formulas={c.formulas} large /> : <p>{c[key]}</p>}
      </div>
      <div className="rm-flip-actions">
        {!last ? (
          <button type="button" className="rm-btn is-primary" onClick={() => setStep(step + 1)}>
            Next <ChevronRight size={14} aria-hidden />
          </button>
        ) : (
          <>
            <button
              type="button"
              className="rm-btn is-primary"
              onClick={() => {
                onSolid(id);
              }}
            >
              <Check size={14} aria-hidden /> Got it
            </button>
            <button
              type="button"
              className="rm-btn"
              onClick={() => {
                onShaky(id);
              }}
            >
              Still shaky
            </button>
          </>
        )}
      </div>
      <p className="rm-hint">{conf.map[id] === "solid" ? "Already marked solid." : ""}</p>
    </div>
  );
}

/** Ordered revision path to one target. Ticking marks a concept Solid. */
export function PathTray({ index, target, ids, conf, onSelect, onClose }) {
  const [cards, setCards] = useState(false);
  const [skipped, setSkipped] = useState(() => new Set());
  const t = index.byId.get(target);
  const todo = ids.filter((id) => conf.map[id] !== "solid");
  const done = ids.length - todo.length;
  const minutes = useMemo(() => estimateMinutes(index, todo), [index, todo]);
  const next = todo.find((id) => !skipped.has(id)) || null;
  const position = next ? ids.indexOf(next) + 1 : ids.length;
  useEffect(() => {
    if (!next) setCards(false);
  }, [next]);
  useEffect(() => setSkipped(new Set()), [target]);
  return (
    <aside className="rm-tray" aria-label="Revision path" data-testid="rm-tray">
      <div className="rm-tray-head">
        <div>
          <span className="rm-eyebrow">Revision path</span>
          <h3 className="rm-tray-title">To follow {t.title}</h3>
        </div>
        <button type="button" className="rm-icon" onClick={onClose} aria-label="Close revision path">
          <X size={16} />
        </button>
      </div>
      {!ids.length ? (
        <p className="rm-empty">A starting point. Nothing earlier is needed.</p>
      ) : !todo.length ? (
        <p className="rm-ready" role="status">
          Ready for {t.title}. Everything it needs is marked solid.
        </p>
      ) : cards && next ? (
        <FlipCards
          index={index}
          id={next}
          conf={conf}
          onSolid={(id) => conf.set(id, "solid")}
          onShaky={(id) => {
            conf.set(id, "shaky");
            setSkipped((p) => new Set(p).add(id));
          }}
          onBack={() => setCards(false)}
          position={position}
          total={ids.length}
        />
      ) : (
        <>
          <p className="rm-tray-meta">
            {todo.length} to go{done ? `, ${done} done` : ""}. About {minutes} min.
          </p>
          <ol className="rm-steps">
            {ids.map((id, i) => {
              const c = index.byId.get(id);
              const solid = conf.map[id] === "solid";
              return (
                <li key={id} className={solid ? "is-done" : id === next ? "is-next" : ""}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={solid}
                    aria-label={`Mark ${c.title} solid`}
                    className="rm-check"
                    onClick={() => conf.set(id, solid ? null : "solid")}
                  >
                    {solid ? <Check size={12} strokeWidth={3} aria-hidden /> : <span>{i + 1}</span>}
                  </button>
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
        </>
      )}
    </aside>
  );
}
