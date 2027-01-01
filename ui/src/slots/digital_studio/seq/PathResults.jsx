import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { WaveCanvas } from "./WaveCanvas.jsx";
import { fmtN, signed } from "./seqModel.js";
import { Sym } from "../../../components/rich.jsx";
import { Tex } from "../../control_studio/Tex.jsx";
import { fmaxTex, holdTex, setupTex } from "./formulas.js";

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

function Handle({ x, y, h, value, limit, label, active, onDown, onMove, onUp, onStep, testId }) {
  const key = (e) => {
    const by = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1 }[e.key];
    if (!by) return;
    e.preventDefault();
    onStep(Math.max(-limit, Math.min(limit, value + by)));
  };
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
        tabIndex={0}
        aria-valuemin={-limit}
        aria-valuemax={limit}
        aria-valuenow={+value.toFixed(3)}
        aria-valuetext={`${fmtN(value)} ns`}
        onKeyDown={key}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <rect className="ds-handle-grip" x={x - 3} y={y + 4} width="6" height={h - 8} rx="3" pointerEvents="none" />
    </g>
  );
}

/** The sentence on top, and the rows of the Numbers table. */
export function pathFacts(seq, analysis, status) {
  const setup = analysis?.setup;
  const hold = analysis?.hold;
  const check = analysis ? status : "";
  const ns = (v, sign) => (v == null ? "-" : `${sign ? signed(v) : fmtN(v)} ns`);
  const pinned = seq.d_offset_ns != null;
  const say = !analysis
    ? "Checking the register path..."
    : pinned && analysis.violations?.length
      ? "You put the D2 edge inside the setup and hold window, so FF2 cannot tell which value to keep."
      : !setup.ok
        ? `The data arrives ${fmtN(Math.abs(setup.slack_ns))} ns too late, so FF2 may keep the wrong value. Slow the clock or shorten the logic.`
        : !hold.ok
          ? `The new data arrives ${fmtN(Math.abs(hold.slack_ns))} ns too soon and disturbs the old value. A slower clock will not fix it.`
          : `The data arrives ${fmtN(setup.slack_ns)} ns before it is needed and stays long enough, so FF2 reads it correctly.`;
  const rows = [
    {
      name: "Setup slack",
      testId: "setup-slack",
      value: ns(setup?.slack_ns, true),
      tone: setup ? (setup.ok ? "ok" : "bad") : null,
      means: pinned
        ? `Time to spare before FF2 reads the data. D is pinned by hand at ${signed(seq.d_offset_ns)} ns from the CLK2 edge, so Q2 can fail even though the logic path has slack. Reset D to follow the logic.`
        : "Time to spare before FF2 reads the data. Below zero, the data is late.",
      check,
    },
    {
      name: "Hold slack",
      testId: "hold-slack",
      value: ns(hold?.slack_ns, true),
      tone: hold ? (hold.ok ? "ok" : "bad") : null,
      means: hold && !hold.ok ? "Below zero, new data arrives too soon. Hold does not depend on the period: a slower clock will not fix it." : "How long the old data stays beyond what FF2 needs after the edge.",
      check,
    },
    { name: <>Fastest clock <Sym k="fmax" /></>, testId: "fmax", value: analysis?.fmax_mhz != null ? `${fmtN(analysis.fmax_mhz, 1)} MHz` : "-", means: "Above this, the data is late.", check },
    { name: "Shortest period", value: ns(analysis?.min_period_ns), means: "The same limit as a time.", check },
    { name: "Data arrives", value: ns(setup?.arrival_ns), means: "After the clock edge at FF1, along the slowest path.", check },
    { name: "Data needed by", value: ns(setup?.required_ns), means: "The next edge at FF2, less the setup time.", check },
    { name: "Window", value: analysis?.window ? `${signed(analysis.window.open_ns)} to ${signed(analysis.window.close_ns)} ns` : "-", means: "Around each CLK2 edge. D2 must not change inside it.", check },
  ];
  return { say, rows };
}

export function PathWorking({ seq, analysis }) {
  if (!analysis) return <p>Checking the register path...</p>;
  const steps = [
    ["Setup: does the slowest data arrive in time?", setupTex(seq, analysis.setup), "setup-working"],
    ["Hold: does the fastest data stay away long enough?", holdTex(seq, analysis.hold), "hold-working"],
  ];
  if (analysis.fmax_mhz != null) steps.push(["Speed: the clock where the setup slack is zero", fmaxTex(seq, analysis), "fmax-working"]);
  return (
    <ol className="tb-steps">
      {steps.map(([title, lines, id]) => (
        <li key={id} data-testid={id}>
          <h3>{title}</h3>
          <Formula lines={lines} />
        </li>
      ))}
    </ol>
  );
}

export function PathResults({ seq, analysis, error, stale, onDrag, onResetD }) {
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

  const dLimit = seq.clock.period_ns * 0.9;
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
    const limit = drag.kind === "skew" ? 5 : dLimit;
    v = Math.max(-limit, Math.min(limit, v));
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

  const dPinned = seq.d_offset_ns != null;

  return (
      <div data-testid="path-results">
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
              labelW={56}
              rowH={38}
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
                      value={seq.clock.skew_ns || 0}
                      limit={5}
                      onStep={(v) => onDrag("skew", +v.toFixed(3))}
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
                      value={seq.d_offset_ns != null ? seq.d_offset_ns : dEdge - edge}
                      limit={dLimit}
                      onStep={(v) => onDrag("d", +v.toFixed(3))}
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
  );
}
