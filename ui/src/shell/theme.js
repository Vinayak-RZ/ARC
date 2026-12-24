import { useSyncExternalStore } from "react";

const KEY = "arc-theme";
const darkQuery = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export function normalizeThemeMode(mode) {
  return mode === "dark" || mode === "system" ? mode : "light";
}

export function getStoredTheme() {
  try {
    return normalizeThemeMode(localStorage.getItem(KEY));
  } catch {
    return "light";
  }
}

/** The theme to paint: "system" follows the computer. */
export function resolveTheme(mode) {
  const m = normalizeThemeMode(mode);
  return m === "system" ? (darkQuery()?.matches ? "dark" : "light") : m;
}

/** resolveTheme for components: re-renders when the computer changes its theme. */
export function useResolvedTheme(mode) {
  return useSyncExternalStore(
    (onChange) => {
      const mq = darkQuery();
      mq?.addEventListener("change", onChange);
      return () => mq?.removeEventListener("change", onChange);
    },
    () => resolveTheme(mode),
  );
}

export function applyTheme(mode) {
  const normalized = normalizeThemeMode(mode);
  const resolved = resolveTheme(normalized);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  document.querySelectorAll("iframe").forEach((frame) => {
    frame.contentWindow?.postMessage({ type: "arc-theme", theme: resolved }, "*");
  });
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content",
    resolved === "dark" ? "#111821" : "#F4F6F8",
  );
  try {
    localStorage.setItem(KEY, normalized);
  } catch {
    /* ignore */
  }
  return resolved;
}
