import { useId, useRef } from "react";
import { H, M, W, clamp, scale, ticks, toPath } from "./plot.js";

/**
 * One line chart for every lesson. Keep the axes fixed while a control moves, so only the curves change.
 *
 * x, y     [min, max] of each axis; xLabel, yLabel with units
 * lines    [{ points: [[x, y]], tone?: "good"|"warn"|"bad"|"ghost"|"second"|"sum", fill?: true }]
 * areas    [{ points, tone }]           filled down to y = 0
 * bands    [{ from, to, tone, label? }] shaded range of x
 * marks    [{ x?, y?, label? }]         dashed reference lines
 * dots     [{ x, y, label?, tone?, onMove? }]  onMove(x, y) makes a dot draggable, by pointer or arrow keys
 */
export function LineChart({ x, y, xLabel, yLabel, lines = [], areas = [], bands = [], marks = [], dots = [], label, xTicks, yTicks, fmtX = String, fmtY = String }) {
  const svg = useRef(null);
  const clip = useId();
  const sx = scale(x[0], x[1], M.l, W - M.r);
  const sy = scale(y[0], y[1], H - M.b, M.t);
  const span = y[1] - y[0];
  const fit = (p) => [sx(p[0]), sy(clamp(p[1], y[0] - span * 4, y[1] + span * 4))];
  const drag = (e, onMove) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    onMove(clamp(x[0] + ((p.x - M.l) / (W - M.r - M.l)) * (x[1] - x[0]), x[0], x[1]), clamp(y[0] + ((H - M.b - p.y) / (H - M.b - M.t)) * span, y[0], y[1]));
  };
  return (
    <svg ref={svg} className="cx-chart" viewBox={`0 0 ${W} ${H}`} role={dots.some((d) => d.onMove) ? "group" : "img"} aria-label={label}>
      <clipPath id={clip}><rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} /></clipPath>
      {bands.map((b, i) => <rect key={i} className={`cx-band is-${b.tone || "bad"}`} x={sx(clamp(b.from, ...x))} width={Math.max(0, sx(clamp(b.to, ...x)) - sx(clamp(b.from, ...x)))} y={M.t} height={H - M.t - M.b} />)}
      {(yTicks || ticks(y[0], y[1], 5)).map((v) => (
        <g key={v}><line className="cx-grid" x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} /><text className="cx-tick" x={M.l - 8} y={sy(v) + 4} textAnchor="end">{fmtY(v)}</text></g>
      ))}
      {(xTicks || ticks(x[0], x[1], 6)).map((v) => <text key={v} className="cx-tick" x={sx(v)} y={H - M.b + 18} textAnchor="middle">{fmtX(v)}</text>)}
      <text className="cx-axis" x={W - M.r} y={H - 4} textAnchor="end">{xLabel}</text>
      {yLabel ? <text className="cx-axis" x={M.l + 6} y={M.t + 11}>{yLabel}</text> : null}
      <g clipPath={`url(#${clip})`}>
        {areas.map((a, i) => (a.points.length ? <path key={i} className={`cx-area is-${a.tone || "good"}`} d={`${toPath([[a.points[0][0], 0], ...a.points, [a.points.at(-1)[0], 0]].map(fit))}Z`} /> : null))}
        {lines.map((l, i) => <path key={i} className={l.tone === "ghost" ? "cx-ghost" : `cx-line is-${l.tone || "good"}`} d={toPath(l.points.map(fit))} />)}
        {marks.map((m, i) => (m.x != null
          ? <line key={i} className="cx-mark" x1={sx(m.x)} x2={sx(m.x)} y1={M.t} y2={H - M.b} />
          : <line key={i} className="cx-target" x1={M.l} x2={W - M.r} y1={sy(m.y)} y2={sy(m.y)} />))}
      </g>
      {bands.map((b, i) => (b.label ? <text key={i} className={`cx-zone${b.tone === "good" ? "" : " is-bad"}`} x={(sx(clamp(b.from, ...x)) + sx(clamp(b.to, ...x))) / 2} y={M.t + 26} textAnchor="middle">{b.label}</text> : null))}
      {marks.map((m, i) => (m.label ? (m.x != null
        ? <text key={i} className="cx-note" x={sx(m.x) + (m.x > (x[0] + x[1] * 3) / 4 ? -6 : 6)} y={H - M.b - 8} textAnchor={m.x > (x[0] + x[1] * 3) / 4 ? "end" : "start"}>{m.label}</text>
        : <text key={i} className="cx-note" x={W - M.r - 4} y={sy(m.y) - 7} textAnchor="end">{m.label}</text>) : null))}
      {dots.map((d, i) => {
        const cx = sx(clamp(d.x, ...x));
        const cy = sy(clamp(d.y, ...y));
        const step = [(x[1] - x[0]) / 100, span / 100];
        const keys = { ArrowLeft: [-step[0], 0], ArrowRight: [step[0], 0], ArrowUp: [0, step[1]], ArrowDown: [0, -step[1]] };
        const grab = d.onMove ? {
          tabIndex: 0,
          role: "button",
          "aria-label": `${d.label || "Point"}. Drag it or use the arrow keys.`,
          onPointerDown: (e) => { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); },
          onPointerMove: (e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e, d.onMove),
          onKeyDown: (e) => {
            const k = keys[e.key];
            if (!k) return;
            e.preventDefault();
            d.onMove(clamp(d.x + k[0], ...x), clamp(d.y + k[1], ...y));
          },
        } : {};
        return (
          <g key={i} className={`cx-dot is-${d.tone || "good"}${d.onMove ? " is-grab" : ""}`} transform={`translate(${cx} ${cy})`} {...grab}>
            {d.onMove ? <circle className="cx-halo" r="17" /> : null}
            <circle className="cx-core" r={d.onMove ? 7 : 5} />
            {d.label ? <text className="cx-note is-strong" x={cx > W * 0.72 ? -13 : 13} y={cy < 40 ? 20 : -10} textAnchor={cx > W * 0.72 ? "end" : "start"}>{d.label}</text> : null}
          </g>
        );
      })}
    </svg>
  );
}
