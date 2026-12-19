import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Flag, Check, Route, X, MessageSquarePlus } from "lucide-react";
import { readyConcepts, rescuePath, weakSpots } from "./graph.js";
import { sendFeedback } from "./useRevision.js";
import { FormulaList } from "./Formulas.jsx";

const STUDIO_LINKS = {
  laplace: { label: "Open Signals Studio", nav: { view: "studio", tab: "signals" } },
  "fourier-series": { label: "Open Signals Studio", nav: { view: "studio", tab: "signals" } },
  "fourier-transform": { label: "Open Signals Studio", nav: { view: "studio", tab: "signals" } },
  lti: { label: "Open Signals Studio", nav: { view: "studio", tab: "signals" } },
  tf: { label: "Open Control Studio", nav: { view: "studio", tab: "control" } },
  "time-resp": { label: "Open Control Studio", nav: { view: "studio", tab: "control" } },
  routh: { label: "Open Control Studio", nav: { view: "studio", tab: "control" } },
  "root-locus": { label: "Open Control Studio", nav: { view: "studio", tab: "control" } },
  "freq-resp": { label: "Open Control Studio", nav: { view: "studio", tab: "control" } },
  compensation: { label: "Open Control Studio", nav: { view: "studio", tab: "control" } },
  kvl: { label: "Open Circuit Studio", nav: { view: "studio", tab: "circuits" } },
  phasors: { label: "Open Circuit Studio", nav: { view: "studio", tab: "circuits" } },
  theorems: { label: "Open Circuit Studio", nav: { view: "studio", tab: "circuits" } },
  rlc: { label: "Open Circuit Studio", nav: { view: "studio", tab: "circuits" } },
  boolean: { label: "Open Digital Studio", nav: { view: "studio", tab: "digital" } },
};

const CONCEPT_REASONS = [
  ["wrong_semester", "Wrong semester"],
  ["wrong_subject", "Wrong subject"],
  ["note_needs_work", "Note needs work"],
  ["remove_concept", "Remove this concept"],
  ["other", "Something else"],
];
const EDGE_REASONS = [
  ["wrong_direction", "Wrong direction"],
  ["should_be_helps", "Should be helps, not needs"],
  ["reason_off", "The reason is off"],
  ["remove_edge", "Remove this link"],
  ["other", "Something else"],
];

function FeedbackForm({ index, concept, edge, onDone }) {
  const [mode, setMode] = useState(edge ? "edge" : "concept");
  const reasons = mode === "edge" ? EDGE_REASONS : mode === "add" ? [] : CONCEPT_REASONS;
  const [reason, setReason] = useState(reasons[0]?.[0] || "add_edge");
  const [comment, setComment] = useState("");
  const [pick, setPick] = useState("");
  const [state, setState] = useState({ busy: false, error: "", sent: false });
  const options = useMemo(
    () => [...index.byId.values()].filter((c) => !concept || c.id !== concept.id),
    [index, concept],
  );
  async function submit(e) {
    e.preventDefault();
    let body;
    if (mode === "add") {
      const from = options.find((c) => c.title.toLowerCase() === pick.trim().toLowerCase());
      if (!from) {
        setState({ busy: false, error: "Pick a concept from the list", sent: false });
        return;
      }
      body = { reason: "add_edge", from: from.id, to: concept.id, kind: "needs", comment };
    } else if (mode === "edge") {
      body = { reason, from: edge.from, to: edge.to, kind: edge.kind, comment };
    } else {
      body = { reason, concept: concept.id, comment };
    }
    setState({ busy: true, error: "", sent: false });
    try {
      await sendFeedback(body);
      setState({ busy: false, error: "", sent: true });
      setComment("");
      setPick("");
    } catch (err) {
      setState({ busy: false, error: err.message, sent: false });
    }
  }
  return (
    <form className="rm-feedback" onSubmit={submit}>
      {!edge && concept ? (
        <div className="rm-seg-mini" role="group" aria-label="What to change">
          <button type="button" aria-pressed={mode === "concept"} onClick={() => { setMode("concept"); setReason(CONCEPT_REASONS[0][0]); }}>
            This concept
          </button>
          <button type="button" aria-pressed={mode === "add"} onClick={() => setMode("add")}>
            Add a prerequisite
          </button>
        </div>
      ) : null}
      {mode === "add" ? (
        <label className="rm-field">
          <span>Needs first</span>
          <input
            list="rm-concepts"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            placeholder="Start typing a concept"
            data-share-edit="revision-add-prereq"
          />
          <datalist id="rm-concepts">
            {options.map((c) => (
              <option key={c.id} value={c.title} />
            ))}
          </datalist>
        </label>
      ) : (
        <label className="rm-field">
          <span>What is wrong</span>
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            {reasons.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="rm-field">
        <span>Note (optional)</span>
        <textarea
          rows={2}
          value={comment}
          maxLength={500}
          onChange={(e) => setComment(e.target.value)}
          data-share-edit="revision-feedback-note"
        />
      </label>
      {state.error ? <p className="rm-error" role="alert">{state.error}</p> : null}
      {state.sent ? <p className="rm-sent" role="status">Saved. It goes into the next data update.</p> : null}
      <div className="rm-feedback-actions">
        <button type="submit" className="rm-btn is-primary" disabled={state.busy}>
          Send
        </button>
        <button type="button" className="rm-btn" onClick={onDone}>
          Close
        </button>
      </div>
    </form>
  );
}

function LinkRow({ index, edge, side, onSelect, onSelectEdge }) {
  const other = index.byId.get(side === "needs" ? edge.from : edge.to);
  return (
    <li className="rm-link-row">
      <button type="button" className="rm-node-link" onClick={() => onSelect(other.id)}>
        <span className={`rm-dot lane-${other.lane}`} aria-hidden="true" />
        <span className="rm-link-title">{other.title}</span>
        <span className="rm-link-sem">{index.subjects.get(other.subject)?.code}</span>
        {edge.kind === "helps" ? <span className="rm-tag">helps</span> : null}
      </button>
      <button type="button" className="rm-why" onClick={() => onSelectEdge(edge)}>
        {edge.why}
      </button>
    </li>
  );
}

export function ConceptPanel({
  index,
  id,
  conf,
  onSelect,
  onSelectEdge,
  onRescue,
  onNavigate,
  onClose,
}) {
  const c = index.byId.get(id);
  const [fb, setFb] = useState(false);
  if (!c) return null;
  const subj = index.subjects.get(c.subject);
  const needs = index.inn.get(id) || [];
  const unlocks = index.out.get(id) || [];
  const level = conf.map[id] || null;
  const studio = STUDIO_LINKS[id];
  return (
    <div className="rm-panel-body" data-testid="rm-concept-panel">
      <div className="rm-panel-top">
        <span className={`rm-dot lane-${c.lane}`} aria-hidden="true" />
        <span className="rm-eyebrow">
          {subj?.code} · {subj?.title}
        </span>
        <button type="button" className="rm-icon" onClick={onClose} aria-label="Close panel">
          <X size={16} />
        </button>
      </div>
      <h2 className="rm-concept-title">{c.title}</h2>
      <div className="rm-conf" role="group" aria-label="How well do you know this">
        <button
          type="button"
          aria-pressed={level === "shaky"}
          className={level === "shaky" ? "is-shaky" : ""}
          onClick={() => conf.set(id, level === "shaky" ? null : "shaky")}
        >
          <Flag size={14} aria-hidden /> Shaky
        </button>
        <button
          type="button"
          aria-pressed={level === "solid"}
          className={level === "solid" ? "is-solid" : ""}
          onClick={() => conf.set(id, level === "solid" ? null : "solid")}
        >
          <Check size={14} aria-hidden /> Mastered
        </button>
      </div>
      <section aria-label="Formulas" className="rm-formula-block">
        <h3 className="rm-h3">Formulas and key results</h3>
        <FormulaList formulas={c.formulas} />
      </section>
      <dl className="rm-note">
        <dt>The idea</dt>
        <dd>{c.idea}</dd>
        <dt>Remember</dt>
        <dd>{c.remember}</dd>
        <dt>Watch out</dt>
        <dd>{c.watch}</dd>
      </dl>
      <div className="rm-actions">
        {rescuePath(index, id).length ? (
          <button type="button" className="rm-btn is-primary" onClick={() => onRescue(id)}>
            <Route size={14} aria-hidden /> Revise what this needs
          </button>
        ) : null}
        <button
          type="button"
          className="rm-btn"
          onClick={() => onNavigate({ view: "learn", subject: c.subject })}
        >
          <BookOpen size={14} aria-hidden /> Open {subj?.code} notes
        </button>
        {studio ? (
          <button type="button" className="rm-btn" onClick={() => onNavigate(studio.nav)}>
            {studio.label} <ArrowRight size={14} aria-hidden />
          </button>
        ) : null}
      </div>
      <details className="rm-fold" aria-label="Needs">
        <summary>Needs ({needs.length})</summary>
        {needs.length ? (
          <ul className="rm-links">
            {needs.map((e) => (
              <LinkRow key={e.from} index={index} edge={e} side="needs" onSelect={onSelect} onSelectEdge={onSelectEdge} />
            ))}
          </ul>
        ) : (
          <p className="rm-empty">A starting point. Nothing earlier is needed.</p>
        )}
      </details>
      <details className="rm-fold" aria-label="Unlocks">
        <summary>Unlocks ({unlocks.length})</summary>
        {unlocks.length ? (
          <ul className="rm-links">
            {unlocks.map((e) => (
              <LinkRow key={e.to} index={index} edge={e} side="unlocks" onSelect={onSelect} onSelectEdge={onSelectEdge} />
            ))}
          </ul>
        ) : (
          <p className="rm-empty">Nothing later builds on this yet.</p>
        )}
      </details>
      <div className="rm-suggest">
        {fb ? (
          <FeedbackForm index={index} concept={c} onDone={() => setFb(false)} />
        ) : (
          <button type="button" className="rm-link-btn" onClick={() => setFb(true)}>
            <MessageSquarePlus size={14} aria-hidden /> Suggest a change
          </button>
        )}
      </div>
    </div>
  );
}

export function EdgePanel({ index, edge, onSelect, onClose }) {
  const [fb, setFb] = useState(false);
  const a = index.byId.get(edge.from);
  const b = index.byId.get(edge.to);
  return (
    <div className="rm-panel-body" data-testid="rm-edge-panel">
      <div className="rm-panel-top">
        <span className="rm-eyebrow">{edge.kind === "needs" ? "Prerequisite" : "Helps"}</span>
        <button type="button" className="rm-icon" onClick={onClose} aria-label="Close panel">
          <X size={16} />
        </button>
      </div>
      <h2 className="rm-concept-title rm-edge-title">
        <button type="button" className="rm-link-btn" onClick={() => onSelect(a.id)}>
          {a.title}
        </button>
        <ArrowRight size={16} aria-hidden />
        <button type="button" className="rm-link-btn" onClick={() => onSelect(b.id)}>
          {b.title}
        </button>
      </h2>
      <p className="rm-edge-why">{edge.why}</p>
      <p className="rm-hint">
        {edge.kind === "needs"
          ? "You need the first to follow the second."
          : "The first makes the second easier, but you can get by without it."}{" "}
        {edge.src && edge.src.includes("assumed") ? "This link is still a guess." : null}
      </p>
      <div className="rm-suggest">
        {fb ? (
          <FeedbackForm index={index} edge={edge} onDone={() => setFb(false)} />
        ) : (
          <button type="button" className="rm-link-btn" onClick={() => setFb(true)}>
            <MessageSquarePlus size={14} aria-hidden /> Suggest a change
          </button>
        )}
      </div>
    </div>
  );
}

export function PanelHome({ index, conf, onSelect, onRescue }) {
  const weak = useMemo(() => weakSpots(index, conf.shaky).slice(0, 5), [index, conf.shaky]);
  const ready = useMemo(() => [...readyConcepts(index, conf.solid)].slice(0, 5), [index, conf.solid]);
  const total = index.byId.size;
  return (
    <div className="rm-panel-body" data-testid="rm-panel-home">
      <h2 className="rm-concept-title">Pick a concept</h2>
      <p className="rm-hint">
        Select any node to see its formulas, what it needs and what it unlocks. Mark concepts Solid or Shaky and the map
        learns what to revise first.
      </p>
      <h3 className="rm-h3">Weak spots</h3>
      {weak.length ? (
        <ul className="rm-links">
          {weak.map((w) => {
            const c = index.byId.get(w.id);
            return (
              <li key={w.id} className="rm-link-row">
                <button type="button" className="rm-node-link" onClick={() => onSelect(w.id)}>
                  <span className="rm-mark-dot is-shaky" aria-hidden="true" />
                  <span className="rm-link-title">{c.title}</span>
                  <span className="rm-link-sem">{w.dependants} later</span>
                </button>
                <button type="button" className="rm-why" onClick={() => onRescue(w.id)}>
                  {w.dependants
                    ? `Shaky, and ${w.dependants} later ${w.dependants === 1 ? "concept needs" : "concepts need"} it. Revise it first.`
                    : "Shaky. Nothing else depends on it."}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rm-empty">Nothing marked shaky. Mark a concept to see it here, ranked by how much rests on it.</p>
      )}
      <h3 className="rm-h3">Ready to learn</h3>
      {ready.length ? (
        <ul className="rm-links">
          {ready.map((id) => (
            <li key={id} className="rm-link-row">
              <button type="button" className="rm-node-link" onClick={() => onSelect(id)}>
                <span className="rm-mark-dot is-ready" aria-hidden="true" />
                <span className="rm-link-title">{index.byId.get(id).title}</span>
                <span className="rm-link-sem">{index.subjects.get(index.byId.get(id).subject)?.code}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rm-empty">
          {conf.solid.size
            ? "Nothing new is unlocked yet."
            : "A concept shows here once everything it needs is marked Solid."}
        </p>
      )}
      <p className="rm-hint rm-count">
        {conf.solid.size} solid · {conf.shaky.size} shaky · {total} concepts
      </p>
    </div>
  );
}
