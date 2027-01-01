import { useEffect, useMemo } from "react";
import { Pause, Play, RotateCcw, StepForward } from "lucide-react";
import { CanvasHint } from "../CanvasHint.jsx";
import { HelpContent } from "../../../components/HelpButton.jsx";
import { NumbersTable, TextbookBody, TextbookPart } from "../../../components/TextbookPage.jsx";
import { HELP } from "../help.js";
import { CounterResults, CounterWorking, counterFacts } from "./CounterResults.jsx";
import { CounterSchematic } from "./CounterSchematic.jsx";
import { ParamPanel } from "./ParamPanel.jsx";
import { PathResults, PathWorking, pathFacts } from "./PathResults.jsx";
import { PathSchematic } from "./PathSchematic.jsx";
import { fmtN, setParam, signed } from "./seqModel.js";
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

export function SeqView({ seq, commit, timing, fitApi, resetKey, example, history }) {
  const analysis = timing.analysis;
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

  const { say, rows } = isCounter ? counterFacts(analysis, timing.status) : pathFacts(seq, analysis, timing.status);
  const ns = (v) => (v == null ? "-" : `${signed(v)} ns`);
  const keys = isCounter
    ? [
        { name: "Ripple", value: `${fmtN(rip?.fmax_mhz, 1)} MHz`, tone: rip?.fails ? "bad" : null },
        { name: "Synchronous", value: `${fmtN(analysis?.sync?.fmax_mhz, 1)} MHz`, tone: analysis?.sync?.fails ? "bad" : null },
        { name: "Ripple glitches", value: (rip?.glitches || []).length },
      ]
    : [
        { name: "Setup slack", value: ns(analysis?.setup?.slack_ns), tone: analysis?.setup && !analysis.setup.ok ? "bad" : null },
        { name: "Hold slack", value: ns(analysis?.hold?.slack_ns), tone: analysis?.hold && !analysis.hold.ok ? "bad" : null },
        { name: "Fastest clock", value: analysis?.fmax_mhz != null ? `${fmtN(analysis.fmax_mhz, 1)} MHz` : "-" },
      ];

  return (
    <TextbookBody
      say={timing.error || say}
      keys={keys}
      picture={
        <>
          <div className="ds-seq-stage" data-testid="seq-canvas" role="group" aria-label="Drawing" tabIndex={0}>
            {isCounter ? <CounterSchematic seq={seq} analysis={analysis} cursor={motion.t} /> : <PathSchematic seq={seq} analysis={analysis} stale={timing.stale} />}
          </div>
          {isCounter ? (
            <div className="ds-sim-bar">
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
              {motion.t != null ? <span className="tabular-nums">{fmtN(motion.t, 1)} ns</span> : null}
            </div>
          ) : null}
          <CanvasHint storageKey="arc.digital.seqHintDismissed">
            {isCounter ? "Press Play to watch the clock edge ripple through" : "Drag the D2 edge or the CLK2 edge in Graphs"}
          </CanvasHint>
        </>
      }
      numbers={<NumbersTable data-testid="seq-numbers" columns={isCounter ? ["Ripple", "Synchronous"] : undefined} rows={rows} />}
      setup={
        <>
          {example}
          <ParamPanel seq={seq} onParam={onParam} />
        </>
      }
      graphs={
        isCounter ? (
          <CounterResults seq={seq} analysis={analysis} error={timing.error} stale={timing.stale} cursor={motion.t} />
        ) : (
          <PathResults seq={seq} analysis={analysis} error={timing.error} stale={timing.stale} onDrag={onDrag} onResetD={onResetD} />
        )
      }
      working={isCounter ? <CounterWorking seq={seq} analysis={analysis} /> : <PathWorking seq={seq} analysis={analysis} />}
      notes={
        <div className="tb-two">
          <TextbookPart title={HELP[isCounter ? "seq.counter" : "seq.path"].title}>
            <HelpContent topic={HELP[isCounter ? "seq.counter" : "seq.path"]} />
          </TextbookPart>
          {history}
        </div>
      }
    />
  );
}
