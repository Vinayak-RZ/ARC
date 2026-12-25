import { createContext, useSyncExternalStore } from "react";

const KEY = "arc-lessons-done";
/** The id of the open lesson, so the kit can remember which steps were solved. Null outside Learn: nothing is kept. */
export const LessonId = createContext(null);

const listeners = new Set();
let done = read();

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {}; // private mode, or a damaged entry
  }
}

/** Remember that a step's goal was met. On this computer only. */
export function markDone(lesson, step, total) {
  if (!lesson) return;
  const steps = Array.isArray(done[lesson]?.steps) ? done[lesson].steps : [];
  if (steps.includes(step)) return;
  done = { ...done, [lesson]: { steps: [...steps, step], total, at: Date.now() } };
  try {
    localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    /* still remembered until the page closes */
  }
  listeners.forEach((f) => f());
}

const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useDone = () => useSyncExternalStore(subscribe, () => done);
export const stepsDone = (all, lesson) => (Array.isArray(all[lesson]?.steps) ? all[lesson].steps : []);
export const isFinished = (all, lesson) => stepsDone(all, lesson).length > 0 && stepsDone(all, lesson).length >= (all[lesson]?.total || Infinity);
/** Lessons that were started and not finished, the latest first. */
export const startedLessons = (all) =>
  Object.keys(all).filter((id) => stepsDone(all, id).length > 0 && !isFinished(all, id)).sort((a, b) => (all[b].at || 0) - (all[a].at || 0));
