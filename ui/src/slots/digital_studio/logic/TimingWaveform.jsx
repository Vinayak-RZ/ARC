import { useEffect, useRef, useState } from "react";
import { fmtNs } from "./logicModel.js";

const LABEL_W = 72;
const AXIS_H = 24;
const PAD_R = 16;
const PAD_T = 26;
const GROUP_GAP = 8;
const KIND_ORDER = { input: 0, gate: 1, output: 2 };

function niceStep(tEnd) {
  const raw = tEnd / 8;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return pow * 10;
}

function useWidth(fallback = 900) {
  const ref = useRef(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setW(Math.max(360, Math.floor(el.clientWidth || fallback)));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, w];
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

/** Closed shapes under the trace wherever the signal is high, so 0 and 1 read at a glance. */
function highAreas(events, x, yHi, yLo, tEnd) {
  const out = [];
  if (!events?.length) return out;
  for (let i = 0; i < events.length; i += 1) {
    if (!events[i][1]) continue;
    const t0 = events[i][0];
    const t1 = i + 1 < events.length ? events[i + 1][0] : tEnd;
    if (t1 > t0) out.push({ x0: x(t0), x1: x(t1), yHi, yLo });
  }
  return out;
}

/**
 * Digital waveform: rows grouped as inputs, internal nets (topological order), outputs, with a
 * ns axis, glitch spans shaded, the toggle instant and the critical-delay marker.
 *   show      optional list of signal ids to draw (hazard replay)
 *   order     gate ids in topological order
 *   toggle    {input, dir, at} for the dashed toggle line
 */
export function TimingWaveform({
  waveforms,
  glitches = [],
  criticalDelay,
  toggle,
  order = [],
  show,
  stale = false,
  testId = "timing-waveform",
}) {
  const [ref, width] = useWidth();
  const tEnd = Math.max(1, Number(waveforms?.t_end_ns) || 1);
  const topo = new Map(order.map((id, i) => [id, i]));
  let signals = [...(waveforms?.signals || [])];
  if (show) {
    const pos = new Map(show.map((id, i) => [id, i]));
    signals = signals.filter((s) => pos.has(s.id));
  }
  signals.sort(
    (a, b) =>
      (KIND_ORDER[a.kind] ?? 1) - (KIND_ORDER[b.kind] ?? 1) ||
      (topo.get(a.id) ?? 0) - (topo.get(b.id) ?? 0),
  );

  // Row pitch shrinks with the number of signals so the whole waveform fits the dock.
  const ROW_H = signals.length > 9 ? 21 : signals.length > 7 ? 23 : signals.length > 5 ? 25 : 28;

  // Row tops, with a gap between kind groups.
  const tops = [];
  const seps = [];
  let y = PAD_T;
  signals.forEach((s, i) => {
    if (i > 0 && s.kind !== signals[i - 1].kind) {
      seps.push(y + GROUP_GAP / 2);
      y += GROUP_GAP;
    }
    tops.push(y);
    y += ROW_H;
  });
  const axisY = y;
  const height = axisY + AXIS_H;
  const plotW = width - LABEL_W - PAD_R;
  const x = (t) => LABEL_W + (Math.min(Math.max(t, 0), tEnd) / tEnd) * plotW;

  const step = niceStep(tEnd);
  const ticks = [];
  for (let t = 0; t <= tEnd + 1e-9; t += step) ticks.push(+t.toFixed(6));
  const at = toggle?.at;
  const critAt = at != null && criticalDelay != null ? at + criticalDelay : null;

  return (
    <div ref={ref} className="ds-wave-wrap">
      <svg
        className={`ds-wave${stale ? " is-stale" : ""}`}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Gate-level timing waveform"
        data-testid={testId}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="ds-wave-grid" x1={x(t)} x2={x(t)} y1={PAD_T} y2={axisY} />
            <line className="ds-wave-axis" x1={x(t)} x2={x(t)} y1={axisY} y2={axisY + 4} />
            <text className="ds-wave-tick" x={x(t)} y={axisY + 18} textAnchor="middle">
              {fmtNs(t)}
            </text>
          </g>
        ))}
        <text className="ds-wave-tick" x={LABEL_W - 14} y={axisY + 18} textAnchor="end">
          ns
        </text>
        <line className="ds-wave-axis" x1={LABEL_W} x2={LABEL_W + plotW} y1={axisY} y2={axisY} />
        {seps.map((sy) => (
          <line key={sy} className="ds-wave-sep" x1={4} x2={LABEL_W + plotW} y1={sy} y2={sy} />
        ))}

        {signals.map((s, i) => {
          const top = tops[i];
          const yHi = top + 6;
          const yLo = top + ROW_H - 6;
          const spans = glitches.filter((g) => g.signal === s.id);
          return (
            <g key={s.id} data-testid={`wave-${s.id}`} className={`ds-wave-row is-${s.kind}`}>
              <text className="ds-wave-label" x={LABEL_W - 10} y={top + ROW_H / 2 + 4.5} textAnchor="end">
                {s.id}
              </text>
              {highAreas(s.events, x, yHi, yLo, tEnd).map((a, k) => (
                <rect
                  key={k}
                  className="ds-wave-fill"
                  x={a.x0}
                  y={a.yHi}
                  width={a.x1 - a.x0}
                  height={a.yLo - a.yHi}
                />
              ))}
              {spans.map((g, k) => {
                const gx = x(g.t_start_ns);
                const gw = Math.max(3, x(g.t_end_ns) - gx);
                const dur = fmtNs(g.t_end_ns - g.t_start_ns);
                return (
                  <g key={k}>
                    <rect
                      className="ds-wave-glitch"
                      data-testid={`glitch-${s.id}`}
                      x={gx}
                      y={top + 2}
                      width={gw}
                      height={ROW_H - 4}
                    />
                    <text className="ds-wave-glitch-tag" x={gx + gw + 6} y={top + ROW_H / 2 + 4}>
                      glitch {dur} ns
                    </text>
                  </g>
                );
              })}
              <path className="ds-wave-trace" d={stepPath(s.events, x, yHi, yLo, tEnd)} />
            </g>
          );
        })}

        {at != null ? (
          <g data-testid="toggle-marker">
            <line className="ds-wave-toggle" x1={x(at)} x2={x(at)} y1={PAD_T - 6} y2={axisY} />
            <text className="ds-wave-marker-label" x={x(at) - 6} y={PAD_T - 12} textAnchor="end">
              {toggle.input} {toggle.dir} {fmtNs(at)} ns
            </text>
          </g>
        ) : null}
        {critAt != null && critAt <= tEnd ? (
          <g data-testid="critical-marker">
            <line className="ds-wave-crit" x1={x(critAt)} x2={x(critAt)} y1={PAD_T - 6} y2={axisY} />
            <text className="ds-wave-crit-label" x={x(critAt) + 6} y={PAD_T - 12}>
              settles by {fmtNs(critAt)} ns{plotW > 420 ? ` (${fmtNs(criticalDelay)} ns)` : ""}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}
