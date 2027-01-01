import { useEffect, useId, useRef, useState } from "react";
import { fmtN } from "./seqModel.js";

const AXIS_H = 24;
const PAD_R = 14;

function niceStep(tEnd) {
  const raw = tEnd / 8;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return pow * 10;
}

export function useWidth(fallback = 600) {
  const ref = useRef(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setW(Math.max(240, Math.floor(el.clientWidth || fallback)));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, w];
}

const level = (v) => (v === "x" || v === "X" || v == null ? "x" : Number(v) ? 1 : 0);

/** [[t, v], ...] -> [{t0, t1, v}] with v in 0, 1, "x". */
export function segmentsOf(events, tEnd) {
  const out = [];
  const ev = [...(events || [])].sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < ev.length; i += 1) {
    const t0 = Math.max(0, ev[i][0]);
    const t1 = i + 1 < ev.length ? ev[i + 1][0] : tEnd;
    if (t1 > t0) out.push({ t0, t1: Math.min(t1, tEnd), v: level(ev[i][1]) });
  }
  return out;
}

function BitRow({ row, g, top }) {
  const { x, rowH, hatchId } = g;
  const hi = top + 6;
  const lo = top + rowH - 6;
  const segs = segmentsOf(row.events, g.tEnd);
  let d = "";
  let prev = null;
  for (const s of segs) {
    if (s.v === "x") {
      prev = null;
      continue;
    }
    const y = s.v ? hi : lo;
    if (prev === null) d += `M${x(s.t0)} ${y}`;
    else if (prev !== s.v) d += ` V${y}`;
    d += ` H${x(s.t1)}`;
    prev = s.v;
  }
  return (
    <>
      {segs
        .filter((s) => s.v === 1)
        .map((s, i) => (
          <rect key={`f${i}`} className="ds-wave-fill" x={x(s.t0)} y={hi} width={x(s.t1) - x(s.t0)} height={lo - hi} />
        ))}
      {segs
        .filter((s) => s.v === "x")
        .map((s, i) => {
          const w = x(s.t1) - x(s.t0);
          return (
            <g key={`x${i}`} data-testid={`x-${row.key}`}>
              <rect className="ds-wave-x" x={x(s.t0)} y={hi} width={w} height={lo - hi} fill={`url(#${hatchId})`} />
              {w > 16 ? (
                <text className="ds-wave-x-tag" x={x(s.t0) + w / 2} y={(hi + lo) / 2 + 4} textAnchor="middle">
                  X
                </text>
              ) : null}
            </g>
          );
        })}
      <path className="ds-wave-trace" d={d} />
    </>
  );
}

function BusRow({ row, g, top }) {
  const { x, rowH } = g;
  const hi = top + 5;
  const lo = top + rowH - 5;
  const mid = (hi + lo) / 2;
  return (
    <g data-testid={`bus-${row.key}`}>
      {(row.segs || []).map((s, i) => {
        const x0 = x(s.t0);
        const x1 = x(s.t1);
        const w = x1 - x0;
        if (w < 1) return null;
        const c = Math.min(4, w / 3);
        return (
          <g key={i} className={`ds-wave-bus${s.tone ? ` is-${s.tone}` : ""}`} data-testid={s.tone ? `bus-${row.key}-${s.tone}` : undefined}>
            <polygon points={`${x0},${mid} ${x0 + c},${hi} ${x1 - c},${hi} ${x1},${mid} ${x1 - c},${lo} ${x0 + c},${lo}`} />
            {w > 15 ? (
              <text x={x0 + w / 2} y={mid + 4} textAnchor="middle">
                {s.v}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/**
 * Shared waveform surface for the sequential-timing views: aligned rows on one ns axis, hatched
 * bands for unknown (X), and `under` / `over` slots for window shading, glitches, cursors and handles.
 *   rows   [{ key, label, kind: "clock" | "bit" | "out" | "bus", events | segs }]
 *   under  (geometry) => nodes drawn beneath the traces
 *   over   (geometry) => nodes drawn above them
 */
export function WaveCanvas({ rows, tEnd, labelW = 64, rowH = 28, padT = 24, under, over, svgRef, ariaLabel, testId, stale = false, cursor = null }) {
  const [ref, width] = useWidth();
  const hatchId = `hatch-${useId().replace(/:/g, "")}`;
  const end = Math.max(1, Number(tEnd) || 1);
  const plotW = Math.max(120, width - labelW - PAD_R);
  const x = (t) => labelW + (Math.min(Math.max(t, 0), end) / end) * plotW;
  const tops = rows.map((_, i) => padT + i * rowH);
  const axisY = padT + rows.length * rowH;
  const height = axisY + AXIS_H;
  const step = niceStep(end);
  const ticks = [];
  for (let t = 0; t <= end + 1e-9; t += step) ticks.push(+t.toFixed(6));
  const g = { x, tEnd: end, rowH, tops, plotTop: padT, axisY, plotW, labelW, hatchId, width, rows };
  const timeAt = (clientX) => {
    const r = svgRef?.current?.getBoundingClientRect();
    if (!r) return 0;
    return ((clientX - r.left - labelW) / plotW) * end;
  };
  g.timeAt = timeAt;
  return (
    <div ref={ref} className="ds-wave-wrap">
      <svg
        ref={svgRef}
        className={`ds-wave ds-seqwave${stale ? " is-stale" : ""}`}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role={over ? "group" : "img"}
        aria-label={ariaLabel}
        data-testid={testId}
      >
        <defs>
          <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line className="ds-wave-hatch" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="ds-wave-grid" x1={x(t)} x2={x(t)} y1={padT} y2={axisY} />
            <line className="ds-wave-axis" x1={x(t)} x2={x(t)} y1={axisY} y2={axisY + 4} />
            <text className="ds-wave-tick" x={x(t)} y={axisY + 17} textAnchor="middle">
              {fmtN(t, 1)}
            </text>
          </g>
        ))}
        <text className="ds-wave-tick" x={labelW - 10} y={axisY + 17} textAnchor="end">
          ns
        </text>
        <line className="ds-wave-axis" x1={labelW} x2={labelW + plotW} y1={axisY} y2={axisY} />
        {under ? under(g) : null}
        {rows.map((row, i) => (
          <g key={row.key} data-testid={`wave-${row.key}`} className={`ds-wave-row is-${row.kind}`}>
            <text className="ds-wave-label" x={labelW - 10} y={tops[i] + rowH / 2 + 4.5} textAnchor="end">
              {row.label || row.key}
            </text>
            {i > 0 ? <line className="ds-wave-sep" x1={4} x2={labelW + plotW} y1={tops[i]} y2={tops[i]} /> : null}
            {row.kind === "bus" ? <BusRow row={row} g={g} top={tops[i]} /> : <BitRow row={row} g={g} top={tops[i]} />}
          </g>
        ))}
        {over ? over(g) : null}
        {cursor != null ? (
          <g data-testid="wave-cursor" pointerEvents="none">
            <line className="ds-wave-cursor" x1={x(cursor)} x2={x(cursor)} y1={padT - 6} y2={axisY} />
            <text className="ds-wave-cursor-tag" x={x(cursor)} y={padT - 9} textAnchor="middle">
              {fmtN(cursor, 1)} ns
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}

export { AXIS_H };
