import { createElement, lazy } from "react";

/** In place of a page whose file could not be fetched, so that a lost connection does not blank the whole app. */
function NotLoaded() {
  return createElement(
    "div",
    { className: "mascot-state mascot-state-error", role: "alert" },
    createElement("h2", { className: "mascot-state-title" }, "This page did not load"),
    createElement("button", { type: "button", className: "button-primary button-compact", onClick: () => window.location.reload() }, "Try again"),
  );
}

/** A page in a file of its own. Once warm() has fetched it, it opens at once, with no loading state in between. */
export function lazyPage(load, name) {
  let ready = null;
  const fetchIt = () => load().then((m) => (ready = { default: m[name] }));
  // React treats a thenable that answers straight away as already loaded.
  const Page = lazy(() => (ready ? { then: (show) => show(ready) } : fetchIt().catch(() => ({ default: NotLoaded }))));
  // When fetching ahead fails, opening the page asks again.
  return Object.assign(Page, { warm: () => (ready ? Promise.resolve() : fetchIt().catch(() => {})) });
}

/** Is this a slow line, or did the person ask to save data? The time Arc's own script took is known in every browser. */
// ponytail: a script from the browser's cache takes no time, so on a later visit only the browser's own estimate counts.
export function slowLine(line = navigator.connection, scriptMs = performance.getEntriesByName(import.meta.url)[0]?.duration) {
  return Boolean(line?.saveData || /2g|3g/.test(line?.effectiveType) || scriptMs > 400);
}

/** Fetch what may be opened next, one thing at a time, each when the browser is idle. Returns a way to stop. */
export function warmWhenIdle(fetches) {
  if (slowLine()) return () => {};
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  let stopped = false;
  (async () => {
    if (document.readyState !== "complete") await new Promise((done) => window.addEventListener("load", done, { once: true }));
    for (const fetchIt of fetches) {
      await new Promise((done) => idle(done));
      if (stopped) return;
      await fetchIt();
    }
  })();
  return () => {
    stopped = true;
  };
}
