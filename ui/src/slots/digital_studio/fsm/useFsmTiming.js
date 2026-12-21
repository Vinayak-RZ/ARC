import { useEffect, useRef, useState } from "react";
import { fsmTiming } from "../seq/seqApi.js";

export const FSM_TIMING_DEFAULT = {
  f_clk_mhz: 100,
  ff: { tcq_ns: 1, tsu_ns: 0.8, th_ns: 0.4 },
  gates: { not_ns: 0.5, and_ns: 1.2, or_ns: 1.2 },
};

/** Slack of each next-state / Mealy output equation at the chosen clock. Cached per request, debounced. */
export function useFsmTiming({ sessionId, revision, encoding, params, enabled }) {
  const cache = useRef(new Map());
  const last = useRef(null);
  const [, bump] = useState(0);
  const [error, setError] = useState("");
  const key = `${sessionId}|${revision}|${encoding}|${JSON.stringify(params)}`;
  useEffect(() => {
    if (!enabled || !sessionId || cache.current.has(key)) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      fsmTiming(sessionId, { encoding, ...params })
        .then((d) => {
          if (!live) return;
          setError("");
          cache.current.set(key, d);
          if (cache.current.size > 60) cache.current.delete(cache.current.keys().next().value);
          bump((n) => n + 1);
        })
        .catch((e) => live && setError(e.message || String(e)));
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, enabled, sessionId, encoding, params]);
  const hit = cache.current.get(key) || null;
  if (hit) last.current = hit;
  return { data: hit || last.current, loading: !hit, error: hit ? "" : error };
}
