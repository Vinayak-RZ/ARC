import { useState } from "react";
import { ArrowRight, BookOpen, MessageSquarePlus, Route, X } from "lucide-react";
import { lessonsForTopic } from "../explore/registry.js";
import { useForms } from "../solve/useForms.js";
import { FormulaList } from "./Formulas.jsx";
import { rescuePath } from "./graph.js";
import { sendFeedback } from "./useRevision.js";

const STUDIO_LINKS = {
  "freq-resp": { label: "Control Studio", nav: { view: "studio", tab: "control" } },
  "time-resp": { label: "Control Studio", nav: { view: "studio", tab: "control" } },
  compensation: { label: "Control Studio", nav: { view: "studio", tab: "control" } },
  routh: { label: "Control Studio", nav: { view: "studio", tab: "control" } },
  "root-locus": { label: "Control Studio", nav: { view: "studio", tab: "control" } },
  "state-space": { label: "Control Studio", nav: { view: "studio", tab: "control" } },
  "digital-logic": { label: "Digital Studio", nav: { view: "studio", tab: "digital" } },
  fsm: { label: "Digital Studio", nav: { view: "studio", tab: "digital" } },
  fourier: { label: "Signals Studio", nav: { view: "studio", tab: "signals" } },
  "fourier-t": { label: "Signals Studio", nav: { view: "studio", tab: "signals" } },
  lti: { label: "Signals Studio", nav: { view: "studio", tab: "signals" } },
  sampling: { label: "Signals Studio", nav: { view: "studio", tab: "signals" } },
  "z-transform": { label: "Signals Studio", nav: { view: "studio", tab: "signals" } },
};

const EDGE_REASONS = [
  ["unnecessary", "This link is not really needed"],
  ["wrong_direction", "The arrow points the wrong way"],
  ["should_be_helps", "It only helps, it is not required"],
  ["should_be_needs", "It is required, not just helpful"],
  ["other", "Something else"],
];

const CONCEPT_REASONS = [
  ["wrong_note", "Something in the note is wrong"],
  ["wrong_subject", "Listed under the wrong subject"],
  ["other", "Something else"],
];

function FeedbackForm({ index, concept, edge, onDone }) {
  const [kind, setKind] = useState(edge ? "edge" : "missing_prereq");
  const [reason, setReason] = useState(edge ? "unnecessary" : "wrong_note");
  const [other, setOther] = useState("");
  const [comment, setComment] = useState("");
  const [state, setState] = useState({ busy: false, error: "", sent: false });

  const options = [...index.byId.values()].filter((c) => c.id !== concept?.id);
  const reasons = edge ? EDGE_REASONS : CONCEPT_REASONS;

  async function submit(e) {
    e.preventDefault();
    const body = { comment: comment.trim() };
    if (edge) {
      Object.assign(body, { kind: "wrong_edge", from: edge.from, to: edge.to, reason });
    } else if (kind === "missing_prereq") {
      const hit = options.find((c) => c.title.toLowerCase() === other.trim().toLowerCase() || c.id === other.trim());
      if (!hit) {
        setState({ busy: false, error: "Pick a concept from the list", sent: false });
        return;
      }
      Object.assign(body, { kind: "missing_prereq", from: hit.id, to: concept.id, reason: "add_edge" });
    } else {
      Object.assign(body, { kind: "wrong_note", concept: concept.id, reason });
    }
    setState({ busy: true, error: "", sent: false });
    try {
      await sendFeedback(body);
      setState({ busy: false, error: "", sent: true });
      setComment("");
      setOther("");
    } catch (err) {
      setState({ busy: false, error: err.message || "Could not save that", sent: false });
    }
  }

  return (
    <form className="rm-feedback" onSubmit={submit}>
      {!edge ? (
        <div className="rm-seg-mini" role="group" aria-label="Kind of suggestion">
          <button type="button" aria-pressed={kind === "missing_prereq"} onClick={() => setKind("missing_prereq")}>
            Missing link
          </button>
          <button type="button" aria-pressed={kind === "wrong_note"} onClick={() => setKind("wrong_note")}>
            Note issue
          </button>
        </div>
      ) : null}
      {!edge && kind === "missing_prereq" ? (
        <label className="rm-field">
          <span>Prerequisite to add</span>
          <input
            list="rm-concepts"
            value={other}
            onChange={(e) => setOther(e.target.value)}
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

function JumpChip({ index, edge, side, onSelect, onSelectEdge }) {
  const other = index.byId.get(side === "needs" ? edge.from : edge.to);
  if (!other) return null;
  return (
    <span className="rm-jchip-wrap" data-subject={other.lane}>
      <button type="button" className="rm-jchip" onClick={() => onSelect(other.id)}>
        {other.title}
        {edge.kind === "helps" ? <em className="rm-jchip-tag">helps</em> : null}
      </button>
      <button
        type="button"
        className="rm-jchip-why"
        title={edge.why || "Why linked"}
        aria-label={`Why ${other.title} links here`}
        onClick={() => onSelectEdge(edge)}
      >
        ?
      </button>
    </span>
  );
}

export function ConceptPanel({
  index,
  id,
  onSelect,
  onSelectEdge,
  onRescue,
  onNavigate,
  onClose,
}) {
  const { forms } = useForms();
  const c = index.byId.get(id);
  const [fb, setFb] = useState(false);
  if (!c) return null;
  const subj = index.subjects.get(c.subject);
  const needs = index.inn.get(id) || [];
  const unlocks = index.out.get(id) || [];
  const studio = STUDIO_LINKS[id];
  const hasRescue = rescuePath(index, id).length > 0;
  const lessons = lessonsForTopic(id);
  const solvers = (forms || []).filter((f) => f.topic === id);

  return (
    <div className="rm-panel-body" data-subject={c.lane} data-testid="rm-concept-panel">
      {/* Compact single-row header */}
      <div className="rm-dock-head">
        <div className="rm-dock-id">
          <span className="rm-dock-eyebrow">
            <i className="rm-dot-sq" aria-hidden="true" />
            {subj?.code} · {subj?.title}
          </span>
          <h2 className="rm-concept-title">{c.title}</h2>
        </div>
        <div className="rm-dock-actions">
          {hasRescue ? (
            <button type="button" className="rm-btn is-primary" onClick={() => onRescue(id)}>
              <Route size={14} aria-hidden /> Revise what this needs
            </button>
          ) : null}
          {lessons[0] ? (
            <button
              type="button"
              className="rm-btn"
              onClick={() => onNavigate({ view: "learn", tab: "explore", focus: lessons[0].id })}
            >
              Try it <ArrowRight size={13} aria-hidden />
            </button>
          ) : null}
          {solvers[0] ? (
            <button
              type="button"
              className="rm-btn"
              onClick={() => onNavigate({ view: "solve", focus: solvers[0].practice ? `practice-${solvers[0].id}` : solvers[0].id })}
            >
              {solvers[0].practice ? "Practise" : "Solve"} <ArrowRight size={13} aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            className="rm-btn"
            onClick={() => onNavigate({ view: "learn", subject: c.subject })}
          >
            <BookOpen size={13} aria-hidden /> {subj?.code || "Notes"}
          </button>
          {studio ? (
            <button type="button" className="rm-btn" onClick={() => onNavigate(studio.nav)}>
              {studio.label}
            </button>
          ) : null}
          <button
            type="button"
            className="rm-icon"
            aria-label="Suggest a change"
            title="Suggest a change"
            aria-pressed={fb}
            onClick={() => setFb((v) => !v)}
          >
            <MessageSquarePlus size={15} />
          </button>
          <button type="button" className="rm-icon" onClick={onClose} aria-label="Close panel">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Horizontal compact body: narrow rail (idea + links) + wide 3-column formulas */}
      <div className="rm-dock-grid">
        <div className="rm-dock-rail">
          {fb ? (
            <FeedbackForm index={index} concept={c} onDone={() => setFb(false)} />
          ) : (
            <>
              <div className="rm-dock-notes">
                <p><strong>In short.</strong> {c.idea}</p>
                {c.remember ? <p className="rm-note-sub"><strong>Remember:</strong> {c.remember}</p> : null}
                {c.watch ? <p className="rm-note-sub rm-note-watch"><strong>Watch out:</strong> {c.watch}</p> : null}
              </div>
              {needs.length ? (
                <div className="rm-dock-links">
                  <span className="rm-dock-label">Needs first ({needs.length})</span>
                  <div className="rm-jchips">
                    {needs.map((e) => (
                      <JumpChip key={e.from} index={index} edge={e} side="needs" onSelect={onSelect} onSelectEdge={onSelectEdge} />
                    ))}
                  </div>
                </div>
              ) : null}
              {unlocks.length ? (
                <div className="rm-dock-links">
                  <span className="rm-dock-label">Opens up ({unlocks.length})</span>
                  <div className="rm-jchips">
                    {unlocks.map((e) => (
                      <JumpChip key={e.to} index={index} edge={e} side="unlocks" onSelect={onSelect} onSelectEdge={onSelectEdge} />
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        <section aria-label="Formulas" className="rm-dock-fx">
          <div className="rm-dock-fx-head">
            <span className="rm-dock-label">Formulas &amp; key results</span>
            {c.formulas?.length ? <small>{c.formulas.length}</small> : null}
          </div>
          {c.formulas?.length ? (
            <FormulaList formulas={c.formulas} />
          ) : (
            <p className="rm-empty">No formulas listed for this topic.</p>
          )}
        </section>
      </div>
    </div>
  );
}

export function EdgePanel({ index, edge, onSelect, onClose }) {
  const [fb, setFb] = useState(false);
  const a = index.byId.get(edge.from);
  const b = index.byId.get(edge.to);
  return (
    <div className="rm-panel-body is-edge" data-subject={a?.lane || "circuits"} data-testid="rm-edge-panel">
      <div className="rm-dock-head">
        <div className="rm-dock-id">
          <span className="rm-dock-eyebrow">
            <i className="rm-dot-sq" aria-hidden="true" />
            {edge.kind === "needs" ? "Is needed for" : "Also helps"}
          </span>
          <h2 className="rm-concept-title rm-edge-title">
            <button type="button" className="rm-link-btn" onClick={() => onSelect(a.id)}>
              {a.title}
            </button>
            <ArrowRight size={16} aria-hidden />
            <button type="button" className="rm-link-btn" onClick={() => onSelect(b.id)}>
              {b.title}
            </button>
          </h2>
        </div>
        <div className="rm-dock-actions">
          <button type="button" className="rm-btn" onClick={() => setFb((v) => !v)}>
            <MessageSquarePlus size={14} aria-hidden /> Suggest a change
          </button>
          <button type="button" className="rm-icon" onClick={onClose} aria-label="Close panel">
            <X size={16} />
          </button>
        </div>
      </div>
      {fb ? (
        <FeedbackForm index={index} edge={edge} onDone={() => setFb(false)} />
      ) : (
        <p className="rm-edge-why">{edge.why}</p>
      )}
    </div>
  );
}

export function PanelHome({ index, weak = [], ready = [], onSelect, onClearWeak }) {
  return (
    <div className="rm-panel-body" data-testid="rm-panel-home">
      <div className="rm-dock-head">
        <div className="rm-dock-id">
          <span className="rm-dock-eyebrow">Revision map</span>
          <h2 className="rm-concept-title">Pick a concept</h2>
        </div>
      </div>
      <p className="rm-empty">Select any concept in the list to see its idea, formulas, prerequisites, and what it unlocks.</p>
      {weak.length ? (
        <div className="rm-dock-links">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span className="rm-dock-label">Marked shaky ({weak.length})</span>
            {onClearWeak ? <button type="button" className="rm-link-btn" style={{ fontSize: 12 }} onClick={onClearWeak}>Clear</button> : null}
          </div>
          <div className="rm-jchips">
            {weak.map((row) => {
              const id = typeof row === "string" ? row : row.id;
              const c = index.byId.get(id);
              if (!c) return null;
              return (
                <button key={id} type="button" className="rm-jchip" data-subject={c.lane} onClick={() => onSelect(id)} style={{ borderRadius: 999, background: "var(--bg)", color: "var(--on)" }}>
                  {c.title}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {ready.length ? (
        <div className="rm-dock-links">
          <span className="rm-dock-label">Ready next ({ready.length})</span>
          <div className="rm-jchips">
            {ready.map((id) => {
              const c = index.byId.get(id);
              if (!c) return null;
              return (
                <button key={id} type="button" className="rm-jchip" data-subject={c.lane} onClick={() => onSelect(id)} style={{ borderRadius: 999, background: "var(--bg)", color: "var(--on)" }}>
                  {c.title}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
