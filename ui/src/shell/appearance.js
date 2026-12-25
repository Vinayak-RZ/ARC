// Font, text size and motion, kept on this device. Theme lives in theme.js.
import { useSyncExternalStore } from "react";

const KEY = "arc-appearance";

export const FONTS = [
  { id: "geist", label: "Geist", note: "Arc's own", stack: "Geist, Inter, sans-serif" },
  { id: "inter", label: "Inter", note: "Neutral", stack: "Inter, sans-serif" },
  { id: "readable", label: "Atkinson Hyperlegible", note: "Letters that are easy to tell apart", stack: '"Atkinson Hyperlegible", sans-serif' },
  { id: "system", label: "System font", note: "Same as your other apps", stack: "system-ui, sans-serif" },
];
export const TEXT_SIZES = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
  { id: "xlarge", label: "Extra large" },
];
export const MOTION = [
  { id: "system", label: "Same as system" },
  { id: "reduced", label: "Reduced" },
];
export const DEFAULTS = { font: "geist", text: "medium", motion: "system" };
const ALLOWED = { font: FONTS, text: TEXT_SIZES, motion: MOTION };

/** Unknown or broken saved values fall back to the default, one setting at a time. */
export function parseAppearance(raw) {
  let saved = {};
  try {
    saved = JSON.parse(raw || "{}") || {};
  } catch {
    /* not JSON: use the defaults */
  }
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([k, d]) => [k, ALLOWED[k].some((o) => o.id === saved[k]) ? saved[k] : d]),
  );
}

export function getAppearance() {
  try {
    return parseAppearance(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULTS };
  }
}

export function applyAppearance(next) {
  Object.assign(document.documentElement.dataset, next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: applies until the page closes */
  }
}

const calmQuery = () => window.matchMedia?.("(prefers-reduced-motion: reduce)");

export function prefersReducedMotion() {
  return document.documentElement.dataset.motion === "reduced" || Boolean(calmQuery()?.matches);
}

export function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = calmQuery();
      mq?.addEventListener("change", onChange);
      const seen = new MutationObserver(onChange);
      seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
      return () => {
        mq?.removeEventListener("change", onChange);
        seen.disconnect();
      };
    },
    prefersReducedMotion,
  );
}
