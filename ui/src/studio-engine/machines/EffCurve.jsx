import { useEffect, useMemo, useRef } from "react";
import { MOST, START, at, share } from "./transformer.js";
import { useSize } from "./kit.jsx";
import { fix, trim } from "./numbers.js";

/** How much of what goes in comes out, at every load. Drag the point to change the load. */
export function EffCurve({ t, onLoad }) {
  const box = useRef(null), grip = useRef(null);
  const [w, height] = useSize(box);
  const h = height - 28, x = share(t), wide = Math.max(MOST, x), here = at(t);
  const peak = Math.min(wide, here.best), best = at(t, peak), low = Math.max(0, Math.floor((100 - 4 * (100 - Math.max(best.efficiency, at(START, at(START).best).efficiency))) / 5) * 5);
  const gx = (q) => (q / wide) * w, gy = (n) => h - ((Math.max(low, n) - low) / (100 - low)) * (h - 20);
  const same = ["kva", "v_hv", "oc_p", "sc_p", "sc_i", "pf"].every((k) => t[k] === START[k]);
  const paths = useMemo(() => {
    if (w < 1) return null;
    const line = (q) => { let d = ""; for (let i = 1; i <= 240; i += 1) { const s = (i / 240) * wide, e = at(q, s).efficiency; if (e > low) d += `${d ? "L" : "M"}${gx(s).toFixed(1)} ${gy(e).toFixed(1)}`; } return d; };
    return { main: line(t), ghost: same ? "" : line(START) };
  }, [t, w, h, wide, low, same]);
  useEffect(() => {
    const n = grip.current, stop = (e) => e.preventDefault(); // a finger on the point moves the point, not the page
    n.addEventListener("touchstart", stop, { passive: false });
    return () => n.removeEventListener("touchstart", stop);
  }, []);
  const go = (q) => onLoad(Math.min(wide, Math.max(0, Math.round(q * 100) / 100)));
  const onKeyDown = (e) => {
    const by = { ArrowRight: 0.01, ArrowUp: 0.01, ArrowLeft: -0.01, ArrowDown: -0.01, PageUp: 0.1, PageDown: -0.1 }[e.key], to = by ? x + by : { Home: 0, End: wide }[e.key];
    if (to !== undefined) { e.preventDefault(); go(to); }
  };
  const text = (px, py, words, cls = "halo", anchor = "start") => <text x={px} y={py} className={cls} textAnchor={anchor}>{words}</text>;
  const px = gx(x), py = gy(here.efficiency), bx = gx(peak), side = bx > w - 120 ? "end" : bx < 110 ? "start" : "middle";
  return (
    <div className="mx-curve">
      <svg ref={box} role="group" aria-label="Efficiency at every load">
        {paths ? (
          <>
            <path className="hold" d={`M${bx.toFixed(1)} 20H${w}V${h}H${bx.toFixed(1)}Z`} />
            <path className="ghost" d={paths.ghost} /><path className="main" d={paths.main} />
            <path className="load" d={`M${bx.toFixed(1)} ${h}V${gy(best.efficiency).toFixed(1)}`} />
            {text(bx, Math.max(14, gy(best.efficiency) - (Math.abs(px - bx) < 90 ? 38 : 16)), `Best, ${fix(best.efficiency, 1)}%`, "halo hi", side)}
            {text(0, h + 23, `${low}% at the bottom`)}{text(w, h + 23, `Load, up to ${fix(wide * 100)}%`, "halo", "end")}
            {bx > 130 ? text(bx / 2, h - 12, "Iron loses more", "", "middle") : null}{w - bx > 140 ? text((bx + w) / 2, h - 12, "Copper loses more", "", "middle") : null}
          </>
        ) : null}
        <g ref={grip} className="mx-grip" role="slider" tabIndex={0} aria-label="Point on the efficiency curve: load" aria-valuemin={0} aria-valuemax={Math.round(wide * 100)} aria-valuenow={Math.round(x * 100)} aria-valuetext={`${fix(x * 100)} percent load, ${trim(here.efficiency)} percent efficiency`}
          transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}
          onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) go(((e.clientX - box.current.getBoundingClientRect().left) / w) * wide); }} onKeyDown={onKeyDown}>
          <circle className="hit" r="40" /><circle className="focus" r="30" /><circle className="knob" r="23" />
        </g>
      </svg>
    </div>
  );
}
