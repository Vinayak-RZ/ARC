import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/**
 * Shared Signals Studio state: the same document MCP agents edit (see
 * src/electrical_engineer/signals_studio). The studio polls it about once a second and applies
 * anything an agent changed; a student's own edits are sent back after a short pause, so an
 * animation doesn't send one request per frame. With no backend the studio still works, on its
 * local values alone.
 */
const SharedContext = createContext(null);
const ViewContext = createContext(null);

const POLL_MS = 1000;
const SAVE_MS = 500;

export const ViewProvider = ViewContext.Provider;
const NEVER_DIRTY = () => false;
export const SharedProvider = SharedContext.Provider;

/** Field names the change notice uses, in students' terms. */
const FIELD_LABEL = {
  x: "x(t)",
  h: "h(t)",
  t: "time t",
  mode: "mode",
  x_values: "x[k]",
  h_values: "h[k]",
  x_start: "x start",
  h_start: "h start",
  n: "n",
  wave: "waveform",
  amp: "amplitude",
  T: "period",
  N: "harmonics N",
  show_phase: "phase spectrum",
  signal: "signal",
  modulate: "modulation",
  fc: "carrier",
  roots: "poles and zeros",
  gain: "gain",
  scale: "plane scale",
  side: "ROC side",
  f: "tone frequency",
  B: "bandwidth",
  fs: "sampling rate",
  duty: "duty cycle",
  expr: "formula",
  system: "filter",
  cutoff: "cutoff",
  show_error: "error plot",
  show_power: "power plot",
  compare: "comparison",
  recon: "reconstruction",
  anti_alias: "anti-aliasing filter",
  type: "filter type",
  W: "cutoff W",
  f0: "centre f₀",
  delay: "delay",
  length: "window length",
  taper: "window",
  n0: "first n",
  n1: "last n",
  periodic: "periodic",
  N0: "period N₀",
  omega0: "Ω₀",
};

function describe(entries, viewLabel) {
  const parts = entries.map((e) => {
    if (e.op === "reset") return `reset ${e.view === "all" ? "every view" : viewLabel(e.view)}`;
    if (e.op === "undo" || e.op === "redo") return `${e.op === "undo" ? "undid" : "redid"} a change in ${viewLabel(e.view)}`;
    if (e.op?.startsWith("example:")) return `loaded an example in ${viewLabel(e.view)}`;
    const fields = Object.keys(e.changed || {}).map((k) => FIELD_LABEL[k] || k);
    const bits = [];
    if (fields.length) bits.push(`set ${fields.join(", ")} in ${viewLabel(e.view)}`);
    if (e.opened && !fields.length) bits.push(`opened ${viewLabel(e.opened)}`);
    if (e.running === true) bits.push("started the animation");
    if (e.running === false) bits.push("stopped the animation");
    return bits.join(", ");
  });
  return `Agent ${parts.filter(Boolean).join("; ")}`;
}

/**
 * Owns the shared document for SignalsStudio. Returns the context value plus `notice`, the
 * latest "Agent changed …" sentence (cleared after a few seconds).
 */
export function useSharedStudio({ view, setView, running, setRunning, viewLabel }) {
  const [views, setViews] = useState(null);
  const [remoteRev, setRemoteRev] = useState(0); // bumps when values arrive from elsewhere
  const [notice, setNotice] = useState("");
  const rev = useRef(0);
  const pending = useRef({}); // view -> { field: value } not yet saved
  const timer = useRef(0);
  const online = useRef(false);
  const [revision, setRevision] = useState(0);

  const [history, setHistory] = useState({ undo: 0, redo: 0 });
  const track = useCallback((st) => {
    if (typeof st?.undo === "number") setHistory({ undo: st.undo, redo: st.redo || 0 });
    if (typeof st?.revision === "number" && st.revision > rev.current) {
      rev.current = st.revision;
      setRevision(st.revision);
    }
  }, []);

  // Returns a promise that settles once every pending edit is saved, so undo can wait for them.
  const save = useCallback(() => {
    clearTimeout(timer.current);
    const batch = pending.current;
    pending.current = {};
    return Promise.all(
      Object.entries(batch).map(([v, params]) =>
        fetch("/api/signals/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ view: v, params }),
        })
          .then((r) => r.json())
          .then(track)
          .catch(() => {}),
      ),
    );
  }, [track]);

  const put = useCallback(
    (body) => {
      if (!online.current) return;
      fetch("/api/signals/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then((r) => r.json())
        .then(track)
        .catch(() => {});
    },
    [track],
  );

  // Apply a state document from the server, keeping any edits not yet saved on top.
  const adopt = useCallback((st) => {
    setViews(() => {
      const next = structuredClone(st.views);
      for (const [v, params] of Object.entries(pending.current)) next[v] = { ...next[v], ...params };
      return next;
    });
    rev.current = st.revision;
    setRevision(st.revision);
    setRemoteRev((n) => n + 1);
    if (typeof st.undo === "number") setHistory({ undo: st.undo, redo: st.redo || 0 });
  }, []);

  // First load: take the shared values; the view in the URL (if any) wins and is reported back.
  useEffect(() => {
    let alive = true;
    fetch("/api/signals/state")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((st) => {
        if (!alive || !st?.views) return;
        online.current = true;
        adopt(st);
        if (Object.keys(pending.current).length) timer.current = setTimeout(save, SAVE_MS);
        const fromUrl = new URLSearchParams(window.location.search).get("sv");
        if (!fromUrl && st.view) setView(st.view, { quiet: true });
        else put({ view, show: true });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll for changes made elsewhere (an MCP agent, another tab).
  useEffect(() => {
    let alive = true;
    let busy = false;
    const id = setInterval(() => {
      if (!online.current || busy) return;
      busy = true;
      fetch(`/api/signals/state?since=${rev.current}`)
        .then((r) => r.json())
        .then((st) => {
          if (!alive || st.unchanged || !st.views || st.revision <= rev.current) return;
          const since = rev.current;
          adopt(st);
          if (st.last_author !== "agent") return;
          const mine = (st.log || []).filter((e) => e.revision > since && e.author === "agent");
          if (mine.some((e) => e.opened || e.op?.startsWith("example:"))) setView(st.view, { quiet: true });
          if (mine.some((e) => typeof e.running === "boolean" || e.op === "reset")) setRunning(Boolean(st.running), { quiet: true });
          if (mine.length) setNotice(describe(mine, viewLabel));
        })
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    }, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [adopt, setView, setRunning, viewLabel]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(""), 7000);
    return () => clearTimeout(id);
  }, [notice]);

  const dirty = useCallback(() => Object.keys(pending.current).length > 0, []);

  const set = useCallback(
    (v, key, valueOrFn, init) => {
      setViews((prev) => {
        const base = prev || {};
        const cur = base[v]?.[key] ?? init;
        const value = typeof valueOrFn === "function" ? valueOrFn(cur) : valueOrFn;
        if (Object.is(value, cur)) return prev;
        // Edits made before the shared state loads stay pending and are laid over it when it does.
        pending.current[v] = { ...(pending.current[v] || {}), [key]: value };
        if (online.current) {
          clearTimeout(timer.current);
          timer.current = setTimeout(save, SAVE_MS);
        }
        return { ...base, [v]: { ...(base[v] || {}), [key]: value } };
      });
    },
    [save],
  );

  // Undo or redo one change to the shared values (anyone's), after any edit still waiting to save.
  const step = useCallback(
    async (direction) => {
      if (!online.current) return;
      await save();
      try {
        const r = await fetch(`/api/signals/${direction}`, { method: "POST" });
        if (r.ok) adopt(await r.json());
      } catch {
        // offline: nothing to undo on the server
      }
    },
    [save, adopt],
  );

  // Send fields the server turns into others (a typed H(s) becomes roots and gain) and take the
  // result at once. Resolves to { error } when the server refuses the value.
  const apply = useCallback(
    async (v, params) => {
      if (!online.current) return { error: "The studio is offline, so a typed H(s) can't be read." };
      await save();
      try {
        const r = await fetch("/api/signals/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ view: v, params }) });
        const st = await r.json();
        if (!r.ok) return { error: st.error || `HTTP ${r.status}` };
        adopt(st);
        return {};
      } catch {
        return { error: "Could not reach the studio server." };
      }
    },
    [save, adopt],
  );

  const undo = useCallback(() => step("undo"), [step]);
  const redo = useCallback(() => step("redo"), [step]);

  return {
    value: { views, set, revision, remoteRev, online, put, dirty, apply, history, undo, redo },
    undo,
    redo,
    notice,
    clearNotice: () => setNotice(""),
    reportView: (v) => put({ view: v, show: true }),
    reportRunning: (r) => put({ running: r }),
  };
}

/**
 * Like useState, for a parameter the studio shares with MCP agents. `key` is the field name in
 * the shared document for the current view (see schema.py DEFAULTS); `init` is the value used
 * until the shared document loads, or when there is no backend.
 */
export function useShared(key, init) {
  const ctx = useContext(SharedContext);
  const view = useContext(ViewContext);
  const [local, setLocal] = useState(init);
  const setShared = useCallback((v) => ctx?.set(view, key, v, init), [ctx, view, key, init]);
  if (!ctx || !view) return [local, setLocal];
  const stored = ctx.views?.[view]?.[key];
  return [stored === undefined ? local : stored, setShared];
}

/** Revision of the shared document, and a counter that moves when values arrive from elsewhere. */
export function useSharedMeta() {
  const ctx = useContext(SharedContext);
  const view = useContext(ViewContext);
  return {
    revision: ctx?.revision ?? 0,
    remoteRev: ctx?.remoteRev ?? 0,
    online: ctx?.online?.current ?? false,
    view,
    dirty: ctx?.dirty ?? NEVER_DIRTY,
    apply: ctx?.apply,
  };
}

/** Undo / redo for the shared values, and the open view (for the export link). Null with no studio around. */
export function useHistory() {
  const ctx = useContext(SharedContext);
  const view = useContext(ViewContext);
  if (!ctx) return null;
  return { undo: ctx.history.undo, redo: ctx.history.redo, onUndo: ctx.undo, onRedo: ctx.redo, view, online: ctx.online.current };
}
