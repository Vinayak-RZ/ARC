import { useEffect, useRef } from "react";
import { loadFor, total } from "./generator.js";
import { useSize } from "./kit.jsx";
import { trim } from "./numbers.js";

/** The voltages as arrows: what the coils lose, added to what comes out, is what the magnet makes. Drag the tip of the current. */
export function GenArrows({ g, now, onLoad }) {
  const box = useRef(null), grip = useRef(null), held = useRef(null);
  const [w, h] = useSize(box);
  const load = total(g), k = (w - 70) / (1.1 * Math.max(g.e, now.v)), x0 = 30, y0 = h * 0.58;
  const reach = held.current ?? Math.max(g.e / g.xs / 3, now.amps * 1.15), ki = (h * 0.34) / reach;
  const at = ([re, im], s = k) => [x0 + re * s, y0 - im * s];
  useEffect(() => {
    const n = grip.current, stop = (e) => e.preventDefault(); // a finger on the knob moves the knob, not the page
    n.addEventListener("touchstart", stop, { passive: false });
    return () => n.removeEventListener("touchstart", stop);
  }, []);
  const drag = (e) => {
    const r = box.current.getBoundingClientRect(), step = reach / 120, snap = (v) => Math.round(v / step) * step;
    let re = Math.max(0, snap((e.clientX - r.left - x0) / ki)), im = snap(-(e.clientY - r.top - y0) / ki);
    if (Math.abs(im) < reach * 0.05) im = 0; // easy to put exactly in step
    const far = Math.hypot(re, im) / (reach * 1.5);
    if (far > 1) { re /= far; im /= far; }
    const to = loadFor(g, [re, im]);
    if (to) onLoad(to);
  };
  const onKeyDown = (e) => {
    const d = (g.v / g.xs) * 0.0175 * (e.shiftKey ? 5 : 1); // half an amp on the starting generator
    const by = { ArrowRight: [d, 0], ArrowLeft: [-d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (by) { e.preventDefault(); onLoad({ p: Math.max(0, load.p + by[0]), q: Math.abs(load.q + by[1]) < d / 2 ? 0 : load.q + by[1] }); }
    if (e.key === "Home") { e.preventDefault(); onLoad({ p: 0, q: 0 }); }
  };
  const p = (q) => q.map((n) => n.toFixed(1)).join(" ");
  const arrow = (from, to, size) => { // a head of fixed size at the end of a line
    const a = Math.atan2(to[1] - from[1], to[0] - from[0]), l = Math.hypot(to[0] - from[0], to[1] - from[1]), s = Math.min(size, l * 0.6), c = (t) => [to[0] - s * Math.cos(a + t), to[1] - s * Math.sin(a + t)];
    return `M${p(from)}L${p([to[0] - s * 0.5 * Math.cos(a), to[1] - s * 0.5 * Math.sin(a)])}M${p(c(0.5))}L${p(to)}L${p(c(-0.5))}`;
  };
  const text = (q, words, cls = "halo", anchor = "start") => <text x={q[0]} y={q[1]} className={cls} textAnchor={anchor}>{words}</text>;
  const o = at([0, 0]), v = at([now.v, 0]), e = at(now.e), mid = at([now.v + now.resist[0], now.resist[1]]), i = at(now.i, ki), r = g.e * k, up = Math.asin(Math.min(0.9, (y0 - 6) / r)), down = Math.asin(Math.min(0.9, (h - 34 - y0) / r));
  const words = now.amps < 1e-6 ? "no current" : `${now.wild ? "so much early current that the voltage runs away" : `${trim(now.amps)} amps`}, power factor ${trim(now.pf, 2)}${now.type === "unity" ? "" : now.type === "lag" ? " lagging" : " leading"}`;
  return (
    <div className="mx-curve gen-arrows">
      <svg ref={box} role="group" aria-label="Voltage and current arrows of one phase">
        {w ? (
          <>
            {now.wild ? null : <path className="ghost" d={`M${p([x0 + r * Math.cos(up), y0 - r * Math.sin(up)])}A${r} ${r} 0 0 1 ${p([x0 + r * Math.cos(down), y0 + r * Math.sin(down)])}`} />}
            {now.wild ? null : <><path className="lost" d={`M${p(v)}L${p(mid)}L${p(e)}`} /><path className="main" d={arrow(o, v, 24)} /><path className="load" d={arrow(o, e, 20)} /></>}
            <path className="amps" d={`M${p(o)}L${p(i)}`} />
            {now.wild ? null : text([v[0], v[1] + 30], `${trim(now.v)} V comes out`, "halo", "end")}
            {now.wild ? text([0, 14], "The voltage runs away", "halo hi") : text([e[0] > 200 ? e[0] - 12 : 0, Math.max(14, e[1] - 20)], `The magnet makes ${trim(g.e)} V`, "halo hi", e[0] > 200 ? "end" : "start")}
            {text([0, h - 6], now.type === "lag" ? "The current is behind: it pulls the voltage down" : now.type === "lead" ? `The current is ahead${now.v > g.e ? ": it pushes the voltage up" : ""}` : "The current is in step")}
            {text([i[0] + 32, i[1] + (now.type === "lag" ? 24 : -12)], now.wild ? "" : `${trim(now.amps)} A`)}
          </>
        ) : null}
        <g ref={grip} className="mx-grip" role="slider" tabIndex={0} aria-label="Tip of the current arrow. Left and right change its size in step with the voltage, up and down move it ahead or behind" aria-valuemin={0} aria-valuemax={Math.ceil(Math.max(reach * 1.5, now.amps))} aria-valuenow={Number(now.amps.toFixed(1))} aria-valuetext={words}
          transform={`translate(${p(i)})`}
          onPointerDown={(ev) => { if (ev.button) return; ev.preventDefault(); held.current = reach; ev.currentTarget.focus({ preventScroll: true }); ev.currentTarget.setPointerCapture(ev.pointerId); }}
          onPointerMove={(ev) => { if (ev.currentTarget.hasPointerCapture(ev.pointerId)) drag(ev); }} onLostPointerCapture={() => { held.current = null; }} onKeyDown={onKeyDown}>
          <circle className="hit" r="36" /><circle className="focus" r="30" /><circle className="knob" r="23" />
        </g>
      </svg>
    </div>
  );
}
