import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Slow-motion cursor for the counter waveforms. It crawls through each clock edge's settling window
 * (so the ripple cascade is visible) and hurries through the idle time between edges.
 *   edges   rising clock edge times (ns)
 *   window  how long after an edge things are still moving (ns)
 */
export function useSlowMotion({ tEnd, edges, window: win, resetKey }) {
  const [t, setT] = useState(null);
  const [playing, setPlaying] = useState(false);
  const st = useRef({ t: null, target: 0, raf: 0, last: 0 });
  const cfg = useRef({});
  cfg.current = { tEnd, edges, win };

  const stop = useCallback(() => {
    cancelAnimationFrame(st.current.raf);
    st.current.raf = 0;
    setPlaying(false);
  }, []);

  const frame = useCallback(
    (now) => {
      const s = st.current;
      const { edges: es, win: w, tEnd: end } = cfg.current;
      const dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;
      const pos = s.t ?? 0;
      const slow = (es || []).some((e) => pos >= e - 0.4 && pos < e + w);
      const speed = slow ? Math.max(0.8, w / 2.2) : Math.max(8, end / 5);
      let next = pos + speed * dt;
      if (next >= s.target) {
        next = s.target;
        s.t = next;
        setT(next);
        stop();
        return;
      }
      s.t = next;
      setT(next);
      s.raf = requestAnimationFrame(frame);
    },
    [stop],
  );

  const run = useCallback(
    (target, from) => {
      cancelAnimationFrame(st.current.raf);
      if (from != null) st.current.t = from;
      st.current.target = target;
      st.current.last = performance.now();
      setT(st.current.t ?? 0);
      setPlaying(true);
      st.current.raf = requestAnimationFrame(frame);
    },
    [frame],
  );

  const play = useCallback(() => {
    const { tEnd: end } = cfg.current;
    if (!end) return;
    const cur = st.current.t;
    run(end, cur == null || cur >= end - 1e-6 ? 0 : cur);
  }, [run]);

  const pause = stop;

  const step = useCallback(() => {
    const { edges: es, win: w, tEnd: end } = cfg.current;
    const cur = st.current.t ?? -1;
    const next = (es || []).find((e) => e > cur + w * 0.5 || (e > cur + 1e-6 && cur < e - 0.4 - 1e-6));
    if (next == null) {
      stop();
      return;
    }
    run(Math.min(end, next + w), Math.max(cur, next - 0.4));
  }, [run, stop]);

  const reset = useCallback(() => {
    stop();
    st.current.t = null;
    setT(null);
  }, [stop]);

  useEffect(() => {
    reset();
  }, [resetKey, reset]);
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);

  return { t, playing, play, pause, step, reset };
}
