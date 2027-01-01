import { useEffect, useLayoutEffect, useRef } from "react";
import { GROUND, THINGS, TRAVEL, createFigure, hookAt } from "./figure.js";

const LABEL = "Induction motor with its front cover off. A yellow and pale field turns, the rotor follows a little slower, and a drum on its shaft winds a rope with a load on it. Five things to hang stand beside it.";
const TAP = 6; // pixels: less than this is a tap, more is a drag

/**
 * The motor and what you do to it with your hands: tap or drag a thing to the hook, pull what hangs there down, tap it to cut it loose.
 * Another motor that lifts the same things brings its own `create` and `label`.
 * `view` is what figure.load() shows, plus { on, lamp, metal, out, max, load, words }. `figure` gets the drawing, for the clock to turn.
 */
export function MotorFigure({ figure, view, calm, onHang, onPull, onPulled, onCut, create = createFigure, label = LABEL }) {
  const ref = useRef(null);
  const now = useRef({});
  now.current = { view, calm, onHang, onPull, onPulled, onCut };
  const draw = useRef(() => {});

  useLayoutEffect(() => {
    const svg = ref.current, fig = create(svg), drop = new AbortController();
    const on = (n, type, fn, more) => n.addEventListener(type, fn, { signal: drop.signal, ...more });
    let air = null, taking = false, flight = 0, cutOnce = false, touched = false;
    figure.current = fig;
    draw.current = () => {
      const { view: v } = now.current;
      fig.load({ ...v, thing: taking ? null : v.thing, air, hint: cutOnce ? "" : touched ? "Tap to cut loose" : "Pull me down" });
      for (const [k, t] of Object.entries({ valuenow: v.load, valuemax: v.max, valuetext: v.words })) fig.parts.hanging.setAttribute(`aria-${k}`, t);
    };
    fig.fit();
    const resize = new ResizeObserver(() => { fig.fit(); draw.current(); });
    resize.observe(svg);

    const fly = (id, from, to, ms, falling, done) => {
      const mine = ++flight, start = performance.now();
      const arrive = () => { air = null; taking = false; done?.(); requestAnimationFrame(draw.current); };
      if (now.current.calm) return arrive();
      const go = (t) => {
        if (mine !== flight) return;
        const u = Math.min(1, Math.max(0, t - start) / ms), e = falling ? u * u : u * (2 - u);
        if (u >= 1) return arrive();
        air = { id, x: from[0] + (to[0] - from[0]) * (falling ? 0 : e), y: from[1] + (to[1] - from[1]) * e };
        draw.current();
        requestAnimationFrame(go);
      };
      go(start);
    };
    const home = (t) => [t.x, GROUND];
    const hang = (t, from) => {
      touched = taking = true;
      fig.parts.hanging.focus({ preventScroll: true }); // the thing leaves the shelf, so the keyboard goes with it
      fly(t.id, from || home(t), hookAt(t.n / now.current.view.max), 260, false, () => now.current.onHang(t.id, t.n));
    };
    const cut = () => {
      const { view: v } = now.current, t = THINGS.find((q) => q.id === v.thing);
      if (!t && v.load < 1) return;
      const [x, y] = hookAt(v.share);
      cutOnce = true;
      now.current.onCut();
      if (t) fly(t.id, [x, y + (GROUND - y) * v.sunk], [x, GROUND], 260, true, () => fly(t.id, [x, GROUND], home(t), 420, false));
    };

    for (const t of fig.things) {
      let from = null;
      // No preventDefault on touch: a finger that moves up or down here scrolls the page, and the browser cancels the drag.
      on(t.node, "pointerdown", (e) => { if (e.button || air) return; from = { x: e.clientX, y: e.clientY, far: 0 }; t.node.setPointerCapture(e.pointerId); });
      on(t.node, "pointermove", (e) => {
        if (!from) return;
        const dx = e.clientX - from.x, dy = e.clientY - from.y;
        from.far = Math.max(from.far, Math.hypot(dx, dy));
        if (from.far > TAP) { air = { id: t.id, x: t.x + dx * fig.unit(), y: Math.min(GROUND, GROUND + dy * fig.unit()) }; draw.current(); }
      });
      const end = (e) => {
        if (!from) return;
        const { far } = from, here = air;
        from = null;
        if (e.type === "pointercancel") { if (here) fly(t.id, [here.x, here.y], home(t), 300, false); return; }
        if (far <= TAP) hang(t);
        else if (here && here.x < 235) hang(t, [here.x, here.y]);
        else if (here) fly(t.id, [here.x, here.y], home(t), 300, false);
      };
      on(t.node, "pointerup", end);
      on(t.node, "pointercancel", end);
      on(t.node, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hang(t); } });
    }

    const load = fig.parts.hanging;
    let from = null;
    on(load, "touchstart", (e) => e.preventDefault(), { passive: false }); // pulling down is the whole point here, so it must not scroll
    on(load, "pointerdown", (e) => { if (e.button) return; e.preventDefault(); load.focus({ preventScroll: true }); const { view: v } = now.current; from = { y: e.clientY, load: v.load, max: v.max, far: 0 }; load.setPointerCapture(e.pointerId); load.classList.add("is-held"); });
    on(load, "pointermove", (e) => {
      if (!from) return;
      const dy = e.clientY - from.y;
      from.far = Math.max(from.far, Math.abs(dy));
      if (from.far <= TAP) return;
      touched = true;
      now.current.onPull(Math.round(from.load + (dy / Math.max(130, TRAVEL / fig.unit())) * from.max));
    });
    on(load, "lostpointercapture", () => { const tap = from && from.far <= TAP; from = null; load.classList.remove("is-held"); if (tap) cut(); else now.current.onPulled(); });
    on(load, "keydown", (e) => {
      const { view: v } = now.current;
      const step = { ArrowDown: 2, ArrowRight: 2, ArrowUp: -2, ArrowLeft: -2, PageDown: 20, PageUp: -20 }[e.key];
      const to = step ? v.load + step : { Home: 0, End: v.max }[e.key];
      if (to !== undefined) { e.preventDefault(); touched = true; now.current.onPull(to); }
      if (["Enter", " ", "Delete"].includes(e.key)) { e.preventDefault(); cut(); }
    });
    return () => { drop.abort(); resize.disconnect(); flight += 1; figure.current = null; svg.replaceChildren(); };
  }, [figure, create]);

  // Runs after every render, which is once a picture while the speed changes.
  useLayoutEffect(() => {
    figure.current.supply(view.on, view.lamp);
    draw.current();
  });
  useEffect(() => { figure.current.rotor(view.metal, 0); }, [figure, view.metal, view.swapping]);

  return <svg ref={ref} className="mx-fig" role="group" preserveAspectRatio="xMidYMin meet" aria-label={label} />;
}
