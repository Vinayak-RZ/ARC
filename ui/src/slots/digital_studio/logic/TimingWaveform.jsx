import { fmtNs } from "./logicModel.js";

const LABEL_W = 64;
const ROW_H = 26;
const AXIS_H = 26;
const PLOT_W = 900;
const PAD_R = 12;
const PAD_T = 16;

function niceStep(tEnd) {
  const raw = tEnd / 8;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return pow * 10;
}

function stepPath(events, x, yHi, yLo, tEnd) {
  if (!events?.length) return "";
  const y = (v) => (v ? yHi : yLo);
  let d = `M${x(events[0][0])} ${y(events[0][1])}`;
  let cur = events[0][1];
  for (const [t, v] of events.slice(1)) {
    d += ` H${x(t)}`;
    if (v !== cur) d += ` V${y(v)}`;
    cur = v;
  }
  return `${d} H${x(tEnd)}`;
}

const ORDER = { input: 0, gate: 1, output: 2 };

/**
 * Digital waveform: one row per signal (inputs, internal nets, outputs), ns axis,
 * glitch spans shaded, and a marker at the critical delay after the toggle.
 */
export function TimingWaveform({ waveforms, glitches = [], criticalDelay, toggleAt, stale = false }) {
  const tEnd = Math.max(1, Number(waveforms?.t_end_ns) || 1);
  const signals = [...(waveforms?.signals || [])].sort(
    (a, b) => (ORDER[a.kind] ?? 1) - (ORDER[b.kind] ?? 1),
  );
  const x = (t) => LABEL_W + (Math.min(Math.max(t, 0), tEnd) / tEnd) * PLOT_W;
  const height = PAD_T + signals.length * ROW_H + AXIS_H;
  const width = LABEL_W + PLOT_W + PAD_R;
  const step = niceStep(tEnd);
  const ticks = [];
  for (let t = 0; t <= tEnd + 1e-9; t += step) ticks.push(+t.toFixed(6));
  const critAt = toggleAt != null && criticalDelay != null ? toggleAt + criticalDelay : null;
  const axisY = PAD_T + signals.length * ROW_H;

  return (
    <svg
      className={`ds-wave${stale ? " is-stale" : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Gate-level timing waveform"
      data-testid="timing-waveform"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line className="ds-wave-grid" x1={x(t)} x2={x(t)} y1={PAD_T} y2={axisY} />
          <line className="ds-wave-axis" x1={x(t)} x2={x(t)} y1={axisY} y2={axisY + 4} />
          <text className="ds-wave-tick" x={x(t)} y={axisY + 16} textAnchor="middle">
            {fmtNs(t)}
          </text>
        </g>
      ))}
      <text className="ds-wave-tick" x={width - PAD_R} y={axisY + 16} textAnchor="end">
        ns
      </text>
      <line className="ds-wave-axis" x1={LABEL_W} x2={LABEL_W + PLOT_W} y1={axisY} y2={axisY} />

      {signals.map((s, i) => {
        const top = PAD_T + i * ROW_H;
        const yHi = top + 6;
        const yLo = top + ROW_H - 6;
        const spans = glitches.filter((g) => g.signal === s.id);
        return (
          <g key={s.id} data-testid={`wave-${s.id}`} className={`ds-wave-row is-${s.kind}`}>
            <text className="ds-wave-label" x={LABEL_W - 8} y={top + ROW_H / 2 + 4} textAnchor="end">
              {s.id}
            </text>
            {spans.map((g, k) => (
              <rect
                key={k}
                className="ds-wave-glitch"
                data-testid={`glitch-${s.id}`}
                x={x(g.t_start_ns)}
                y={top + 2}
                width={Math.max(2, x(g.t_end_ns) - x(g.t_start_ns))}
                height={ROW_H - 4}
              />
            ))}
            <path className="ds-wave-trace" d={stepPath(s.events, x, yHi, yLo, tEnd)} />
          </g>
        );
      })}

      {toggleAt != null ? (
        <line className="ds-wave-toggle" x1={x(toggleAt)} x2={x(toggleAt)} y1={PAD_T} y2={axisY} />
      ) : null}
      {critAt != null && critAt <= tEnd ? (
        <g data-testid="critical-marker">
          <line className="ds-wave-crit" x1={x(critAt)} x2={x(critAt)} y1={PAD_T} y2={axisY} />
          <text className="ds-wave-crit-label" x={x(critAt) + 4} y={PAD_T - 5}>
            critical delay {fmtNs(criticalDelay)} ns
          </text>
        </g>
      ) : null}
    </svg>
  );
}
