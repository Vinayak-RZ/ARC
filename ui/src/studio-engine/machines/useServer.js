import { useEffect, useState } from "react";
import { ask } from "./ask.js";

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
    let wanted = true, pause = 500;
    const check = () => ask("/api/syllabus/machine", { method: "POST", headers: { "Content-Type": "application/json" }, body: key }).then(
      (out) => { if (wanted) { setOnline(true); setAnswer({ key, values: out.values || {} }); } },
      (e) => {
        if (!wanted) return;
        if (e.refused) { setAnswer({ key, values: {} }); return; }
        setOnline(false);
        id = setTimeout(check, pause);
        pause = Math.min(8000, pause * 2);
      },
    );
    let id = setTimeout(check, 120);
    return () => { wanted = false; clearTimeout(id); };
  }, [key]);
  return { values: key && answer?.key === key ? answer.values : null, online };
}

/** What to print for one number and its mark: the server's once it has answered, the page's own until then. */
export const reader = ({ values, online }, settled) => (key, value) => values?.[key] ?? { value, status: !settled ? "changing" : online && !values ? "checking" : "unchecked" };
