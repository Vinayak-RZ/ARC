import { useEffect, useRef, useState } from "react";
import { niceTicks } from "../math/ticks.js";

const PAD = { l: 48, r: 48, t: 28, b: 36 };

const TRACE_COLORS = {
  vc: "#285FC5",
  probe: "#285FC5",
  v1: "#E07A3F",
  i_r1: "#1A6B45",
  i_l1: "#6366F1",
};

function colorFor(trace) {
  return TRACE_COLORS[trace.id] || (trace.kind === "current" ? "#1A6B45" : "#285FC5");
}

function mapX(t, tMin, tMax, w) {
  return PAD.l + ((t - tMin) / (tMax - tMin || 1)) * (w - PAD.l - PAD.r);
}

function mapY(v, vMin, vMax, h) {
  return PAD.t + (h - PAD.t - PAD.b) - ((v - vMin) / (vMax - vMin || 1)) * (h - PAD.t - PAD.b);
}

function pathFor(points, tMin, tMax, yMin, yMax, w, h) {
  if (!points?.length) return "";
  return points
    .map(([t, v], i) => {
      const x = mapX(t, tMin, tMax, w);
      const y = mapY(v, yMin, yMax, h);
      return `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

/**
 * Compact multi-trace SVG plot for Circuit Studio dock.
 * Dual Y-axis when voltage and current traces are both visible.
 */
export function CircuitWaveformPlot({
  traces = [],
  tEndMs = 20,
  peak = null,
  finalV = null,
  showPeakPill = true,
}) {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 420, h: 180 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setSize({ w: Math.max(200, r.width), h: Math.max(150, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const voltages = traces.filter((t) => t.kind !== "current");
  const currents = traces.filter((t) => t.kind === "current");
  const dual = voltages.length > 0 && currents.length > 0;
  const tMin = 0;
  const tMax = Math.max(tEndMs || 20, ...traces.flatMap((tr) => (tr.points || []).map(([t]) => t)), 1);

  let vMin = 0;
  let vMax = 14;
  if (voltages.length) {
    const vals = voltages.flatMap((tr) => (tr.points || []).map(([, v]) => v));
    if (vals.length) {
      vMin = Math.min(0, ...vals);
      vMax = Math.max(...vals, peak?.v ?? 0, Number.isFinite(finalV) ? finalV : 0, 1);
      const pad = (vMax - vMin) * 0.08 || 1;
      vMax += pad;
    }
  }

  let iMin = 0;
  let iMax = 1;
  if (currents.length) {
    const vals = currents.flatMap((tr) => (tr.points || []).map(([, v]) => v * 1000));
    if (vals.length) {
      iMin = Math.min(0, ...vals);
      iMax = Math.max(...vals, 1e-3);
      const pad = (iMax - iMin) * 0.1 || 0.1;
      iMax += pad;
      if (iMin < 0) iMin -= pad;
    }
  }

  const { w, h } = size;
  const xTicks = niceTicks(tMin, tMax, 6);
  const yTicks = niceTicks(vMin, vMax, 5);
  const iTicks = dual || (!voltages.length && currents.length) ? niceTicks(iMin, iMax, 4) : [];

  const onlyCurrent = !voltages.length && currents.length > 0;
  const title =
    traces.length === 1 && traces[0].id === "vc"
      ? { main: "Capacitor Voltage", sub: "V(c)" }
      : traces.length === 1
        ? { main: traces[0].label, sub: "" }
        : { main: "Transient Waveforms", sub: "" };

  const peakOk =
    showPeakPill &&
    peak &&
    Number.isFinite(peak.v) &&
    Number.isFinite(peak.tMs) &&
    voltages.some((t) => t.id === "vc" || t.id === "probe");

  let pillX = 0;
  let pillY = 0;
  let peakCx = 0;
  let peakCy = 0;
  if (peakOk) {
    peakCx = mapX(peak.tMs, tMin, tMax, w);
    peakCy = mapY(peak.v, vMin, vMax, h);
    const pillW = 148;
    const pillH = 22;
    pillX = Math.min(Math.max(peakCx + 10, PAD.l), w - PAD.r - pillW);
    pillY = Math.max(peakCy - pillH - 10, PAD.t);
  }

  const yLabel = onlyCurrent ? "Current (mA)" : "Voltage (V)";

  return (
    <div className="cs-wave-plot se-waveform" ref={ref}>
      <div className="cs-wave-plot-title">
        <span className="cs-wave-plot-main">{title.main}</span>
        {title.sub ? <span className="cs-wave-plot-sub">{title.sub}</span> : null}
      </div>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title.main}>
        {xTicks.map((t) => {
          const x = mapX(t, tMin, tMax, w);
          return (
            <line
              key={`xg-${t}`}
              x1={x}
              x2={x}
              y1={PAD.t}
              y2={h - PAD.b}
              stroke="var(--ee-color-hairline)"
              strokeOpacity={0.65}
            />
          );
        })}
        {(onlyCurrent ? iTicks : yTicks).map((v) => {
          const y = mapY(v, onlyCurrent ? iMin : vMin, onlyCurrent ? iMax : vMax, h);
          return (
            <line
              key={`yg-${v}`}
              x1={PAD.l}
              x2={w - PAD.r}
              y1={y}
              y2={y}
              stroke="var(--ee-color-hairline)"
              strokeOpacity={0.65}
            />
          );
        })}
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={h - PAD.b} stroke="var(--ee-color-muted)" />
        <line
          x1={PAD.l}
          x2={w - PAD.r}
          y1={h - PAD.b}
          y2={h - PAD.b}
          stroke="var(--ee-color-muted)"
        />
        {dual ? (
          <line
            x1={w - PAD.r}
            x2={w - PAD.r}
            y1={PAD.t}
            y2={h - PAD.b}
            stroke="var(--ee-color-muted)"
          />
        ) : null}

        {voltages.map((tr) => (
          <path
            key={tr.id}
            d={pathFor(tr.points, tMin, tMax, vMin, vMax, w, h)}
            fill="none"
            stroke={colorFor(tr)}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {currents.map((tr) => {
          const pts = (tr.points || []).map(([t, v]) => [t, v * 1000]);
          return (
            <path
              key={tr.id}
              d={pathFor(pts, tMin, tMax, onlyCurrent || dual ? iMin : vMin, onlyCurrent || dual ? iMax : vMax, w, h)}
              fill="none"
              stroke={colorFor(tr)}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}

        {peakOk ? (
          <>
            <circle
              cx={peakCx}
              cy={peakCy}
              r={4}
              fill="var(--ee-color-primary)"
              stroke="var(--ee-color-surface-card)"
              strokeWidth={1.5}
            />
            <rect
              x={pillX}
              y={pillY}
              width={148}
              height={22}
              rx={6}
              fill="var(--ee-color-primary-tint)"
              stroke="var(--ee-color-primary)"
              strokeOpacity={0.28}
            />
            <text
              x={pillX + 74}
              y={pillY + 15}
              textAnchor="middle"
              fontSize={11}
              fill="var(--ee-color-primary-ink)"
            >
              {`Peak: ${peak.v.toFixed(3)} V at ${peak.tMs.toFixed(3)} ms`}
            </text>
          </>
        ) : null}
        {!showPeakPill && Number.isFinite(finalV) && voltages.some((t) => t.id === "vc" || t.id === "probe") ? (
          <text
            x={w - PAD.r}
            y={PAD.t + 12}
            textAnchor="end"
            fontSize={11}
            fill="var(--ee-color-muted)"
          >
            {`Final: ${finalV.toFixed(3)} V`}
          </text>
        ) : null}

        {xTicks.map((t) => (
          <text
            key={`xt-${t}`}
            x={mapX(t, tMin, tMax, w)}
            y={h - 10}
            textAnchor="middle"
            fontSize={11}
            fill="var(--ee-color-muted)"
          >
            {Number.isInteger(t) ? t : t.toFixed(1)}
          </text>
        ))}
        {(onlyCurrent ? iTicks : yTicks).map((v) => (
          <text
            key={`yt-${v}`}
            x={PAD.l - 6}
            y={mapY(v, onlyCurrent ? iMin : vMin, onlyCurrent ? iMax : vMax, h) + 4}
            textAnchor="end"
            fontSize={11}
            fill="var(--ee-color-muted)"
          >
            {v.toFixed(1)}
          </text>
        ))}
        {dual
          ? iTicks.map((v) => (
              <text
                key={`it-${v}`}
                x={w - PAD.r + 6}
                y={mapY(v, iMin, iMax, h) + 4}
                textAnchor="start"
                fontSize={11}
                fill="var(--ee-color-copper)"
              >
                {v.toFixed(1)}
              </text>
            ))
          : null}

        <text
          x={w / 2}
          y={h - 2}
          textAnchor="middle"
          fontSize={11}
          fill="var(--ee-color-body)"
        >
          Time (ms)
        </text>
        <text
          x={14}
          y={h / 2}
          textAnchor="middle"
          fontSize={11}
          fill="var(--ee-color-body)"
          transform={`rotate(-90 14 ${h / 2})`}
        >
          {yLabel}
        </text>
        {dual ? (
          <text
            x={w - 12}
            y={h / 2}
            textAnchor="middle"
            fontSize={11}
            fill="var(--ee-color-copper)"
            transform={`rotate(90 ${w - 12} ${h / 2})`}
          >
            Current (mA)
          </text>
        ) : null}
      </svg>
    </div>
  );
}

export { TRACE_COLORS, colorFor as traceColor };
