import { useEffect, useRef, useState } from "react";

/**
 * Minimised flip-flop equations for the machine. Answers are cached per (session, revision, encoding)
 * so returning to a section shows its equations at once; a changed diagram dims the old ones until
 * the new ones arrive.
 */
export function useDesign({ sessionId, revision, encoding, enabled }) {
  const cache = useRef(new Map());
  const last = useRef(null);
  const [, bump] = useState(0);
  const [error, setError] = useState("");
  const key = `${sessionId}|${revision}|${encoding}`;
  useEffect(() => {
    if (!enabled || !sessionId || cache.current.has(key)) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      fetch(`/api/digital-studio/sessions/${sessionId}/design`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ encoding }),
      })
        .then((r) => r.json().catch(() => ({ error: "No answer from the design service." })))
        .then((d) => {
          if (!live) return;
          if (d.error || d.detail || d.ok === undefined) {
            setError(String(d.error || d.detail || "Design service unavailable."));
            return;
          }
          setError("");
          cache.current.set(key, d);
          if (cache.current.size > 40) cache.current.delete(cache.current.keys().next().value);
          bump((n) => n + 1);
        })
        .catch(() => live && setError("The studio server did not answer."));
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, enabled, sessionId, encoding]);
  const hit = cache.current.get(key) || null;
  if (hit) last.current = hit;
  return { data: hit || last.current, loading: !hit, error: hit ? "" : error };
}
