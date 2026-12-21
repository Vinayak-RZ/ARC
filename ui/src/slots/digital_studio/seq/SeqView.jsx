import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, StepForward } from "lucide-react";
import { CanvasHint } from "../CanvasHint.jsx";
import { HelpButton } from "../../../components/HelpButton.jsx";
import { HELP } from "../help.js";
import { CounterResults } from "./CounterResults.jsx";
import { CounterSchematic } from "./CounterSchematic.jsx";
import { ParamPanel } from "./ParamPanel.jsx";
import { PathResults } from "./PathResults.jsx";
import { PathSchematic } from "./PathSchematic.jsx";
import { setParam } from "./seqModel.js";
import { useSlowMotion } from "./useSlowMotion.js";

const ICON = { size: 15, strokeWidth: 1.75, "aria-hidden": true };

function risingEdges(wf) {
  const clk = (wf?.signals || []).find((s) => s.id === "CLK");
  const out = [];
  let prev = 0;
  for (const [t, v] of clk?.events || []) {
    const lvl = Number(v) ? 1 : 0;
    if (lvl && !prev && t > 0) out.push(t);
    prev = lvl;
  }
  return out;
}

/**
 * The Sequential timing section: parameter panel on the left, a clean schematic on the canvas, and the
 * results dock with slacks and waveforms. Every edit goes through `commit`, the same undoable save path
 * the other sections use.
 */
function useBoxHeight() {
  const ref = useRef(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setH(el.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, h];
}

export function SeqView({ seq, commit, timing, caption, fitApi, resetKey }) {
  const analysis = timing.analysis;
  const [bodyRef, bodyH] = useBoxHeight();
  const isCounter = seq.kind === "counter";

  useEffect(() => {
    if (fitApi) fitApi.current = null;
  }, [fitApi]);

  const onParam = (path, value, target) => commit((s) => setParam(s, path, value), "edit_seq", target || path);
  const onDrag = (kind, value) =>
    commit((s) => (kind === "d" ? { ...s, d_offset_ns: value } : setParam(s, "clock.skew_ns", value)), "edit_seq", kind === "d" ? "d_offset_ns" : "clock.skew_ns");
  const onResetD = () => commit((s) => ({ ...s, d_offset_ns: null }), "reset_d", "d_offset_ns");

  const rip = analysis?.ripple;
  const edges = useMemo(() => (isCounter ? risingEdges(rip?.waveforms) : []), [isCounter, rip]);
  const motion = useSlowMotion({
    tEnd: isCounter ? Number(rip?.waveforms?.t_end_ns) || 0 : 0,
    edges,
    window: (Number(rip?.settle_ns) || 0) + (seq.gate_tpd_ns || 0),
    resetKey,
  });
  const hasMotion = isCounter && !!rip?.waveforms;

  return (
    <>
      <aside className="studio-palette-pane ds-palette ds-seq-palette" aria-label="Parameters">
        <ParamPanel seq={seq} onParam={onParam} />
      </aside>

      <div className="ds-canvas ds-seq-canvas" data-testid="seq-canvas">
        <div className="ds-caption-row">
          {caption ? (
            <p className="ds-caption" data-testid="example-summary" title={caption}>
              {caption}
            </p>
          ) : (
            <span className="ds-caption" />
          )}
          <CanvasHint storageKey="arc.digital.seqHintDismissed">
            {isCounter ? "Press Play to watch the clock edge ripple through" : "Drag the D2 edge or the CLK2 edge below"}
          </CanvasHint>
        </div>
        <div className="ds-canvas-flow is-ready ds-seq-stage">
          {isCounter ? (
            <CounterSchematic seq={seq} analysis={timing.analysis} cursor={motion.t} />
          ) : (
            <PathSchematic seq={seq} analysis={timing.analysis} stale={timing.stale} />
          )}
        </div>
      </div>

      <div className="ds-dock ds-seq-dock">
        <div className="ds-dock-head">
          <h3 className="ds-dock-title">Results</h3>
          <HelpButton topic={HELP[isCounter ? "seq.counter" : "seq.path"]} label="How to read these results" />
          {isCounter ? (
            <span className="ds-dock-sub">Same parameters, both counters</span>
          ) : (
            <span className="ds-dock-sub">Register to register path</span>
          )}
          <span className="ds-dock-spacer" />
          {isCounter ? (
            <>
            <span className="ds-motion-label">Slow motion</span>
            <div className="cs-tool-group ds-motion" role="group" aria-label="Slow motion">
              <button type="button" className="cs-tool-btn is-icon" onClick={motion.reset} disabled={!hasMotion || motion.t == null} aria-label="Reset slow motion" title="Back to the start">
                <RotateCcw {...ICON} />
              </button>
              <button type="button" className="cs-tool-btn is-icon" onClick={motion.step} disabled={!hasMotion} aria-label="Step one clock edge" title="Step one clock edge">
                <StepForward {...ICON} />
              </button>
              <button
                type="button"
                className="cs-tool-btn is-icon"
                onClick={motion.playing ? motion.pause : motion.play}
                disabled={!hasMotion}
                aria-label={motion.playing ? "Pause" : "Play"}
                title={motion.playing ? "Pause" : "Play slow motion"}
              >
                {motion.playing ? <Pause {...ICON} /> : <Play {...ICON} />}
              </button>
            </div>
            </>
          ) : null}
        </div>
        <div className="ds-dock-body ds-seq-body" ref={bodyRef}>
          {isCounter ? (
            <CounterResults seq={seq} analysis={timing.analysis} error={timing.error} stale={timing.stale} cursor={motion.t} availH={bodyH} />
          ) : (
            <PathResults seq={seq} analysis={timing.analysis} error={timing.error} stale={timing.stale} onDrag={onDrag} onResetD={onResetD} availH={bodyH} />
          )}
        </div>
      </div>
    </>
  );
}
