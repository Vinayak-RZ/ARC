import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { START, join, overlay } from "./motor.js";

const BASE = "/api/machines-studio";
const PAUSE_MS = 350; // a drag is sent when it pauses this long
const POLL_MS = 1000;
const PATIENCE_MS = 9000; // then Arc counts as not answering
const NAMES = { v_line_v: "voltage", f_hz: "supply frequency", f_rated_hz: "rated frequency", poles: "poles", r1_ohm: "stator resistance", x1_ohm: "stator leakage", r2_ohm: "rotor resistance", x2_ohm: "rotor leakage", xm_ohm: "magnetising reactance", load_nm: "load", v_follows_f: "voltage rule", slip: "speed", speed_rpm: "speed" };

const settings = (doc) => ({ ...doc.motor, load_nm: doc.load_nm, v_follows_f: doc.v_follows_f, slip: doc.slip, speed_rpm: doc.speed_rpm });
/** `session` in the address picks a saved motor other than the shared one. Read it once: on the way to another page the address changes before the last edit is sent. */
export const sessionName = () => new URLSearchParams(window.location.search).get("session") || "";

async function call(name, path, body, method = "POST") {
  const url = `${BASE}/${path}${name ? `${path.includes("?") ? "&" : "?"}session=${encodeURIComponent(name)}` : ""}`;
  const stop = new AbortController();
  // Two timers: after a freeze or a sleep both are late, and the reply that came meanwhile still gets a second to be read.
  let timer = setTimeout(() => { timer = setTimeout(() => stop.abort(), 1000); }, PATIENCE_MS);
  try {
    const r = await fetch(url, { signal: stop.signal, ...(body === undefined ? {} : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }) });
    const out = await r.json();
    if (!r.ok) throw Object.assign(new Error(out.error || "Arc could not use this value."), { refused: true });
    return out;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The motor this page shares with agents (see src/electrical_engineer/machines_studio), by the name `sessionName` gave at the start. An edit shows at once and is
 * sent after a pause. Requests go one after the other, so an undo can never overtake the edit before it.
 * `onOutside` hears about a change that did not come from this page.
 */
export function useSession(name, onOutside) {
  const [, redraw] = useReducer((n) => n + 1, 0);
  const [online, setOnline] = useState(true);
  const [notice, setNotice] = useState("");
  const s = useRef({ server: null, waiting: null, sending: null, timer: 0, busy: 0, chain: Promise.resolve() }).current;
  const heard = useRef(onOutside);
  heard.current = onOutside;

  const queue = useCallback((job) => {
    s.busy += 1;
    s.chain = s.chain.then(job)
      .then(() => setOnline(true), (e) => { if (e.refused) setNotice(e.message); else setOnline(false); })
      .finally(() => { s.busy -= 1; redraw(); });
    return s.chain;
  }, [s]);

  /** Say what an agent changed. `expected` is what this page thought the state was, `by` who changed it. */
  const compare = useCallback((expected, now, by) => {
    const was = settings(expected), is = settings(now);
    const changed = [...new Set(Object.keys(is).filter((k) => is[k] !== was[k]).map((k) => NAMES[k]))];
    if (!changed.length) return;
    if (by === "agent") setNotice(changed.length > 3 ? "Your agent set up another motor." : `Your agent changed the ${changed.join(" and the ")}.`);
    heard.current?.(now, false);
  }, []);

  const flush = useCallback(() => {
    clearTimeout(s.timer);
    s.timer = 0;
    if (!s.waiting) return s.chain;
    return queue(async () => {
      if (!s.waiting) return;
      s.sending = s.waiting;
      s.waiting = null;
      try {
        const before = s.server;
        s.server = await call(name, "state", s.sending, "PUT");
        if (before) compare(overlay(before, s.sending), s.server, s.server.author_before);
      } catch (e) {
        if (!e.refused) s.waiting = join(s.sending, s.waiting || {}); // tried again with the next poll
        throw e;
      } finally {
        s.sending = null;
      }
    });
  }, [compare, name, queue, s]);

  const edit = useCallback((values) => {
    s.waiting = join(s.waiting || {}, values);
    clearTimeout(s.timer);
    s.timer = setTimeout(flush, PAUSE_MS);
    redraw();
  }, [flush, s]);

  /** undo, redo or example. Resolves to the state afterwards, or null when there was nothing to do. */
  const act = useCallback(async (path, body = {}) => {
    flush();
    let after = null;
    await queue(async () => {
      try { after = s.server = await call(name, path, body); } catch (e) { if (!e.refused) throw e; }
    });
    return after;
  }, [flush, name, queue, s]);

  useEffect(() => {
    const pull = () => {
      if (document.hidden || s.busy) return;
      if (s.waiting) { if (!s.timer) flush(); return; }
      queue(async () => {
        const before = s.server;
        const now = await call(name, `state${before ? `?since=${before.revision}` : ""}`);
        if (now.unchanged) return;
        s.server = now;
        if (before) compare(before, now, now.last_author);
        else heard.current?.(now, true);
      });
    };
    pull();
    const id = setInterval(pull, POLL_MS);
    // Leaving: the waiting edit goes out at once. The queue may be busy, and it ends with the page.
    const leave = () => {
      clearTimeout(s.timer);
      s.timer = 0;
      if (s.waiting) call(name, "state", s.waiting, "PUT").catch(() => {});
      s.waiting = null;
    };
    window.addEventListener("pagehide", leave);
    return () => { clearInterval(id); window.removeEventListener("pagehide", leave); leave(); };
  }, [compare, flush, name, queue, s]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(""), 7000);
    return () => clearTimeout(id);
  }, [notice]);

  const { server, waiting, sending } = s;
  const doc = useMemo(() => overlay(overlay(server || START, sending || {}), waiting || {}), [server, sending, waiting]);
  const saved = Boolean(server && !waiting && !sending);
  return { doc, saved, server, online, notice, edit, act };
}

/**
 * Arc's checked numbers for the slip the page shows, or null while there are none. The saved state mostly has them already.
 * It does not when the student holds the shaft by hand, or when the motor stands still under a load it could only carry once running.
 */
export function useChecked({ doc, saved, server }, slip) {
  const [trial, setTrial] = useState(null);
  const point = saved ? server.results.point.values : null;
  const fits = point && slip !== null && Math.abs(point.slip.value - slip) < 1e-6;
  const body = saved && slip !== null && !fits ? JSON.stringify({ ...settings(doc), speed_rpm: null, slip }) : "";
  useEffect(() => {
    if (!body) return undefined;
    let wanted = true, pause = 500;
    const ask = () => call("", "compute", JSON.parse(body)).then(
      (out) => wanted && setTrial({ body, values: out.results.point.values }),
      () => { if (wanted) { id = setTimeout(ask, pause); pause = Math.min(8000, pause * 2); } },
    );
    let id = setTimeout(ask, 150);
    return () => { wanted = false; clearTimeout(id); };
  }, [body]);
  return fits ? point : trial?.body === body && body ? trial.values : null;
}
