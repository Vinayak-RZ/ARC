import { useEffect, useId, useMemo, useRef, useState } from "react";
import { niceTicks } from "../../studio-engine/math/ticks.js";

/**
 * Small SVG plot for the Signals Studio.
 * series: [{ id, label, points: [[x, y], …], kind: "line" | "stem" | "area" | "dots", style }]
 * Drag anywhere on the plot to move `onDragX` (the τ / t₀ / n cursor).
 */
const PAD = { l: 48, r: 14, t: 10, b: 30 };

const COLOR = {
  primary: "var(--ee-color-primary)",
  secondary: "var(--ee-color-copper)",
  muted: "var(--ee-color-muted)",
  positive: "var(--ee-semantic-up)",
  warn: "var(--ee-semantic-warn)",
  down: "var(--ee-semantic-down)",
};

export function fmt(v, digits = 3) {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  // ponytail: anything below 1e-12 is floating-point noise around zero for these O(1) signals.
  if (a < 1e-12) return "0";
  if (a >= 1e4 || a < 1e-3) return v.toExponential(digits - 1);
  return String(Number(v.toPrecision(digits)));
}

function bounds(series, xDomain, yDomain) {
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = 0;
  let yMax = 0;
  for (const s of series) {
    for (const [x, y] of s.points) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      xMin = Math.min(xMin, x);
      xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y);
      yMax = Math.max(yMax, y);
    }
  }
  if (xDomain) [xMin, xMax] = xDomain;
  if (!(xMax > xMin)) [xMin, xMax] = [xMin - 1 || -1, xMax + 1 || 1];
  if (yDomain) [yMin, yMax] = yDomain;
  else {
    const pad = (yMax - yMin || 1) * 0.08;
    yMin -= yMin < 0 ? pad : 0;
    yMax += pad;
  }
  if (!(yMax > yMin)) yMax = yMin + 1;
  return { xMin, xMax, yMin, yMax };
}

export function Plot({
  series,
  height = 190,
  xLabel,
  yLabel,
  xDomain,
  yDomain,
  markers = [],
  bands = [],
  onDragX,
  ariaLabel,
}) {
  const ref = useRef(null);
  const clip = useId();
  const [w, setW] = useState(520);
  const dragging = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const b = useMemo(() => bounds(series, xDomain, yDomain), [series, xDomain, yDomain]);
  const iw = w - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const X = (x) => PAD.l + ((x - b.xMin) / (b.xMax - b.xMin)) * iw;
  const Y = (y) => PAD.t + ih - ((y - b.yMin) / (b.yMax - b.yMin)) * ih;
  const y0 = Y(Math.min(Math.max(0, b.yMin), b.yMax));

  function toX(evt) {
    const r = evt.currentTarget.getBoundingClientRect();
    const px = ((evt.clientX - r.left) / r.width) * w;
    const v = b.xMin + ((px - PAD.l) / iw) * (b.xMax - b.xMin);
    return Math.min(b.xMax, Math.max(b.xMin, v));
  }

  const drag = onDragX
    ? {
        onPointerDown: (e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          onDragX(toX(e));
        },
        onPointerMove: (e) => dragging.current && onDragX(toX(e)),
        onPointerUp: () => {
          dragging.current = false;
        },
      }
    : {};

  const legend = series.filter((s) => s.label);

  return (
    <figure className="ss-plot" ref={ref}>
      {legend.length ? (
        <figcaption className="ss-legend">
          {legend.map((s) => (
            <span key={s.id}>
              <i style={{ background: COLOR[s.style || "primary"] }} className={s.style === "muted" ? "is-dashed" : ""} />
              {s.label}
            </span>
          ))}
        </figcaption>
      ) : null}
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${w} ${height}`}
        role="img"
        aria-label={ariaLabel || legend.map((s) => s.label).join(", ")}
        className={onDragX ? "is-draggable" : ""}
        {...drag}
      >
        <defs>
          <clipPath id={clip}>
            <rect x={PAD.l} y={PAD.t} width={iw} height={ih} />
          </clipPath>
        </defs>
        {niceTicks(b.yMin, b.yMax, 4).map((t) => (
          <g key={`y${t}`}>
            <line x1={PAD.l} x2={PAD.l + iw} y1={Y(t)} y2={Y(t)} className="ss-grid" />
            <text x={PAD.l - 6} y={Y(t) + 4} textAnchor="end" className="ss-tick">
              {fmt(t)}
            </text>
          </g>
        ))}
        {niceTicks(b.xMin, b.xMax, 6).map((t) => (
          <g key={`x${t}`}>
            <line x1={X(t)} x2={X(t)} y1={PAD.t} y2={PAD.t + ih} className="ss-grid" />
            <text x={X(t)} y={height - 10} textAnchor="middle" className="ss-tick">
              {fmt(t)}
            </text>
          </g>
        ))}
        <g clipPath={`url(#${clip})`}>
          {bands.map((band, i) => (
            <rect
              key={`band${i}`}
              x={X(Math.max(band.from, b.xMin))}
              width={Math.max(0, X(Math.min(band.to, b.xMax)) - X(Math.max(band.from, b.xMin)))}
              y={PAD.t}
              height={ih}
              className={`ss-band is-${band.style || "primary"}`}
            />
          ))}
          <line x1={PAD.l} x2={PAD.l + iw} y1={y0} y2={y0} className="ss-axis" />
          {series.map((s) => (
            <Series key={s.id} s={s} X={X} Y={Y} y0={y0} />
          ))}
          {markers.map((m, i) => (
            <g key={`m${i}`}>
              <line x1={X(m.x)} x2={X(m.x)} y1={PAD.t} y2={PAD.t + ih} className={`ss-marker is-${m.style || "primary"}`} />
              {m.label ? (
                <text x={X(m.x) + 4} y={PAD.t + 12} className="ss-marker-label">
                  {m.label}
                </text>
              ) : null}
            </g>
          ))}
        </g>
        {xLabel ? (
          <text x={PAD.l + iw} y={height - 10} dy={-12} textAnchor="end" className="ss-axis-label">
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text x={PAD.l + 4} y={PAD.t + 10} className="ss-axis-label">
            {yLabel}
          </text>
        ) : null}
      </svg>
    </figure>
  );
}

function Series({ s, X, Y, y0 }) {
  const color = COLOR[s.style || "primary"];
  const pts = s.points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (!pts.length) return null;
  if (s.kind === "stem" || s.kind === "dots") {
    return (
      <g>
        {pts.map(([x, y], i) => (
          <g key={i}>
            {s.kind === "stem" ? <line x1={X(x)} x2={X(x)} y1={y0} y2={Y(y)} stroke={color} strokeWidth="1.5" /> : null}
            <circle cx={X(x)} cy={Y(y)} r={s.r || 3} fill={s.hollow ? "var(--ee-color-surface-card)" : color} stroke={color} strokeWidth="1.5" />
          </g>
        ))}
      </g>
    );
  }
  if (s.kind === "area") {
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("");
    const first = X(pts[0][0]).toFixed(1);
    const last = X(pts[pts.length - 1][0]).toFixed(1);
    return <path d={`M${first},${y0}${d.replace(/^M/, "L")}L${last},${y0}Z`} fill={color} fillOpacity="0.22" stroke="none" />;
  }
  // Lines break at non-finite points, so a phase plot can leave gaps where |X| ≈ 0.
  let pen = "M";
  const d = s.points
    .map(([x, y]) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        pen = "M";
        return "";
      }
      const seg = `${pen}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
      pen = "L";
      return seg;
    })
    .join("");
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={s.width || 2}
      strokeDasharray={s.style === "muted" || s.dashed ? "5 4" : undefined}
      strokeLinejoin="round"
    />
  );
}
