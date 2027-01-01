import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { at, syncRpm, trim } from "./motor.js";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Width and height of an element, kept up to date. */
export function useSize(ref) {
  const [size, setSize] = useState([0, 0]);
  useLayoutEffect(() => {
    const read = () => { const r = ref.current.getBoundingClientRect(); setSize([r.width, r.height]); };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return size;
}

/** How hard it pulls at every speed, with the point where it runs now. Drag the point to hold the shaft at a speed. */
export function Curve({ d, load, rpm, torque, onHold, onLetGo }) {
  const box = useRef(null), grip = useRef(null), held = useRef(null);
  const [w, height] = useSize(box);
  const h = height - 28;
  // An agent may hold it past the field's speed or backwards, where it pulls the other way. Then the picture makes room.
  const left = Math.min(0, rpm), right = Math.max(d.ns, d.homeNs, rpm);
  const top = Math.max(d.loadMax, load) * 1.06, low = Math.min(0, torque * 1.1);
  const gx = (n) => ((n - left) / (right - left)) * w;
  const gy = (t) => h - ((t - low) / (top - low)) * (h - 6);
  const paths = useMemo(() => {
    if (w < 1) return null;
    const line = (c, n0, n1, steps = 200) => Array.from({ length: steps + 1 }, (_, i) => { const n = n0 + ((n1 - n0) * i) / steps; return `${i ? "L" : "M"}${gx(n).toFixed(1)} ${gy(at(c, 1 - n / syncRpm(c)).torque).toFixed(1)}`; }).join("");
    const zero = gy(0).toFixed(1), fill = (a, b) => (b - a > 1 ? `${line(d.c, a, b, 100)}V${zero}H${gx(a).toFixed(1)}Z` : "");
    return { main: line(d.c, left, Math.max(d.ns, rpm)), stall: fill(0, d.peak.rpm), hold: fill(d.peak.rpm, d.ns), ghost: d.same ? "" : line(d.home, 0, d.homeNs) };
  }, [d, w, h, left, right, top, low, rpm > d.ns ? rpm : 0]);

  // A finger on the point moves the point, not the page. React's own touch listeners cannot say so.
  useEffect(() => {
    const n = grip.current, stop = (e) => e.preventDefault();
    n.addEventListener("touchstart", stop, { passive: false });
    return () => n.removeEventListener("touchstart", stop);
  }, []);
  const hold = (n) => { held.current = clamp(Math.round(n / 5) * 5, 0, d.ns); onHold(held.current); };
  const letGo = () => { if (held.current !== null) { onLetGo(held.current); held.current = null; } };
  const onKeyDown = (e) => {
    const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 50, PageDown: -50 }[e.key];
    const to = by ? rpm + by : { Home: 0, End: d.ns }[e.key];
    if (to !== undefined) { e.preventDefault(); hold(to); }
  };

  const xp = gx(d.peak.rpm), xe = gx(d.ns), px = clamp(xp, 78, Math.max(78, w - 92)), ly = gy(load);
  const ghostX = gx(d.basePeak.rpm), apart = ghostX - px, level = Math.abs(gy(d.basePeak.torque) - gy(d.peak.torque)) < 24;
  // Two peaks side by side: the second name moves over, or goes when there is no room for it.
  const beforeX = level && Math.abs(apart) < 92 ? px + Math.sign(apart) * 92 : ghostX, before = !d.same && Math.abs(beforeX - ghostX) < 52;
  const text = (x, y, words, cls = "halo", anchor = "start") => <text key={words} x={x} y={y} className={cls} textAnchor={anchor}>{words}</text>;
  const words = Math.round(rpm), nearAxis = h - gy(torque) < 40; // then the point would sit on a name below the axis
  return (
    <div className="mx-curve">
      <svg ref={box} role="group" aria-label="Pull of the motor at every speed">
        {paths ? (
          <>
            <path className="hold" d={paths.hold} /><path className="stall" d={paths.stall} />
            <path className="ghost" d={paths.ghost} />
            <path className="load" d={`M0 ${ly.toFixed(1)}H${w}`} />
            <path className="main" d={paths.main} />
            {text(nearAxis && gx(rpm) < 60 ? 36 : 0, h + 23, left < 0 ? "Backwards" : "Standing still")}
            {text(nearAxis && Math.abs(gx(rpm) - xe) < 60 ? Math.min(xe, gx(rpm) - 36) : xe, h + 23, xe - gx(0) > w * 0.55 ? `The field's speed, ${Math.round(d.ns)}` : Math.round(d.ns), "halo", "end")}
            {text(px, gy(d.peak.torque) - 16, `Peak, ${trim(d.peak.torque)} N·m`, "halo", "middle")}
            {low === 0 && xp - gx(0) > 150 ? text(Math.min(xp * 0.5, 110), gy(0) - 12, "Cannot stay here", "", "middle") : null}
            {low === 0 && xe - xp > 62 ? text((xp + xe) / 2 - 2, gy(0) - 12, "Holds", "", "middle") : null}
            {px > 190 && ly > 52 ? text(0, 14, "Pull ↑") : null}
            {text(0, ly - 9 < 16 ? ly + 22 : ly - 9, `Load ${trim(load)}`, `halo hi${ly - 14 > gy(d.start) ? " is-in" : ""}`)}
            {!before ? null : text(clamp(beforeX, 50, w - 26), gy(d.basePeak.torque) - 16, "Before", "halo", "middle")}
          </>
        ) : null}
        <g ref={grip} className="mx-grip" role="slider" tabIndex={0} aria-label="Speed on the torque curve" aria-valuemin={Math.round(left)} aria-valuemax={Math.round(right)} aria-valuenow={words} aria-valuetext={`${words} turns a minute, pull ${trim(torque)} newton metres`}
          transform={`translate(${gx(rpm).toFixed(1)} ${gy(torque).toFixed(1)})`}
          onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) hold(left + ((e.clientX - box.current.getBoundingClientRect().left) / w) * (right - left)); }}
          onLostPointerCapture={letGo} onKeyDown={onKeyDown} onKeyUp={letGo} onBlur={letGo}>
          <circle className="hit" r="40" /><circle className="focus" r="30" /><circle className="knob" r="23" />
        </g>
      </svg>
    </div>
  );
}
