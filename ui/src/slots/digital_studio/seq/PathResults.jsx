import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { WaveCanvas } from "./WaveCanvas.jsx";
import { fmtN, signed } from "./seqModel.js";
import { Tex } from "../../control_studio/Tex.jsx";
import { setupTex, holdTex } from "./formulas.js";

const SNAP = 0.05;
const snap = (v) => Math.round(v / SNAP) * SNAP;

function Formula({ lines }) {
  return (
    <div className="ds-seq-formula" data-testid="formula">
      {lines.map((l, i) => (
        <Tex key={i} tex={l.tex} plain={l.plain} className="ds-formula-line" />
      ))}
    </div>
  );
}

function Stat({ label, value, tone, formula, testId, note, info }) {
  return (
    <div className={`ds-seq-stat${tone ? ` is-${tone}` : ""}`} data-testid={testId}>
      <div className="ds-seq-stat-head">
        <span className="ds-seq-stat-label">{label}</span>
        <strong className="ds-seq-stat-value">{value}</strong>
      </div>
      {formula ? <Formula lines={formula} /> : null}
      {note ? <span className="ds-seq-note">{note}</span> : null}
      {info ? <span className="ds-seq-info">{info}</span> : null}
    </div>
  );
}

/** Closest settled (non-X) D2 event to a time: the edge the user can drag. */
function nearestDEdge(events, around, span) {
  let best = null;
  for (const [t, v] of events || []) {
    if (v === "x" || v === "X" || t === 0) continue;
    if (Math.abs(t - around) > span) continue;
    if (best == null || Math.abs(t - around) < Math.abs(best - around)) best = t;
  }
  return best;
}

function Handle({ x, y, h, kind, label, active, onDown, onMove, onUp, testId }) {
  return (
    <g className={`ds-handle-g${active ? " is-active" : ""}`}>
      <rect
        className="ds-handle-hit"
        data-testid={testId}
        x={x - 11}
        y={y}
        width="22"
        height={h}
        aria-label={label}
        role="slider"
        tabIndex={-1}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <rect className="ds-handle-grip" x={x - 3} y={y + 4} width="6" height={h - 8} rx="3" pointerEvents="none" />
    </g>
  );
}

export function PathResults({ seq, analysis, error, stale, onDrag, onResetD, availH = 0 }) {
  const svgRef = useRef(null);
  const [drag, setDrag] = useState(null); // { kind, delta, t0, v0, settled }
  const wf = analysis?.waveforms;
  const byId = useMemo(() => Object.fromEntries((wf?.signals || []).map((s) => [s.id, s])), [wf]);
  const windows = wf?.windows || [];
  const violations = analysis?.violations || [];
  const openNs = analysis?.window?.open_ns ?? -seq.ff.tsu_ns;
  const ci = windows.length > 1 ? 1 : 0;
  const win = windows[ci];
  const edge = win ? (win.edge_ns ?? win.t_open_ns - openNs) : null;
  const dEdge = edge != null ? nearestDEdge(byId.D2?.events, edge, seq.clock.period_ns) : null;

  // After release, keep the dragged offset until the new analysis arrives so nothing snaps back.
  useEffect(() => {
    setDrag((d) => (d && d.settled && d.analysis !== analysis ? null : d));
  }, [analysis]);
  useEffect(() => {
    if (!drag?.settled) return undefined;
    const id = setTimeout(() => setDrag(null), 900);
    return () => clearTimeout(id);
  }, [drag?.settled]);

  const begin = (kind, base) => (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const t0 = svgRef.current ? ((e.clientX - svgRef.current.getBoundingClientRect().left) ) : 0;
    setDrag({ kind, delta: 0, px0: t0, v0: base, settled: false, analysis });
  };
  const move = (g) => (e) => {
    if (!drag || drag.settled) return;
    const px = e.clientX - svgRef.current.getBoundingClientRect().left;
    const dt = ((px - drag.px0) / g.plotW) * g.tEnd;
    let v = snap(drag.v0 + dt);
    if (drag.kind === "skew") v = Math.max(-5, Math.min(5, v));
    else v = Math.max(-seq.clock.period_ns * 0.9, Math.min(seq.clock.period_ns * 0.9, v));
    const delta = v - drag.v0;
    setDrag((d) => (d ? { ...d, delta } : d));
    onDrag(drag.kind, +v.toFixed(3));
  };
  const end = (e) => {
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setDrag((d) => (d ? { ...d, settled: true, analysis } : d));
  };

  const rows = ["CLK1", "CLK2", "Q1", "D2", "Q2"]
    .filter((id) => byId[id])
    .map((id) => ({ key: id, label: id, kind: id.startsWith("CLK") ? "clock" : id === "Q2" ? "out" : "bit", events: byId[id].events }));
  const rowIdx = (id) => rows.findIndex((r) => r.key === id);

  const setup = analysis?.setup;
  const hold = analysis?.hold;
  const dPinned = seq.d_offset_ns != null;

  return (
    <div className="ds-seq-grid" data-testid="path-results">
      <div className="ds-seq-side">
        <div className={`ds-seq-stats${stale ? " is-stale" : ""}`}>
          <Stat
            label="Setup slack"
            testId="setup-slack"
            value={setup ? `${signed(setup.slack_ns)} ns` : "-"}
            tone={setup ? (setup.ok ? "ok" : "bad") : null}
            formula={setup ? setupTex(seq, setup) : null}
            info={dPinned ? `D is pinned by hand at ${signed(seq.d_offset_ns)} ns from the CLK2 edge, so Q2 can fail even though the logic path has slack. Reset D to follow the logic.` : null}
          />
          <Stat
            label="Hold slack"
            testId="hold-slack"
            value={hold ? `${signed(hold.slack_ns)} ns` : "-"}
            tone={hold ? (hold.ok ? "ok" : "bad") : null}
            formula={hold ? holdTex(seq, hold) : null}
            note={hold && !hold.ok ? "Hold does not depend on the period: a slower clock will not fix it." : null}
          />
          <Stat
            label="Max clock frequency"
            testId="fmax"
            value={analysis?.fmax_mhz != null ? `${fmtN(analysis.fmax_mhz, 1)} MHz` : "-"}
            formula={analysis?.min_period_ns != null ? [{ tex: `T_{\\min} = ${fmtN(analysis.min_period_ns)}\\ \\text{ns}`, plain: `min period ${fmtN(analysis.min_period_ns)} ns` }] : null}
          />
        </div>
      </div>
      <div className="ds-seq-plot">
        {error ? (
          <p className="hint ds-error-hint" role="status" data-testid="seq-error">
            {error}
          </p>
        ) : null}
        {wf ? (
          <>
            <WaveCanvas
              rows={rows}
              tEnd={wf.t_end_ns}
              labelW={50}
              rowH={availH ? Math.max(28, Math.min(46, Math.floor((availH - 20 - 26 - 24 - 44) / 5))) : 30}
              padT={26}
              svgRef={svgRef}
              stale={stale}
              ariaLabel="Register path waveforms"
              testId="path-waveform"
              under={(g) => (
                <g>
                  {windows.map((w, i) => {
                    const bad = !!w.violated;
                    return (
                      <rect
                        key={i}
                        className={`ds-win${bad ? " is-bad" : ""}`}
                        data-testid={bad ? "window-violated" : "window-ok"}
                        x={g.x(w.t_open_ns)}
                        y={g.plotTop - 2}
                        width={Math.max(2, g.x(w.t_close_ns) - g.x(w.t_open_ns))}
                        height={g.axisY - g.plotTop + 2}
                      />
                    );
                  })}
                  {edge != null ? (
                    <line className="ds-wave-toggle" data-testid="capture-edge" x1={g.x(edge)} x2={g.x(edge)} y1={g.plotTop - 2} y2={g.axisY} />
                  ) : null}
                </g>
              )}
              over={(g) => {
                const out = [];
                let vi = 0;
                windows.forEach((w, i) => {
                  const cx = (g.x(w.t_open_ns) + g.x(w.t_close_ns)) / 2;
                  if (w.violated) {
                    const v = violations[vi];
                    vi += 1;
                    out.push(
                      <text key={`l${i}`} className="ds-win-label is-bad" data-testid="violation-label" x={cx} y={g.plotTop - 9} textAnchor="middle">
                        {v ? `${v.kind} ${signed(-Math.abs(v.by_ns))} ns` : "violation"}
                      </text>,
                    );
                  } else if (i === ci) {
                    out.push(
                      <text key={`l${i}`} className="ds-win-label" x={cx} y={g.plotTop - 9} textAnchor="middle">
                        setup / hold window
                      </text>,
                    );
                  }
                });
                const ck = rowIdx("CLK2");
                if (edge != null && ck >= 0) {
                  const shift = drag?.kind === "skew" ? drag.delta : 0;
                  out.push(
                    <Handle
                      key="hclk"
                      testId="drag-clk2"
                      label="Drag the CLK2 edge to change skew"
                      x={g.x(edge + shift)}
                      y={g.tops[ck] + 2}
                      h={g.rowH - 4}
                      active={drag?.kind === "skew"}
                      onDown={begin("skew", seq.clock.skew_ns || 0)}
                      onMove={move(g)}
                      onUp={end}
                    />,
                  );
                }
                const dr = rowIdx("D2");
                if (dEdge != null && dr >= 0) {
                  const shift = drag?.kind === "d" ? drag.delta : 0;
                  out.push(
                    <Handle
                      key="hd"
                      testId="drag-d"
                      label="Drag the D2 edge against the clock"
                      x={g.x(dEdge + shift)}
                      y={g.tops[dr] + 2}
                      h={g.rowH - 4}
                      active={drag?.kind === "d"}
                      onDown={begin("d", seq.d_offset_ns != null ? seq.d_offset_ns : dEdge - edge)}
                      onMove={move(g)}
                      onUp={end}
                    />,
                  );
                }
                return out;
              }}
            />
            <div className="ds-seq-plot-foot">
              <span className="ds-seq-legend">
                <i className="ds-key is-win" /> setup / hold window
                <i className="ds-key is-bad" /> violated
                <i className="ds-key is-x" /> X unknown
              </span>
              <span className="ds-seq-drag-hint">Drag the D2 edge or the CLK2 edge on the waveform</span>
              <button
                type="button"
                className="cs-btn cs-btn-secondary ds-seq-reset"
                onClick={onResetD}
                disabled={!dPinned}
                title={dPinned ? `D is pinned ${signed(seq.d_offset_ns)} ns from the CLK2 edge. Back to the logic delay.` : "D follows tcq plus the logic delay"}
              >
                <RotateCcw size={14} strokeWidth={1.75} aria-hidden />
                <span>Reset D</span>
              </button>
            </div>
          </>
        ) : !error ? (
          <p className="hint">Checking the register path...</p>
        ) : null}
      </div>
    </div>
  );
}
