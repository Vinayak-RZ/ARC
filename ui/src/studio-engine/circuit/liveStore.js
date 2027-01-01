import { useEffect } from "react";
import { create } from "zustand";
import { later, travelled, valueAt, within } from "./live.js";

const calm = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * The frame on screen. Parts and wires read it themselves, so the drawing is not laid out again on every frame.
 * bench   the Circuit Studio is open, so parts are drawn alive
 * answer  from live.js, or null when nothing has been computed for the circuit on screen
 * held    the answer shown belongs to the circuit as it was a moment ago, so everything stands still
 * t       milliseconds into the run; a steady run counts on past its end
 * touched { id, x, y } of the wire being read
 */
export const useLive = create(() => ({ bench: false, answer: null, held: false, broken: false, t: 0, playing: false, touched: null }));

/** Show another answer. A steady circuit carries on from steady, and a paused one keeps its place. */
export function showAnswer(answer, held, broken) {
  const s = useLive.getState();
  const next = { held, broken };
  if (answer !== s.answer) {
    next.answer = answer;
    const place = s.answer ? Math.min(1, s.t / s.answer.end) : 0.3;
    if (answer) next.t = !s.playing ? place * answer.end : answer.steady && s.answer && s.t > s.answer.end ? answer.end : 0;
  }
  useLive.setState(next);
}

/** Opens the bench, and moves its time on while it plays. */
export function useLiveClock(on) {
  const going = useLive((s) => s.playing && Boolean(s.answer) && !s.held && !s.broken);
  useEffect(() => {
    if (!on) return undefined;
    useLive.setState({ bench: true, playing: !calm() });
    return () => useLive.setState({ bench: false, answer: null, held: false, broken: false, t: 0, playing: false, touched: null });
  }, [on]);
  useEffect(() => {
    if (!going) return undefined;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const wall = (now - last) / 1000;
      if (wall >= 0.03) {
        last = now;
        useLive.setState((s) => (s.answer ? { t: later(s.answer, s.t, Math.min(0.1, wall)) } : {}));
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [going]);
}

const round = (v) => (v === null ? null : Math.round(v * 10) / 10);

/** For a wire or part: the offset of its dots, or null when there are none to draw. */
export const useDots = (group, id) =>
  useLive((s) => (s.answer && !s.held && !s.broken ? round(travelled(s.answer, s.answer[group][id], s.t)) : null));

/** A curve picked from the answer, now. */
export const nowOf = (s, y) => (s.answer && y ? valueAt(s.answer, y, within(s.answer, s.t)) : null);

/** Reading a wire: what the drawing listens to. The reading sits where the wire was touched, or at its middle. */
function touch(id, el, point) {
  const canvas = el.closest(".studio-circuit-canvas").getBoundingClientRect();
  const box = el.getBoundingClientRect();
  const [x, y] = point || [box.left + box.width / 2, box.top + box.height / 2];
  useLive.setState({ touched: { id, x: Math.min(canvas.width - 80, Math.max(60, x - canvas.left)), y: Math.max(44, y - canvas.top) } });
}
const letGo = () => useLive.setState({ touched: null });
const point = (e, edge) => touch(edge.id, e.currentTarget, [e.clientX, e.clientY]);
export const WIRE_MOUSE = { onEdgeMouseEnter: point, onEdgeMouseMove: point, onEdgeClick: point, onEdgeMouseLeave: letGo, onPaneClick: letGo };
export const WIRE_KEYS = {
  onFocus(e) {
    const wire = e.target.closest?.(".react-flow__edge");
    if (wire) touch(wire.dataset.id, wire);
  },
  onBlur: letGo,
};
