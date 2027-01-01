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

/** The workspace in the page URL (`sw`), or null for the shared default one. */
export function currentWorkspace() {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("sw") || null;
}

/** `/api/signals/<path>` for the current workspace. */
export function signalsApi(path, extra = {}) {
  const q = new URLSearchParams();
  const ws = currentWorkspace();
  if (ws) q.set("workspace", ws);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null) q.set(k, String(v));
  const qs = q.toString();
  return `/api/signals/${path}${qs ? `?${qs}` : ""}`;
}

/** What an op-log entry did, in a few words (for the recent-changes list). */
export function describeEntry(e, viewLabel) {
  if (e.op === "undo" || e.op === "redo") return e.op === "undo" ? "undid a change" : "redid a change";
  if (e.op === "note") return `added a note${e.view ? ` in ${viewLabel(e.view)}` : ""}`;
  return describe([e], viewLabel).replace(/^Agent /, "");
}

export const ViewProvider = ViewContext.Provider;
const NEVER_DIRTY = () => false;
export const SharedProvider = SharedContext.Provider;

/** Field names the change notice uses, in students' terms. */
const FIELD_LABEL = {
  vars: "formula parameters",
  H: "H(s)",
  tones: "tones",
  design: "filter design",
  order: "order N",
  ripple_db: "ripple",
  by: "set by",
  Q: "quality factor Q",
  R_ohm: "R",
  L_henry: "L",
  C_farad: "C",
  input: "input x(t)",
  f_test: "test frequency",
  seq: "sequence source",
  x_expr: "x[n] formula",
  h_expr: "h[n] formula",
  k_lo: "first sample",
  k_hi: "last sample",
  mode: "analysis",
  z_source: "H(z) or difference equation",
  hz: "H(z)",
  diff_eq: "difference equation",
  z_n: "n",
  z_omega: "Ω",
  dft_L: "signal length L",
  dft_N: "DFT size N",
  system: "system",
  hs: "H(s)",
  xn: "x[n]",
  w: "ω",
  omega: "Ω",
  x: "x(t)",
  h: "h(t)",
  t: "time t",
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
    if (e.op === "undo" || e.op === "redo") return `${e.op === "undo" ? "undid" : "redid"} a change`;
    if (e.op === "note") return "added a note";
    if (e.op === "reset") return `reset ${e.view === "all" ? "every view" : viewLabel(e.view)}`;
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
  // Undo/redo availability, the recent op log, notes and the workspace, from the last state seen.
  const [meta, setMeta] = useState({ can_undo: false, can_redo: false, log: [], notes: [], workspace: "default", title: "" });

  const track = useCallback((st) => {
    if (!st || typeof st.revision !== "number") return;
    if ("can_undo" in st) {
      setMeta({
        can_undo: Boolean(st.can_undo),
        can_redo: Boolean(st.can_redo),
        log: st.log || [],
        notes: st.notes || [],
        workspace: st.workspace || "default",
        title: st.title || "",
      });
    }
    if (st.revision > rev.current) {
      rev.current = st.revision;
      setRevision(st.revision);
    }
  }, []);

  // Send edits not yet saved; resolves once they are, so undo can wait for them.
  const save = useCallback(() => {
    clearTimeout(timer.current);
    const batch = pending.current;
    pending.current = {};
    return Promise.all(
      Object.entries(batch).map(([v, params]) =>
        fetch(signalsApi("state"), {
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
      fetch(signalsApi("state"), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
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
    track(st);
  }, [track]);

  // First load: take the shared values; the view in the URL (if any) wins and is reported back.
  useEffect(() => {
    let alive = true;
    fetch(signalsApi("state"))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((st) => {
        if (!alive || !st?.views) return;
        online.current = true;
        adopt(st);
        if (Object.keys(pending.current).length) timer.current = setTimeout(save, SAVE_MS);
        const fromUrl = new URLSearchParams(window.location.search).get("sv");
        if ((!fromUrl || fromUrl === "music") && st.view) setView(st.view, { quiet: true });
        else put({ view, show: true });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch changes made elsewhere (an MCP agent, another tab) and apply them.
  const busy = useRef(false);
  const pull = useCallback(() => {
    if (!online.current || busy.current) return;
    busy.current = true;
    fetch(signalsApi("state", { since: rev.current }))
      .then((r) => r.json())
      .then((st) => {
        if (st.unchanged || !st.views || st.revision <= rev.current) return;
        const since = rev.current;
        adopt(st);
        if (st.last_author !== "agent") return;
        const mine = (st.log || []).filter((e) => e.revision > since && e.author === "agent");
        if (mine.some((e) => e.opened || e.op?.startsWith("example:"))) setView(st.view, { quiet: true, show: true });
        if (mine.some((e) => typeof e.running === "boolean" || e.op === "reset")) setRunning(Boolean(st.running), { quiet: true });
        if (mine.length) setNotice(describe(mine, viewLabel));
      })
      .catch(() => {})
      .finally(() => {
        busy.current = false;
      });
  }, [adopt, setView, setRunning, viewLabel]);

  // Polling catches agents in another process (MCP); server-sent events make edits through this
  // server (another tab) show at once.
  useEffect(() => {
    const id = setInterval(pull, POLL_MS);
    let es = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource(signalsApi("events"));
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (typeof msg.revision === "number" && msg.revision > rev.current) pull();
        } catch {
          // a heartbeat or a partial line
        }
      };
    }
    return () => {
      clearInterval(id);
      es?.close();
    };
  }, [pull]);

  // Undo or redo one change to the values (anyone's), after any edit still waiting to save.
  const step = useCallback(
    async (direction) => {
      if (!online.current) return;
      await save();
      try {
        const r = await fetch(signalsApi(direction), { method: "POST" });
        if (r.ok) adopt(await r.json());
      } catch {
        // offline: nothing to undo on the server
      }
    },
    [save, adopt],
  );
  const undo = useCallback(() => step("undo"), [step]);
  const redo = useCallback(() => step("redo"), [step]);

  // Send fields the server turns into others (a typed H(s) becomes roots and gain) and take the
  // result at once. Resolves to { error } when the server refuses the value.
  const apply = useCallback(
    async (v, params) => {
      if (!online.current) return { error: "The studio is offline, so this value can't be read." };
      await save();
      try {
        const r = await fetch(signalsApi("state"), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ view: v, params }),
        });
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

  const addNote = useCallback(
    async (text, v) => {
      const r = await fetch(signalsApi("notes"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, view: v }),
      });
      const st = await r.json();
      if (!r.ok) return { error: st.error || `HTTP ${r.status}` };
      track(st);
      return {};
    },
    [track],
  );

  // Ctrl/Cmd+Z undo; Ctrl/Cmd+Shift+Z or Ctrl+Y redo. Text fields keep their own undo.
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.repeat) return;
      const el = e.target;
      const tag = String(el?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || el?.isContentEditable) return;
      const k = String(e.key || "").toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === "z" && e.shiftKey) || (k === "y" && !e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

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

  return {
    value: { views, set, revision, remoteRev, online, put, dirty, apply, meta, undo, redo, addNote, viewLabel },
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
  };
}

/** Undo/redo, recent changes, notes and the workspace, for the workspace bar. Null with no studio. */
export function useWorkspace() {
  const ctx = useContext(SharedContext);
  const view = useContext(ViewContext);
  if (!ctx) return null;
  return { ...ctx.meta, view, online: ctx.online.current, undo: ctx.undo, redo: ctx.redo, addNote: ctx.addNote, viewLabel: ctx.viewLabel };
}

/** Send fields the server turns into others (e.g. a typed H(s)), and adopt the result. */
export function useApply() {
  const ctx = useContext(SharedContext);
  const view = useContext(ViewContext);
  return useCallback((params) => (ctx ? ctx.apply(view, params) : Promise.resolve({ error: "offline" })), [ctx, view]);
}
