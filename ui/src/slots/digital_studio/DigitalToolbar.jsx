import { useReactFlow, useStore } from "@xyflow/react";
import { LoaderCircle, Maximize2, Minus, Play, Plus, Redo2, Undo2 } from "lucide-react";
import { StatusChip, statusTitle } from "./logic/StatusChip.jsx";

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true };
const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "") ? "Cmd" : "Ctrl";
const VIEWS = [
  ["fsm", "State machine"],
  ["logic", "Logic & timing"],
  ["seq", "Sequential timing"],
];

function Pill({ on, ...rest }) {
  return <button type="button" className={`chip${on ? " is-pressed" : ""}`} aria-pressed={on} {...rest} />;
}

/** What sits on the coloured top: the views, undo and redo, then the one main action or the live check, always last. */
export function DigitalHeader({
  view,
  onView,
  machineType,
  onMachine,
  resultsStale,
  simRunning = false,
  logicStatus,
  logicInputCount = 0,
  statusText,
  onUndo,
  onRedo,
  canUndo = true,
  canRedo = true,
  onValidate,
  onBuildKmap,
  onSimulate,
}) {
  return (
    <>
      <div className="tb-pills" role="group" aria-label="View">
        {VIEWS.map(([id, label]) => (
          <Pill key={id} on={view === id} onClick={() => onView(id)}>
            {label}
          </Pill>
        ))}
      </div>
      <div className="tb-rest">
      {view === "fsm" ? (
        <div className="tb-pills" role="group" aria-label="Machine type">
          <Pill on={machineType === "moore"} onClick={() => onMachine("moore")} title="The output depends on the state only">
            Moore
          </Pill>
          <Pill on={machineType === "mealy"} onClick={() => onMachine("mealy")} title="The output depends on the state and the input">
            Mealy
          </Pill>
        </div>
      ) : null}
      <div className="tb-pills tb-gap">
        <button type="button" className="chip is-icon" onClick={onUndo} disabled={!canUndo} title={`Undo (${MOD}+Z)`} aria-label="Undo" aria-keyshortcuts="Control+Z Meta+Z">
          <Undo2 {...ICON} />
        </button>
        <button type="button" className="chip is-icon" onClick={onRedo} disabled={!canRedo} title={`Redo (${MOD}+Shift+Z or ${MOD}+Y)`} aria-label="Redo" aria-keyshortcuts="Control+Shift+Z Control+Y Meta+Shift+Z">
          <Redo2 {...ICON} />
        </button>
        {view === "fsm" ? (
          <>
            <button type="button" className="chip" onClick={onValidate} title="Check every state has one way out for each input">
              Validate
            </button>
            <button type="button" className="st-run" onClick={onSimulate} disabled={simRunning} aria-busy={simRunning || undefined}>
              {simRunning ? <LoaderCircle {...ICON} className="cs-spin" /> : <Play {...ICON} fill="currentColor" />}
              {simRunning ? "Simulating\u2026" : resultsStale ? "Simulate again" : "Simulate"}
            </button>
          </>
        ) : (
          <>
            {view === "logic" ? (
              <button type="button" className="chip" onClick={onBuildKmap} title="Turn the minimised K-map expression into gates">
                Build from K-map
              </button>
            ) : null}
            <StatusChip status={logicStatus || "Unchecked"} testId="logic-status" title={statusText || statusTitle(logicStatus, logicInputCount)} />
          </>
        )}
      </div>
      </div>
    </>
  );
}

/** Pick an example of the section you are in, with its one-line summary. */
export function ExampleField({ value, options, onPick, summary }) {
  const inList = options.some((p) => p.id === value);
  return (
    <div className="ds-example">
      <label className="ds-inspector-field">
        Example
        <select aria-label="Preset" value={inList ? value : ""} onChange={(e) => e.target.value && onPick(e.target.value)}>
          {inList ? null : (
            <option value="" disabled>
              Choose
            </option>
          )}
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      {summary ? <p data-testid="example-summary">{summary}</p> : null}
    </div>
  );
}

/** Zoom for the drawing, beside its heading. */
export function ZoomTools({ onFit }) {
  const { zoomIn, zoomOut } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  return (
    <div className="cs-tool-group" role="group" aria-label="Zoom">
      <button type="button" className="cs-tool-btn is-icon" onClick={() => zoomOut({ duration: 120 })} title="Zoom out" aria-label="Zoom out">
        <Minus {...ICON} />
      </button>
      <span className="ds-zoom" title="Zoom">
        {Math.round((zoom || 1) * 100)}%
      </span>
      <button type="button" className="cs-tool-btn is-icon" onClick={() => zoomIn({ duration: 120 })} title="Zoom in" aria-label="Zoom in">
        <Plus {...ICON} />
      </button>
      <button type="button" className="cs-tool-btn is-icon" onClick={onFit} title="Fit the whole drawing" aria-label="Fit">
        <Maximize2 {...ICON} />
      </button>
    </div>
  );
}
