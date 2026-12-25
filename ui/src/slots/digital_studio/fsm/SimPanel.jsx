import { Pause, Play, RotateCcw, SkipBack, StepForward } from "lucide-react";
import { StatusChip } from "../logic/StatusChip.jsx";
import { allTokens } from "../utils.js";
import { FsmTiming } from "./FsmTiming.jsx";

const ICON = { size: 15, strokeWidth: 1.75, "aria-hidden": true };

export function SimPanel({
  diagram,
  inputNames,
  outputNames,
  inputString,
  onInput,
  simResult,
  simStatus,
  stale,
  running,
  onRun,
  playIdx,
  playing,
  onPlay,
  onPick,
  onStep,
  onReset,
}) {
  const nBits = inputNames.length;
  const trace = simResult?.trace || [];
  const hasTrace = simResult?.ok && trace.length > 0;
  const clean = (v) => (nBits === 1 ? v.replace(/[^01]/g, "") : v.replace(/[^01 ]/g, "").replace(/ {2,}/g, " ").replace(/^ /, ""));
  const tokens = allTokens(nBits);
  const append = (tk) => onInput((s) => (nBits === 1 || !s.trim() ? `${s.trim()}${tk}` : `${s.trim()} ${tk}`));
  const drop = () => onInput((s) => (nBits === 1 ? s.slice(0, -1) : s.trim().split(/\s+/).slice(0, -1).join(" ")));
  const outWidth = trace.length ? String(trace[0].output ?? "").length : 1;
  return (
    <div className="ds-panel-body ds-sim">
      <div className="ds-sim-bar">
        <label className="ds-sim-field">
          <span className="ds-sr">Input sequence</span>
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
        <span className="ds-sim-chip">
          <StatusChip status={simStatus} testId="sim-status" title={stale ? "The machine changed after this run" : "Output matches the state table step for step"} />
        </span>
      </div>

      {simResult && !simResult.ok ? (
        <p className="hint ds-error-hint" role="alert">
          {(simResult.errors || []).join("; ") || simResult.error}
        </p>
      ) : null}

      {hasTrace ? (
        <>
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
          <div className="ds-scroll ds-scroll-x" tabIndex={0} role="group" aria-label="Timing diagram">
            <FsmTiming trace={trace} diagram={diagram} inputNames={inputNames} outputNames={outputNames} playIdx={playIdx} onPick={onPick} stale={stale} />
          </div>
        </>
      ) : !simResult ? (
        <p className="hint ds-panel-empty">Enter an input sequence and press Run. The active state lights up on the canvas.</p>
      ) : null}
    </div>
  );
}
