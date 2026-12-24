import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { buildIndex } from "./graph.js";

let cache = null;
let inflight = null;

function fetchGraph() {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = fetch("/api/learn/revision-graph")
    .then((r) => {
      if (!r.ok) throw new Error("failed");
      return r.json();
    })
    .then((d) => {
      cache = d;
      return d;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useRevisionGraph() {
  const [data, setData] = useState(cache);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(!cache);
  const load = useCallback(() => {
    setLoading(!cache);
    setError(false);
    fetchGraph()
      .then((d) => setData(d))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);
  // Always ask: the data may have arrived after this was drawn, and then the answer is immediate.
  useEffect(load, [load]);
  const index = useMemo(() => (data ? buildIndex(data) : null), [data]);
  return { data, index, error, loading, reload: load };
}

// ---- Local, per-device state (confidence, "my semester") -------------------

const KEY_CONF = "arc.revision.confidence";
const KEY_SEM = "arc.revision.semester";
const listeners = new Set();
const memory = new Map();

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
  listeners.forEach((l) => l());
}

function subscribe(fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key === KEY_CONF || e.key === KEY_SEM) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot(key) {
  return () => read(key) || "";
}

export function parseConfidence(raw) {
  try {
    const o = JSON.parse(raw || "{}");
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

/** Solid or shaky per concept, on this device only. */
export function useConfidence() {
  const raw = useSyncExternalStore(subscribe, snapshot(KEY_CONF), () => "");
  const map = useMemo(() => parseConfidence(raw), [raw]);
  const set = useCallback((id, level) => {
    const cur = parseConfidence(read(KEY_CONF));
    if (level) cur[id] = level;
    else delete cur[id];
    write(KEY_CONF, JSON.stringify(cur));
  }, []);
  const clear = useCallback(() => write(KEY_CONF, "{}"), []);
  const solid = useMemo(() => new Set(Object.keys(map).filter((k) => map[k] === "solid")), [map]);
  const shaky = useMemo(() => new Set(Object.keys(map).filter((k) => map[k] === "shaky")), [map]);
  return { map, solid, shaky, set, clear };
}

export function useMySemester(fallback = 5) {
  const raw = useSyncExternalStore(subscribe, snapshot(KEY_SEM), () => "");
  const n = Number.parseInt(raw, 10);
  const value = Number.isFinite(n) && n >= 1 && n <= 8 ? n : fallback;
  const set = useCallback((v) => write(KEY_SEM, String(v)), []);
  return [value, set];
}

export async function sendFeedback(body) {
  const r = await fetch("/api/learn/revision-feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let msg = "Could not save that";
    try {
      msg = (await r.json())?.error?.message || msg;
    } catch {
      /* keep default */
    }
    throw new Error(msg);
  }
  return r.json();
}
