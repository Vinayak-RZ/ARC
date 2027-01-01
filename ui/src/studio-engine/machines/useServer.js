import { useEffect, useState } from "react";

/**
 * Arc's checked numbers for a steady state: { key: { value, status, reason? } }, or null while there are none.
 * `body` is what the `machine` model is asked, or null when nothing has settled. Nothing is saved on the server.
 */
export function useServer(body) {
  const [answer, setAnswer] = useState(null);
  const [online, setOnline] = useState(true);
  const key = body ? JSON.stringify({ ...body, skip_svg: true }) : "";
  useEffect(() => {
    if (!key) return undefined;
    const stop = new AbortController();
    let again = 0;
    const ask = async () => {
      try {
        const r = await fetch("/api/syllabus/machine", { method: "POST", headers: { "Content-Type": "application/json" }, body: key, signal: stop.signal });
        const out = await r.json();
        setOnline(true);
        setAnswer({ key, values: out.values || {} });
      } catch (e) {
        if (e.name !== "AbortError") { setOnline(false); again = setTimeout(ask, 2000); }
      }
    };
    again = setTimeout(ask, 120);
    return () => { clearTimeout(again); stop.abort(); };
  }, [key]);
  return { values: key && answer?.key === key ? answer.values : null, online };
}

/** What to print for one number and its mark: the server's once it has answered, the page's own until then. */
export const reader = ({ values, online }, settled) => (key, value) => values?.[key] ?? { value, status: !settled ? "changing" : online && !values ? "checking" : "unchecked" };
