import { ArrowRight, ArrowRightToLine, CircleDot } from "lucide-react";
import { DraftInput } from "../DraftInput.jsx";

export function FsmPalette({
  capMessage,
  onAddState,
  onHintReopen,
}) {
  return (
    <div className="studio-palette-sections ds-fade">
      <section className="studio-palette-section" aria-label="States">
        <h4 className="studio-palette-section-label">States</h4>
        <ul className="studio-palette-rows">
          <li>
            <button type="button" className="studio-palette-row" aria-label="Add state" onClick={() => onAddState()}>
              <CircleDot size={16} strokeWidth={1.6} aria-hidden />
              <span>State</span>
            </button>
          </li>
          <li>
            <button type="button" className="studio-palette-row" aria-label="Add initial state" onClick={() => onAddState({ initial: true })}>
              <ArrowRightToLine size={16} strokeWidth={1.6} aria-hidden />
              <span>Initial state</span>
            </button>
          </li>
        </ul>
      </section>
      <section className="studio-palette-section" aria-label="Transitions">
        <h4 className="studio-palette-section-label">Transitions</h4>
        <ul className="studio-palette-rows">
          <li>
            <button type="button" className="studio-palette-row" title="Drag from a dot on one state onto another state" onClick={onHintReopen}>
              <ArrowRight size={16} strokeWidth={1.6} aria-hidden />
              <span>Transition</span>
            </button>
          </li>
        </ul>
      </section>
      {capMessage ? (
        <p className="hint ds-error-hint" role="status">
          {capMessage}
        </p>
      ) : null}
    </div>
  );
}

/** What is picked in the drawing. It sits right under the drawing, so it is in sight when it opens. */
export function FsmInspector({ selState, selEdge, machineType, outputNames, onUpdateState, onDeleteState, onCycleEdge, onDeleteEdge }) {
  return (
    <>
      {selState ? (
        <section className="studio-palette-section ds-inspector" aria-label="State inspector">
          <h4 className="studio-palette-section-label">State {selState.id}</h4>
          <label className="ds-inspector-field">
            Label
            <DraftInput key={selState.id} value={selState.label || ""} onText={(label) => onUpdateState({ label })} />
          </label>
          {machineType === "moore" ? (
            <label className="ds-inspector-field">
              Output {outputNames.join("")}
              <DraftInput key={selState.id} value={selState.output ?? ""} onText={(output) => onUpdateState({ output })} />
            </label>
          ) : null}
          <label className="ds-inspector-check">
            <input type="checkbox" checked={!!selState.initial} onChange={(e) => onUpdateState({ initial: e.target.checked })} />
            Initial state
          </label>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={onDeleteState}>
            Delete state
          </button>
        </section>
      ) : null}

      {selEdge ? (
        <section className="studio-palette-section ds-inspector" aria-label="Transition inspector">
          <h4 className="studio-palette-section-label">Transition</h4>
          <p className="hint">
            {selEdge.from} → {selEdge.to} on{" "}
            <span className="ds-sop">{machineType === "mealy" && selEdge.output != null ? `${selEdge.input}/${selEdge.output}` : selEdge.input}</span>
          </p>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={onCycleEdge}>
            Flip input / label
          </button>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={onDeleteEdge}>
            Delete transition
          </button>
        </section>
      ) : null}
    </>
  );
}
