import { useCallback, useEffect, useRef, useState } from "react";

const SLOWER = 2.5; // the real swing lasts about a second, too quick to follow

/**
 * Plays a list of [seconds, value] points and returns { point, play }. point is null when nothing is playing.
 * It plays shortly after `key` changes, but not when the step opens, and not for people who asked for less motion.
 */
export function usePlay(points, key) {
  const [t, setT] = useState(null);
  const frame = useRef(0);
  const seen = useRef(key);
  const latest = useRef(points);
  latest.current = points;
  const stop = useCallback(() => { cancelAnimationFrame(frame.current); setT(null); }, []);
  const play = useCallback(() => {
    cancelAnimationFrame(frame.current);
    let from = null;
    const tick = (now) => {
      from ??= now;
      const at = (now - from) / 1000 / SLOWER;
      if (at > latest.current.at(-1)[0]) { setT(null); return; }
      setT(at);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, []);
  useEffect(() => {
    if (seen.current === key) return undefined;
    seen.current = key;
    stop();
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const id = setTimeout(play, 500);
    return () => clearTimeout(id);
  }, [key, play, stop]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const i = t == null ? -1 : points.findIndex((p) => p[0] >= t);
  return { point: i < 0 ? null : points[i], play };
}
