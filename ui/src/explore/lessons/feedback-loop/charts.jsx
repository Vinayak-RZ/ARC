import { useRef } from "react";
import { H, M, W, scale, ticks as niceTicks, toPath as path } from "../../kit/plot.js";

/** Output against time. Axes stay put while you drag, so only the curve moves. */
export function ResponseChart({ series, ghost = null, tEnd, yMax = 2, overshoot = null, settle = null, tone }) {
  const x = scale(0, tEnd, M.l, W - M.r);
  const y = scale(-0.2, yMax, H - M.b, M.t);
  const line = (s) => {
    const cut = s.findIndex((p) => Math.abs(p[1]) > 40);
    return path((cut < 0 ? s : s.slice(0, cut + 1)).map((p) => [x(p[0]), y(Math.max(-40, Math.min(40, p[1])))]));
  };
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Output against time after the target jumps to 1">
      <clipPath id="cx-clip"><rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} /></clipPath>
      {niceTicks(0, yMax, 5).map((v) => (
        <g key={v}><line className="cx-grid" x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} /><text className="cx-tick" x={M.l - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>
      ))}
      {niceTicks(0, tEnd, 6).map((v) => <text key={v} className="cx-tick" x={x(v)} y={H - M.b + 18} textAnchor="middle">{v}</text>)}
      <text className="cx-axis" x={W - M.r} y={H - 4} textAnchor="end">time (s)</text>
      <line className="cx-target" x1={M.l} x2={W - M.r} y1={y(1)} y2={y(1)} />
      <text className="cx-note" x={W - M.r - 4} y={y(1) - 7} textAnchor="end">target</text>
      <g clipPath="url(#cx-clip)">
        {ghost ? <path className="cx-ghost" d={line(ghost)} /> : null}
        <path className={`cx-line is-${tone}`} d={line(series)} data-testid="cx-response" />
        {settle != null && settle < tEnd ? <line className="cx-mark" x1={x(settle)} x2={x(settle)} y1={y(0)} y2={y(1)} /> : null}
        {overshoot ? <circle className="cx-peak" cx={x(overshoot[0])} cy={y(overshoot[1])} r="4.5" /> : null}
      </g>
      {settle != null && settle < tEnd * 0.86 ? <text className="cx-note" x={x(settle) + 6} y={y(0.06)}>settled</text> : null}
      {overshoot && overshoot[1] < yMax - 0.12 ? <text className="cx-note" x={x(overshoot[0]) + 9} y={y(overshoot[1]) - 6}>overshoot</text> : null}
    </svg>
  );
}

/** The s-plane. `onMove` makes the upper pole draggable, by pointer or arrow keys. */
export function PolePlane({ poles, trails = null, onMove = null, range = { re: [-6, 2], im: [-4.4, 4.4] } }) {
  const svg = useRef(null);
  const x = scale(range.re[0], range.re[1], M.l, W - M.r);
  const y = scale(range.im[0], range.im[1], H - M.b, M.t);
  const move = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    const re = range.re[0] + ((p.x - M.l) / (W - M.r - M.l)) * (range.re[1] - range.re[0]);
    const im = range.im[0] + ((H - M.b - p.y) / (H - M.b - M.t)) * (range.im[1] - range.im[0]);
    onMove(re, im);
  };
  const keys = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };
  const main = poles.reduce((a, b) => (b[1] > a[1] ? b : a), poles[0]);
  return (
    <svg ref={svg} className="cx-chart" viewBox={`0 0 ${W} ${H}`} role={onMove ? "group" : "img"} aria-label="Map of the poles: left is calm, right is unstable">
      <rect className="cx-bad" x={x(0)} y={M.t} width={W - M.r - x(0)} height={H - M.t - M.b} />
      <line className="cx-grid" x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} />
      <line className="cx-edge" x1={x(0)} x2={x(0)} y1={M.t} y2={H - M.b} />
      <text className="cx-axis" x={M.l} y={H - 12}>← dies away faster</text>
      <text className="cx-axis" transform={`translate(${M.l - 14} ${y(0) - 24}) rotate(-90)`}>swings faster →</text>
      {(trails || []).map((t, i) => <path key={i} className="cx-trail" d={path(t.filter((p) => p[0] > range.re[0] && Math.abs(p[1]) < range.im[1]).map((p) => [x(p[0]), y(p[1])]))} />)}
      <text className="cx-zone" x={x(0) - 10} y={M.t + 16} textAnchor="end">stable</text>
      <text className="cx-zone is-bad" x={x(0) + 10} y={M.t + 16}>unstable</text>
      {poles.map((p, i) => {
        if (p[0] < range.re[0] || p[0] > range.re[1]) return null;
        const grab = onMove && p === main;
        return (
          <g
            key={i}
            className={`cx-pole${p[0] > -0.001 ? " is-bad" : ""}${grab ? " is-grab" : ""}`}
            transform={`translate(${x(p[0])} ${y(p[1])})`}
            {...(grab
              ? {
                  tabIndex: 0,
                  role: "button",
                  "aria-label": `Pole at ${p[0].toFixed(1)}, ${p[1].toFixed(1)}. Drag it or use the arrow keys.`,
                  onPointerDown: (e) => { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); },
                  onPointerMove: (e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e),
                  onKeyDown: (e) => {
                    const d = keys[e.key];
                    if (!d) return;
                    e.preventDefault();
                    onMove(p[0] + d[0], p[1] + d[1]);
                  },
                }
              : {})}
          >
            {grab ? <circle className="cx-halo" r="17" /> : null}
            <path d="M-6 -6L6 6M6 -6L-6 6" />
          </g>
        );
      })}
    </svg>
  );
}

/** Gain and phase, with the room left drawn as one bar. */
export function MarginChart({ curve, ghost = null, margin, tone }) {
  const from = Math.log10(curve[0].w);
  const to = Math.log10(curve.at(-1).w);
  const x = scale(from, to, M.l, W - M.r);
  const g = scale(-60, 40, 146, M.t);
  const p = scale(-280, -80, H - M.b, 176);
  const draw = (c, key, f, lo, hi) => path(c.map((q) => [x(Math.log10(q.w)), f(Math.max(lo, Math.min(hi, q[key])))]));
  const wx = margin.wg ? x(Math.log10(margin.wg)) : null;
  return (
    <svg className="cx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Loop gain and phase against frequency">
      <text className="cx-panel" x={M.l - 8} y={M.t + 12} textAnchor="end">gain</text>
      <text className="cx-panel" x={M.l - 8} y={188} textAnchor="end">phase</text>
      <line className="cx-target" x1={M.l} x2={W - M.r} y1={g(0)} y2={g(0)} />
      <text className="cx-tick" x={M.l - 8} y={g(0) + 4} textAnchor="end">×1</text>
      <line className="cx-edge" x1={M.l} x2={W - M.r} y1={p(-180)} y2={p(-180)} />
      <text className="cx-tick" x={M.l - 8} y={p(-180) + 4} textAnchor="end">−180°</text>
      <rect className="cx-bad" x={M.l} y={p(-180)} width={W - M.l - M.r} height={H - M.b - p(-180)} />
      {ghost ? <><path className="cx-ghost" d={draw(ghost, "db", g, -60, 40)} /><path className="cx-ghost" d={draw(ghost, "phase", p, -280, -80)} /></> : null}
      <path className={`cx-line is-${tone}`} d={draw(curve, "db", g, -60, 40)} />
      <path className={`cx-line is-${tone}`} d={draw(curve, "phase", p, -280, -80)} />
      {wx ? (
        <>
          <line className="cx-mark" x1={wx} x2={wx} y1={g(0)} y2={p(Math.max(-280, -180 + margin.pm))} />
          <line className={`cx-room is-${tone}`} x1={wx} x2={wx} y1={p(-180)} y2={p(Math.max(-280, Math.min(-80, -180 + margin.pm)))} />
          <text className="cx-note is-strong" x={wx + 9} y={p(-180 + margin.pm / 2) + 4}>{Math.round(margin.pm)}° to spare</text>
        </>
      ) : null}
      <text className="cx-axis" x={W - M.r} y={H - 12} textAnchor="end">frequency (rad/s, log scale) →</text>
    </svg>
  );
}
