import { useEffect, useRef } from "react";
import { RPM, START, free, holds, most, settle } from "./dc.js";
import { useSize } from "./kit.jsx";
import { trim } from "./numbers.js";

const GUTTER = 62;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Speed for every load, a straight line. The knob at its left end is the voltage, the point on it is the load. */
export function DcLine({ m, load, rpm, max, onLoad, onVolts }) {
  const box = useRef(null), held = useRef(null);
  const [w, height] = useSize(box);
  // While a knob is held the scale stays as it was.
  const h = height - 28, top = held.current ?? Math.max(1.5 * free(START), 1.06 * free(m)), wide = Math.max(1, w - GUTTER - 26);
  const gx = (t) => GUTTER + (t / max) * wide, gy = (n) => h - (n / top) * (h - 6);
  const line = (q) => { const end = Math.min(max, most(q)); return `M${gx(0)} ${gy(free(q)).toFixed(1)}L${gx(end).toFixed(1)} ${gy(settle(q, end)).toFixed(1)}${end < max ? `H${gx(max)}` : ""}`; };
  const same = ["v", "ra", "kt"].every((k) => m[k] === START[k]);
  const stop = gx(Math.min(max, most(m))), yf = gy(free(m));

  // A finger on a knob moves the knob, not the page. React's own touch listeners cannot say so.
  useEffect(() => {
    const grips = [...box.current.querySelectorAll(".mx-grip")], keep = (e) => e.preventDefault();
    for (const n of grips) n.addEventListener("touchstart", keep, { passive: false });
    return () => { for (const n of grips) n.removeEventListener("touchstart", keep); };
  }, []);
  const at = (e) => { const r = box.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const volts = (v) => onVolts(clamp(Math.round(v), 1, Math.floor((top / 1.06 / RPM) * m.kt)));
  const pull = (t) => onLoad(clamp(Math.round(t), 0, max));
  const grip = (x, y, drag, key, aria) => (
    <g className="mx-grip" role="slider" tabIndex={0} {...aria} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); held.current = top; e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(at(e)); }} onLostPointerCapture={() => { held.current = null; }}
      onKeyDown={(e) => { const to = key(e.key); if (to) { e.preventDefault(); to(); } }}>
      <circle className="hit" r="34" /><circle className="focus" r="30" /><circle className="knob" r="23" />
      {aria["aria-orientation"] === "vertical" ? <path className="dc-updown" d="M-6 -5L0 -11L6 -5M-6 5L0 11L6 5" /> : null}
    </g>
  );
  const step = (by, ends, go, now) => (k) => {
    const d = { ArrowRight: by, ArrowUp: by, ArrowLeft: -by, ArrowDown: -by, PageUp: 10 * by, PageDown: -10 * by }[k], end = { Home: ends[0], End: ends[1] }[k];
    return d !== undefined ? () => go(now + d) : end !== undefined ? () => go(end) : null;
  };
  const text = (x, y, words, cls = "halo", anchor = "start") => <text x={x} y={y} className={cls} textAnchor={anchor}>{words}</text>;
  const px = gx(Math.min(load, max)), py = gy(Math.min(rpm, top));
  return (
    <div className="mx-curve">
      <svg ref={box} role="group" aria-label="Speed of the motor for every load">
        {w ? (
          <>
            <path className="hold" d={`M${gx(0)} ${h}V${yf.toFixed(1)}L${stop.toFixed(1)} ${gy(settle(m, Math.min(max, most(m)))).toFixed(1)}V${h}Z`} />
            {stop < gx(max) - 1 ? <path className="stall" d={`M${stop.toFixed(1)} 6H${gx(max)}V${h}H${stop.toFixed(1)}Z`} /> : null}
            {same ? null : <path className="ghost" d={line(START)} />}
            <path className="load" d={`M${px.toFixed(1)} ${h}V${py.toFixed(1)}`} />
            <path className="main" d={line(m)} />
            <path className="dc-link" d={`M24 ${yf.toFixed(1)}H${GUTTER}`} />
            {text(0, 14, "Speed ↑")}{text(0, h + 23, "No load")}{text(gx(max), h + 23, `Load, up to ${trim(max)} N·m`, "halo", "end")}
            {text(GUTTER + 2, Math.max(16, yf - 16), `${Math.round(free(m))} turns a minute`)}
            {text(px + (px > w - 140 ? -32 : 32), h - 12, `Load ${trim(load)}`, "halo hi", px > w - 140 ? "end" : "start")}
            {stop < gx(max) - 130 ? text((stop + gx(max)) / 2, 28, "Too heavy to turn", "", "middle") : null}
          </>
        ) : null}
        {grip(24, yf, ([, y]) => volts((((h - y) / (h - 6)) * top / RPM) * m.kt), step(5, [10, 300], volts, m.v), { "aria-label": "Left end of the line: supply voltage", "aria-orientation": "vertical", "aria-valuemin": 1, "aria-valuemax": Math.round(Math.max(330, m.v)), "aria-valuenow": Math.round(m.v), "aria-valuetext": `${trim(m.v)} volts` })}
        {grip(px, py, ([x]) => pull(((x - GUTTER) / wide) * max), step(2, [0, max], pull, load), { "aria-label": "Point on the line: load", "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": Math.round(load), "aria-valuetext": `${trim(load)} newton metres, ${Math.round(rpm)} turns a minute${holds(m, load) ? "" : ", too heavy"}` })}
      </svg>
    </div>
  );
}
