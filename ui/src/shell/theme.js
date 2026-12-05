const KEY = "arc-theme";
const THEME_MODES = new Set(["automatic", "system", "light", "dark"]);

export function normalizeThemeMode(mode) {
  if (!mode || !THEME_MODES.has(mode)) return "light";
  return mode === "system" ? "automatic" : mode;
}

export function getStoredTheme() {
  try {
    return normalizeThemeMode(localStorage.getItem(KEY));
  } catch {
    return "light";
  }
}

export function resolveTheme(mode) {
  const normalized = normalizeThemeMode(mode);
  if (normalized === "dark") return "dark";
  if (normalized === "light") return "light";
  if (typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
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
