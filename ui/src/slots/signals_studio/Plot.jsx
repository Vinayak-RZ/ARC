import { useEffect, useId, useMemo, useRef, useState } from "react";
import { niceTicks } from "../../studio-engine/math/ticks.js";

/**
 * Small SVG plot for the Signals Studio.
 * series: [{ id, label, points: [[x, y], …], kind: "line" | "stem" | "area" | "dots", style }]
 * Drag anywhere on the plot to move `onDragX` (the τ / t₀ / n cursor).
 * Hover (or focus the plot and use ←/→, Shift for bigger steps, Enter to move the drag cursor
 * there, Esc to clear) shows every trace's value at that x. Plots given the same `link` share
 * that cursor, so the time panels of one view read off the same instant.
 */
const PAD = { l: 48, r: 14, t: 10, b: 30 };

// Linked cursors: plots with the same `link` key show the same hover x.
const linked = new Map(); // key -> Set<setter>
function shareCursor(key, x, from) {
  for (const set of linked.get(key) || []) if (set !== from) set(x);
}
// The y-axis label sits in its own strip above the plot, so it never covers a trace.
const Y_LABEL_STRIP = 16;
const CHAR_PX = 6.5;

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

function bounds(series, xDomain, yDomain, onlyInside = false) {
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = 0;
  let yMax = 0;
  for (const s of series) {
    for (const [x, y] of s.points) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (onlyInside && (x < xDomain[0] || x > xDomain[1])) continue;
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

/**
 * Ticks for an x axis that holds log₁₀ values: 1, 2, 5 × 10ᵏ when they fit, else decades only.
 * Returns positions in log₁₀ units.
 */
export function logAxisTicks(lo, hi) {
  const out = [];
  for (let e = Math.floor(lo); e <= Math.ceil(hi); e += 1) {
    for (const m of [1, 2, 5]) {
      const v = e + Math.log10(m);
      if (v >= lo - 1e-9 && v <= hi + 1e-9) out.push(v);
    }
  }
  return out.length > 9 ? out.filter((v) => Math.abs(v - Math.round(v)) < 1e-9) : out;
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
  xLog = false,
  link,
}) {
  const ref = useRef(null);
  const clip = useId();
  const [w, setW] = useState(520);
  const dragging = useRef(false);
  // Hover: a crosshair with each trace's value. Zoom: the +/− buttons narrow the x range.
  const [hover, setHoverLocal] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [keyboard, setKeyboard] = useState(false);
  const setHover = (x) => {
    setHoverLocal(x);
    if (link) shareCursor(link, x, setHoverLocal);
  };

  useEffect(() => {
    if (!link) return undefined;
    if (!linked.has(link)) linked.set(link, new Set());
    linked.get(link).add(setHoverLocal);
    return () => linked.get(link)?.delete(setHoverLocal);
  }, [link]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const b = useMemo(() => bounds(series, zoom || xDomain, yDomain, Boolean(zoom)), [series, xDomain, yDomain, zoom]);
  const top = PAD.t + (yLabel ? Y_LABEL_STRIP : 0);
  const iw = w - PAD.l - PAD.r;
  const ih = height - top - PAD.b;
  const X = (x) => PAD.l + ((x - b.xMin) / (b.xMax - b.xMin)) * iw;
  const Y = (y) => top + ih - ((y - b.yMin) / (b.yMax - b.yMin)) * ih;
  // The x-axis label shares the tick row at the right end; ticks that would run into it are dropped.
  const xLabelLeft = xLabel ? PAD.l + iw - xLabel.length * CHAR_PX - 8 : Infinity;
  const xTicks = (xLog ? logAxisTicks(b.xMin, b.xMax) : niceTicks(b.xMin, b.xMax, 6))
    .map((t) => ({ t, text: fmt(xLog ? 10 ** t : t) }))
    .filter(({ t, text }) => X(t) + (text.length * CHAR_PX) / 2 < xLabelLeft);
  const y0 = Y(Math.min(Math.max(0, b.yMin), b.yMax));

  function toX(evt) {
    const r = evt.currentTarget.getBoundingClientRect();
    const px = ((evt.clientX - r.left) / r.width) * w;
    const v = b.xMin + ((px - PAD.l) / iw) * (b.xMax - b.xMin);
    return Math.min(b.xMax, Math.max(b.xMin, v));
  }

  const pointer = {
    onPointerDown: (e) => {
      if (!onDragX) return;
      dragging.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onDragX(toX(e));
    },
    onPointerMove: (e) => {
      const x = toX(e);
      if (dragging.current && onDragX) onDragX(x);
      if (e.pointerType !== "touch") setHover(x);
    },
    onPointerUp: () => {
      dragging.current = false;
    },
    onPointerLeave: () => setHover(null),
  };

  function zoomBy(factor) {
    const lo = b.xMin;
    const hi = b.xMax;
    const c = hover ?? (lo + hi) / 2;
    const base = xDomain || [bounds(series).xMin, bounds(series).xMax];
    const span = Math.min((hi - lo) * factor, base[1] - base[0]);
    if (span >= base[1] - base[0] - 1e-12) {
      setZoom(null);
      return;
    }
    const a = Math.min(Math.max(c - span / 2, base[0]), base[1] - span);
    setZoom([a, a + span]);
  }

  function onKeyDown(e) {
    const span = b.xMax - b.xMin;
    const stepX = span * (e.shiftKey ? 0.1 : 0.01);
    const here = hover ?? (b.xMin + b.xMax) / 2;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setKeyboard(true);
      setHover(Math.min(b.xMax, Math.max(b.xMin, here + (e.key === "ArrowRight" ? stepX : -stepX))));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setKeyboard(true);
      setHover(e.key === "Home" ? b.xMin : b.xMax);
    } else if (e.key === "Enter" && onDragX && hover !== null) {
      e.preventDefault();
      onDragX(hover);
    } else if (e.key === "Escape") {
      setHover(null);
    }
  }

  const legend = series.filter((s) => s.label);
  const readings =
    hover === null
      ? []
      : series
          .filter((s) => s.label && s.kind !== "area")
          .map((s) => ({ s, p: nearest(s.points, hover, s.kind === "stem" || s.kind === "dots" ? (b.xMax - b.xMin) / 40 : Infinity) }))
          .filter(({ p }) => p);
  const hoverLeft = hover === null ? 0 : (X(hover) / w) * 100;

  return (
    <figure className="ss-plot" ref={ref}>
      <div className="ss-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom in" title="Zoom in (around the cursor)" onClick={() => zoomBy(0.5)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={!zoom} onClick={() => zoomBy(2)}>
          −
        </button>
        <button type="button" aria-label="Reset zoom" title="Show everything" disabled={!zoom} onClick={() => setZoom(null)}>
          ⟲
        </button>
      </div>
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
        aria-label={`${ariaLabel || legend.map((s) => s.label).join(", ")}. Use the left and right arrow keys to read values${onDragX ? ", Enter to move the cursor there" : ""}.`}
        aria-roledescription="plot"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => setKeyboard(true)}
        onBlur={() => {
          setKeyboard(false);
          setHover(null);
        }}
        className={onDragX ? "is-draggable" : ""}
        {...pointer}
      >
        <defs>
          <clipPath id={clip}>
            <rect x={PAD.l} y={top} width={iw} height={ih} />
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
        {xTicks.map(({ t, text }) => (
          <g key={`x${t}`}>
            <line x1={X(t)} x2={X(t)} y1={top} y2={top + ih} className="ss-grid" />
            <text x={X(t)} y={height - 10} textAnchor="middle" className="ss-tick">
              {text}
            </text>
          </g>
        ))}
        <g clipPath={`url(#${clip})`}>
          {bands.map((band, i) => (
            <rect
              key={`band${i}`}
              x={X(Math.max(band.from, b.xMin))}
              width={Math.max(0, X(Math.min(band.to, b.xMax)) - X(Math.max(band.from, b.xMin)))}
              y={top}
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
              <line x1={X(m.x)} x2={X(m.x)} y1={top} y2={top + ih} className={`ss-marker is-${m.style || "primary"}`} />
              {m.label ? (
                <text x={X(m.x) + 4} y={top + 12} className="ss-marker-label">
                  {m.label}
                </text>
              ) : null}
            </g>
          ))}
        </g>
        {hover !== null ? <line x1={X(hover)} x2={X(hover)} y1={top} y2={top + ih} className="ss-crosshair" /> : null}
        {xLabel ? (
          <text x={PAD.l + iw} y={height - 10} textAnchor="end" className="ss-axis-label">
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text x={4} y={PAD.t + 8} className="ss-axis-label">
            {yLabel}
          </text>
        ) : null}
      </svg>
      {readings.length ? (
        <div className={`ss-hover${hoverLeft > 60 ? " is-left" : ""}`} style={{ left: `${hoverLeft}%` }} aria-hidden="true">
          <div className="ss-hover-x">
            {xLabel ? `${xLabel.split(" ")[0]} = ` : ""}
            {fmt(xLog ? 10 ** hover : hover)}
          </div>
          {readings.map(({ s, p }) => (
            <div key={s.id}>
              <i style={{ background: COLOR[s.style || "primary"] }} />
              {s.label}: <b>{fmt(p[1])}</b>
            </div>
          ))}
        </div>
      ) : null}
      {keyboard ? (
        <p className="ss-sr-only" aria-live="polite">
          {hover === null
            ? ""
            : `${xLabel ? xLabel.split(" ")[0] : "x"} = ${fmt(xLog ? 10 ** hover : hover)}: ` +
              readings.map(({ s, p }) => `${s.label} ${fmt(p[1])}`).join(", ")}
        </p>
      ) : null}
    </figure>
  );
}

/** Point of `points` nearest to x (sorted by x for lines; any order for stems), within maxDx. */
function nearest(points, x, maxDx) {
  let best = null;
  let bd = Infinity;
  for (const p of points) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const d = Math.abs(p[0] - x);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return bd <= maxDx ? best : null;
}

/**
 * Keep the first, lowest, highest and last point in each pixel column, so a 20 000-point
 * trace draws like a 2 000-point one without losing peaks. Gaps (non-finite y) survive.
 */
function decimate(points, X) {
  if (points.length < 3000) return points;
  const out = [];
  let col = null;
  let bucket = [];
  const flush = () => {
    if (!bucket.length) return;
    let lo = bucket[0];
    let hi = bucket[0];
    for (const p of bucket) {
      if (p[1] < lo[1]) lo = p;
      if (p[1] > hi[1]) hi = p;
    }
    const keep = [bucket[0], lo, hi, bucket[bucket.length - 1]].sort((a, b) => a[0] - b[0]);
    for (const p of keep) if (out[out.length - 1] !== p) out.push(p);
    bucket = [];
  };
  for (const p of points) {
    if (!Number.isFinite(p[1])) {
      flush();
      out.push(p);
      continue;
    }
    const c = Math.round(X(p[0]));
    if (c !== col) {
      flush();
      col = c;
    }
    bucket.push(p);
  }
  flush();
  return out;
}

function Series({ s: raw, X, Y, y0 }) {
  const s = raw.kind === "stem" || raw.kind === "dots" ? raw : { ...raw, points: decimate(raw.points, X) };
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
