const KEY = "arc-theme";

export function normalizeThemeMode(mode) {
  return mode === "dark" ? "dark" : "light";
}

export function getStoredTheme() {
  try {
    return normalizeThemeMode(localStorage.getItem(KEY));
  } catch {
    return "light";
  }
}

export function resolveTheme(mode) {
  return normalizeThemeMode(mode);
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
