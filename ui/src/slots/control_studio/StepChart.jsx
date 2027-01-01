import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { HelpButton } from "../../components/HelpButton.jsx";
import { HELP } from "./help.js";

const WINDOWS = [
  { id: 10, label: "10 s" },
  { id: 30, label: "30 s" },
  { id: 100, label: "100 s" },
  { id: "auto", label: "Auto" },
];

function fmt(v, d = 2) {
  if (v == null || Number.isNaN(v)) return "—";
  return Number(v).toFixed(d);
}

function fmtTime(v) {
  if (v == null || Number.isNaN(v)) return "—";
  return v < 0.1 ? Number(v).toPrecision(2) : Number(v).toFixed(2);
}

export function niceTicks(min, max, n = 5) {
  const step0 = (max - min) / Math.max(n - 1, 1);
  const mag = 10 ** Math.floor(Math.log10(step0 || 1));
  const norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

// Decimal places that show every tick of a nice-tick list without trailing noise.
function tickDecimals(ticks) {
  if (ticks.length < 2) return 1;
  const step = Math.abs(ticks[1] - ticks[0]);
  if (!step) return 1;
  return Math.min(3, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

// 10% to 90% rise time, linearly interpolated between samples. null when the response never gets there.
export function riseTime(t, y, ref) {
  if (!Number.isFinite(ref) || ref <= 0 || !t?.length) return null;
  const lo = 0.1 * ref;
  const hi = 0.9 * ref;
  const cross = (level, from) => {
    for (let i = Math.max(from, 1); i < y.length; i += 1) {
      if (y[i - 1] < level && y[i] >= level) {
        const f = (level - y[i - 1]) / (y[i] - y[i - 1] || 1);
        return { time: t[i - 1] + f * (t[i] - t[i - 1]), idx: i };
      }
    }
    return null;
  };
  const a = cross(lo, 1);
  if (!a) return null;
  const b = cross(hi, a.idx);
  if (!b) return null;
  return b.time - a.time;
}

const CH = 6.1; // estimated glyph width of an 11 px label, for collision checks
const labelRect = (x, y, text, anchor = "start") => {
  const w = String(text).length * CH;
  const left = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
  return { l: left, r: left + w, t: y - 10, b: y + 3 };
};
const clash = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

function Metric({ label, value, className = "", tip }) {
  return (
    <div className={`cs-step-metric ${className}`} title={tip}>
      <span className="cs-step-metric-label">{label}</span>
      <span className="cs-step-metric-value">{value}</span>
    </div>
  );
}

export function StepChart({ data, margins, onWindowChange, windowS, headActions = null, title = "Step response" }) {
  const [cursor, setCursor] = useState(null);
  const plotRef = useRef(null);
  const [size, setSize] = useState({ w: 480, h: 300 });
  const { t, y, setpoint = 1, unit = "", metrics = {} } = data || {};
  const status = metrics.status || (metrics.settled ? "settled" : "not_settled");
  const yLabel = unit ? `Speed (${unit})` : "Output";
  const picked = windowS === "auto" || windowS == null ? null : Number(windowS);
  const win = (Number.isFinite(picked) && picked > 0 ? picked : null) ?? metrics.window_s ?? 10;

  useEffect(() => {
    const el = plotRef.current;
    if (!el) return undefined;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((prev) => {
        const w = Math.floor(r.width) || prev.w;
        const h = Math.floor(r.height) || prev.h;
        return w === prev.w && h === prev.h ? prev : { w, h };
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series = useMemo(() => {
    if (!t?.length || !y?.length) return null;
    const t0 = t[0];
    const t1 = t[t.length - 1];
    let ymin = Math.min(0, ...y);
    let ymax = Math.max(...y, setpoint ?? y[0]);
    if (ymax <= ymin) ymax = ymin + 1;
    // Headroom above the peak; the same relative room below when the response goes negative.
    const top = ymax > 0 ? ymax * 1.15 : ymax + (ymax - ymin) * 0.15;
    if (ymin < 0) ymin -= (top - ymin) * 0.05;
    return { t0, t1, ymin, ymax: top, points: t.map((ti, i) => ({ t: ti, y: y[i] })) };
  }, [t, y, setpoint]);

  const flat = status !== "not_settled";
  const yss = flat ? Number(metrics.final_value) : null;
  const unitSfx = unit ? ` ${unit}` : "";
  const rise = useMemo(
    () => (series ? riseTime(t, y, flat && Number.isFinite(yss) ? yss : setpoint) : null),
    [series, t, y, flat, yss, setpoint],
  );

  if (!series) return <p className="cs-margins-hint">No step data.</p>;

  const w = size.w;
  const h = size.h;
  // Left holds the y tick numbers and the rotated axis title; bottom holds tick numbers and the x title.
  const m = { l: 52, r: 14, t: 12, b: 40 };
  const plotW = Math.max(40, w - m.l - m.r);
  const plotH = Math.max(40, h - m.t - m.b);
  const x = (time) => m.l + ((time - series.t0) / (series.t1 - series.t0 || 1)) * plotW;
  const ypx = (val) => m.t + plotH - ((val - series.ymin) / (series.ymax - series.ymin || 1)) * plotH;
  const path = series.points.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.t).toFixed(1)} ${ypx(p.y).toFixed(1)}`).join(" ");
  const spY = ypx(setpoint);

  // Settling band, settle time and overshoot are measured against the FINAL value y_ss.
  // The setpoint is a separate line; their gap is the steady-state error e_ss.
  const offTarget = flat && metrics.on_target === false;
  const bandLo = flat ? yss - 0.02 * Math.abs(yss) : null;
  const bandHi = flat ? yss + 0.02 * Math.abs(yss) : null;
  const finalText = flat ? `${Number(yss).toPrecision(3)}${unitSfx}` : "—";
  const sse = flat ? Math.abs(Number(metrics.steady_state_error_pct) || 0) : 0;
  const ts = metrics.t_settle_s;
  const settleX = flat && ts != null && ts >= series.t0 && ts <= series.t1 ? x(ts) : null;
  const overshoot = metrics.overshoot_pct;

  // On-plot labels, placed one at a time; each one that would collide with an earlier one is dropped.
  const placed = [];
  const setLabel = { x: w - m.r - 2, y: spY - 6, text: "Setpoint", anchor: "end" };
  if (setpoint != null) placed.push(labelRect(setLabel.x, setLabel.y, setLabel.text, "end"));
  let settleLabel = null;
  if (settleX != null) {
    const right = settleX < w - m.r - 56;
    settleLabel = {
      x: settleX + (right ? 4 : -4),
      y: m.t + plotH - 6,
      text: `${fmtTime(ts)} s`,
      anchor: right ? "start" : "end",
    };
    placed.push(labelRect(settleLabel.x, settleLabel.y, settleLabel.text, settleLabel.anchor));
  }
  let peak = null;
  if (flat && overshoot > 0.5 && metrics.peak_t_s != null && metrics.peak_value != null) {
    const px = x(metrics.peak_t_s);
    const py = ypx(metrics.peak_value);
    const text = `+${fmt(overshoot, overshoot < 10 ? 1 : 0)}%`;
    // Centred above the peak, nudged to start/end alignment when it would cross a plot edge.
    const half = (text.length * CH) / 2;
    const anchor = px - half < m.l + 2 ? "start" : px + half > w - m.r ? "end" : "middle";
    const lx = anchor === "start" ? Math.max(px - 4, m.l + 2) : anchor === "end" ? px + 4 : px;
    const rect = labelRect(lx, py - 9, text, anchor);
    const fits = rect.t >= m.t - 2;
    peak = { px, py, lx, anchor, text, show: fits && !placed.some((p) => clash(rect, p)) };
    if (peak.show) placed.push(rect);
  }

  const xTicks = niceTicks(series.t0, series.t1, 6);
  const yTicks = niceTicks(series.ymin, series.ymax, 5);
  const xd = tickDecimals(xTicks);
  const yd = tickDecimals(yTicks);
  const aria = metrics.aria_summary || `Step response to ${fmt(setpoint)} ${unit}`.trim();

  const tipW = 96;
  const tipLeft = cursor && x(cursor.t) + 10 + tipW > w - m.r ? x(cursor.t) - 10 - tipW : cursor ? x(cursor.t) + 10 : 0;

  return (
    <div className="studio-step-chart">
      <div className="studio-step-chart-head studio-step-chart-head-unified">
        {title ? (
          <div className="cs-help-row">
            <h4 className="cs-card-title">{title}</h4>
            <HelpButton topic={HELP.step} label="What does this mean?" testId="help-step" />
          </div>
        ) : (
          <span />
        )}
        <div className="studio-step-chart-head-right">
          <div className="studio-window-segment" role="group" aria-label="Simulation window">
            {WINDOWS.map((wopt) => (
              <button
                key={wopt.id}
                type="button"
                className={windowS === wopt.id ? "is-active" : ""}
                onClick={() => onWindowChange?.(wopt.id)}
              >
                {wopt.label}
              </button>
            ))}
          </div>
          {headActions}
        </div>
      </div>
      <div className="cs-step-metrics" aria-label="Step response metrics">
        <Metric label="Rise time" value={rise != null ? `${fmtTime(rise)} s` : "—"} tip="Time from 10% to 90% of the final value" />
        {status === "not_settled" ? (
          <Metric
            label="Settling time (2%)"
            className="is-warn"
            value={
              <span className="studio-unsettled-pill" role="status">
                <AlertTriangle size={12} strokeWidth={2} aria-hidden />
                Not settled in {fmt(metrics.window_s || win, 0)} s
              </span>
            }
            tip="The response stays outside the ±2% band around its final value for the whole window"
          />
        ) : (
          <Metric
            label="Settling time (2%)"
            value={ts != null ? `${fmtTime(ts)} s` : "—"}
            tip="Time after which the response stays within ±2% of its final value (the shaded band)"
          />
        )}
        <Metric label="Overshoot" value={overshoot != null ? `${fmt(overshoot, overshoot < 10 ? 1 : 0)}%` : "—"} tip="Peak above the final value" />
        <Metric label="Final value" value={finalText} />
        {flat && sse >= 0.05 ? (
          <Metric
            label="Steady-state error"
            className="studio-step-sse"
            value={`${fmt(metrics.steady_state_error_pct, 1)}%`}
            tip={`Final value is ${fmt(metrics.steady_state_error_pct, 1)}% ${metrics.direction || "below"} the setpoint`}
          />
        ) : null}
      </div>
      <div className="studio-step-plot" ref={plotRef}>
        <svg
          className="studio-step-svg"
          viewBox={`0 0 ${w} ${h}`}
          width={w}
          height={h}
          role="img"
          aria-label={aria}
          onMouseLeave={() => setCursor(null)}
          onMouseMove={(ev) => {
            const rect = ev.currentTarget.getBoundingClientRect();
            const px = ev.clientX - rect.left;
            if (px < m.l || px > w - m.r) {
              setCursor(null);
              return;
            }
            const ti = series.t0 + ((px - m.l) / plotW) * (series.t1 - series.t0);
            let idx = 0;
            for (let i = 0; i < series.points.length; i += 1) {
              if (series.points[i].t <= ti) idx = i;
            }
            setCursor(series.points[idx]);
          }}
        >
          {yTicks.map((yv) => (
            <line key={yv} x1={m.l} x2={w - m.r} y1={ypx(yv)} y2={ypx(yv)} className="studio-step-grid" />
          ))}
          {flat ? (
            <rect x={m.l} y={ypx(bandHi)} width={plotW} height={Math.max(1, ypx(bandLo) - ypx(bandHi))} className="studio-step-band">
              <title>±2% of the final value</title>
            </rect>
          ) : null}
          {setpoint != null ? (
            <>
              <line x1={m.l} x2={w - m.r} y1={spY} y2={spY} className="studio-step-setpoint" strokeDasharray="4 4" />
              <text x={setLabel.x} y={setLabel.y} className="studio-step-ref-label" textAnchor="end">
                {setLabel.text}
              </text>
            </>
          ) : null}
          {offTarget ? <line x1={m.l} x2={w - m.r} y1={ypx(yss)} y2={ypx(yss)} className="studio-step-final" /> : null}
          {settleX != null ? (
            <>
              <line x1={settleX} x2={settleX} y1={m.t} y2={m.t + plotH} className="studio-step-settle" />
              <text x={settleLabel.x} y={settleLabel.y} className="studio-step-settle-label" textAnchor={settleLabel.anchor}>
                {settleLabel.text}
              </text>
            </>
          ) : null}
          <path d={path} className="studio-step-line" fill="none" />
          {peak ? (
            <>
              <circle cx={peak.px} cy={peak.py} r={3.5} className="studio-step-peak" />
              {peak.show ? (
                <text x={peak.lx} y={peak.py - 9} className="studio-step-peak-label" textAnchor={peak.anchor}>
                  {peak.text}
                </text>
              ) : null}
            </>
          ) : null}
          {xTicks.map((tv) => (
            <text key={tv} x={x(tv)} y={m.t + plotH + 16} className="studio-step-tick" textAnchor="middle">
              {fmt(tv, xd)}
            </text>
          ))}
          {yTicks.map((yv) => (
            <text key={yv} x={m.l - 8} y={ypx(yv) + 4} className="studio-step-tick" textAnchor="end">
              {fmt(yv, yd)}
            </text>
          ))}
          <text x={m.l + plotW / 2} y={h - 8} className="studio-step-axis" textAnchor="middle">
            Time (s)
          </text>
          <text
            x={12}
            y={m.t + plotH / 2}
            className="studio-step-axis"
            transform={`rotate(-90 12 ${m.t + plotH / 2})`}
            textAnchor="middle"
          >
            {yLabel}
          </text>
          {cursor ? (
            <g className="studio-step-hover" pointerEvents="none">
              <line x1={x(cursor.t)} x2={x(cursor.t)} y1={m.t} y2={m.t + plotH} className="studio-step-cursor" />
              <circle cx={x(cursor.t)} cy={ypx(cursor.y)} r={3.5} className="studio-step-cursor-dot" />
              <rect x={tipLeft} y={m.t + 4} width={tipW} height={22} rx={6} className="studio-step-tip" />
              <text x={tipLeft + 8} y={m.t + 19} className="studio-step-readout">
                t {fmt(cursor.t)} s · {fmt(cursor.y, 3)}
              </text>
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
}
