import { useSyncExternalStore } from "react";
import { adoptProfile, hasProfile, KEY, onThisComputer, saveProfile } from "./profile.js";

/** How long the first page waits for the server before it opens the steps anyway. */
const PATIENCE_MS = 700;

/** Only the plain address. Anything after it asks for a page, a shared circuit or an agent's session. */
export const isPlainAddress = ({ pathname, search, hash }) => pathname === "/" && !search && !hash;

/**
 * Does this browser hold something the student did in Arc? Every setting, drawing and finished lesson is
 * saved under a name that starts with "arc". Two do not count: the light theme, which Arc writes by itself
 * on every visit, and the motor challenge, which is a page people open from a poster.
 */
export const usedArc = (entries) =>
  entries.some(([key, value]) => /^arc[-.]/.test(key) && key !== KEY && !key.startsWith("arc-motor") && !(key === "arc-theme" && value === "light"));

function entries() {
  try {
    return Object.entries(localStorage);
  } catch {
    return [];
  }
}

// "asking" (waiting for the server), "open" or "closed".
let state = "closed";
let touched = false;
const listeners = new Set();
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
function set(next) {
  state = next;
  listeners.forEach((f) => f());
}

export const loadSteps = () => import("./FirstStart.jsx");
export const useFirstStart = () => useSyncExternalStore(subscribe, () => state);
export const closeSteps = () => set("closed");
/** From Settings. */
export const openSteps = () => set("open");
/** The student has begun, so a late answer from the server no longer closes the steps. */
export const touch = () => { touched = true; };

/** Save the answers, so the steps never come back by themselves, and go on to `address`. */
export function finish(answers, address) {
  saveProfile(answers);
  if (address) window.history.pushState({}, "", address);
  closeSteps();
}

async function askServer() {
  const late = setTimeout(() => state === "asking" && set("open"), PATIENCE_MS);
  try {
    const { profile, used } = await fetch("/api/learn/profile").then((r) => (r.ok ? r.json() : {}));
    if (touched) return;
    if (profile) adoptProfile(profile);
    set(profile || used ? "closed" : "open");
  } catch {
    if (!touched) set("open");
  } finally {
    clearTimeout(late);
  }
}

if (typeof window !== "undefined" && isPlainAddress(window.location) && !hasProfile() && !usedArc(entries())) {
  loadSteps().catch(() => {}); // on its way while the server is asked
  if (onThisComputer()) {
    state = "asking";
    askServer();
  } else state = "open";
}
