import { useSyncExternalStore } from "react";

const KEY = "arc-practise-again";

/**
 * Kinds of question to come back to, newest first. One joins when an answer is wrong or was shown,
 * and leaves when a new question of that kind is answered right first time.
 */
export function afterAnswer(list, id, { right, first }) {
  if (!right) return [id, ...list.filter((x) => x !== id)];
  return first ? list.filter((x) => x !== id) : list;
}

export function readList(text) {
  try {
    const saved = JSON.parse(text || "[]");
    return Array.isArray(saved) ? [...new Set(saved.filter((x) => typeof x === "string"))] : [];
  } catch {
    return []; // a damaged entry
  }
}

const listeners = new Set();
let list = load();

function load() {
  try {
    return readList(localStorage.getItem(KEY));
  } catch {
    return []; // no storage, as in private mode
  }
}

/** Remember how a question went. On this computer only. */
export function noteAnswer(id, how) {
  list = afterAnswer(list, id, how);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* still remembered until the page closes */
  }
  listeners.forEach((f) => f());
}

const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useAgain = () => useSyncExternalStore(subscribe, () => list);
