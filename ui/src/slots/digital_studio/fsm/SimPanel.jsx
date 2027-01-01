import { Pause, Play, RotateCcw, SkipBack, StepForward } from "lucide-react";
import { StatusChip } from "../logic/StatusChip.jsx";
import { allTokens } from "../utils.js";
import { FsmTiming } from "./FsmTiming.jsx";

const ICON = { size: 15, strokeWidth: 1.75, "aria-hidden": true };

/** What goes in: one value per clock. */
export function SimInput({ inputNames, inputString, onInput, simResult, running, onRun }) {
  const nBits = inputNames.length;
  const clean = (v) => (nBits === 1 ? v.replace(/[^01]/g, "") : v.replace(/[^01 ]/g, "").replace(/ {2,}/g, " ").replace(/^ /, ""));
  const tokens = allTokens(nBits);
  const append = (tk) => onInput((s) => (nBits === 1 || !s.trim() ? `${s.trim()}${tk}` : `${s.trim()} ${tk}`));
  const drop = () => onInput((s) => (nBits === 1 ? s.slice(0, -1) : s.trim().split(/\s+/).slice(0, -1).join(" ")));
  return (
    <>
      <div className="ds-sim-bar">
        <label className="ds-inspector-field ds-sim-field">
          Input {inputNames.join("")}, one value per clock
          <input
            type="text"
            value={inputString}
            onChange={(e) => onInput(clean(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && onRun()}
            aria-label="Simulation input string"
            placeholder={nBits > 1 ? "10 01 11" : "1011"}
            spellCheck={false}
          />
        </label>
        {tokens.length <= 4 ? (
          <div className="ds-sim-bitpad" role="group" aria-label="Append bit">
            {tokens.map((tk) => (
              <button key={tk} type="button" className="ds-chip-btn" onClick={() => append(tk)} title={`Append ${tk}`}>
                {tk}
              </button>
            ))}
            <button type="button" className="ds-chip-btn" onClick={drop} aria-label="Backspace" title="Remove the last input">
              {"\u232B"}
            </button>
          </div>
        ) : null}
        <button type="button" className="cs-btn cs-btn-primary ds-sim-run" onClick={onRun} disabled={running}>
          Run
        </button>
      </div>
      {simResult && !simResult.ok ? (
        <p className="ds-error-hint" role="alert">
          {(simResult.errors || []).join("; ") || simResult.error}
        </p>
      ) : null}
    </>
  );
}

/** Step through the run. The state that is active lights up in the picture. */
export function SimPlayer({ simResult, simStatus, stale, playIdx, playing, onPlay, onStep, onReset }) {
  const trace = simResult?.trace || [];
  const hasTrace = simResult?.ok && trace.length > 0;
  const outWidth = trace.length ? String(trace[0].output ?? "").length : 1;
  return (
    <div className="ds-sim-bar ds-sim-player">
        <div className="ds-sim-transport" role="group" aria-label="Playback">
          <button type="button" className="cs-tool-btn is-icon" onClick={onReset} disabled={!hasTrace} aria-label="Reset" title="Reset to the start">
            <RotateCcw {...ICON} />
          </button>
          <button type="button" className="cs-tool-btn is-icon" onClick={() => onStep(-1)} disabled={!hasTrace} aria-label="Prev" title="Previous step">
            <SkipBack {...ICON} />
          </button>
          <button type="button" className="cs-tool-btn is-icon" onClick={onPlay} disabled={!hasTrace} aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}>
            {playing ? <Pause {...ICON} /> : <Play {...ICON} />}
          </button>
          <button type="button" className="cs-tool-btn is-icon" onClick={() => onStep(1)} disabled={!hasTrace} aria-label="Step" title="Next step">
            <StepForward {...ICON} />
          </button>
        </div>
      {hasTrace ? (
        <p className="ds-sim-line" data-testid="sim-summary">
          <span>
            Output <strong className="ds-sop">{trace.map((t) => t.output).join(outWidth > 1 ? " " : "")}</strong>
          </span>
          <span>
            Final state <strong>{simResult.final_state || "\u2014"}</strong>
          </span>
          <span className="tabular-nums">
            Step <strong>{playIdx < 0 ? "\u2014" : playIdx + 1}/{trace.length}</strong>
          </span>
        </p>
      ) : (
        <p>Press Simulate to run the input.</p>
      )}
      <StatusChip status={simStatus} testId="sim-status" title={stale ? "The machine changed after this run" : "Output matches the state table step for step"} />
    </div>
  );
}

/** The run on a time axis, and the same run as a table. */
export function SimDiagram({ diagram, inputNames, outputNames, simResult, stale, playIdx, onPick }) {
  const trace = simResult?.trace || [];
  if (!simResult?.ok || !trace.length) return <p>Press Simulate to see the input, the state and the output, clock by clock.</p>;
  return (
    <div className="tb-scroll" tabIndex={0} role="group" aria-label="Timing diagram">
      <FsmTiming trace={trace} diagram={diagram} inputNames={inputNames} outputNames={outputNames} playIdx={playIdx} onPick={onPick} stale={stale} />
    </div>
  );
}

export function SimTrace({ trace, outputNames, playIdx }) {
  return (
    <div className="tb-scroll" tabIndex={0} role="group" aria-label="The run as a table">
      <table className="ds-table ds-table-compact" data-testid="sim-trace">
        <thead>
          <tr>
            <th>Clock</th>
            <th>State</th>
            <th>Input</th>
            <th>Next state</th>
            <th>Output {outputNames.join("")}</th>
          </tr>
        </thead>
        <tbody>
          {trace.map((t, i) => (
            <tr key={i} className={i === playIdx ? "is-current" : ""}>
              <td>{i + 1}</td>
              <td>{t.state}</td>
              <td>{t.input}</td>
              <td>{t.next}</td>
              <td>{t.output}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
