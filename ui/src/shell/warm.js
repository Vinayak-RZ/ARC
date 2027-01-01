import { createElement, lazy, useEffect, useState } from "react";

/** In place of a page whose file could not be fetched, so that a lost connection does not blank the whole app. */
function NotLoaded() {
  return createElement(
    "div",
    { className: "mascot-state mascot-state-error page-not-loaded", role: "alert" },
    createElement("h2", { className: "mascot-state-title" }, "This page did not load"),
    createElement("button", { type: "button", className: "button-primary button-compact", onClick: () => window.location.reload() }, "Try again"),
  );
}

// Vite puts a page's stylesheet in the document only once, so one that did not arrive has to be asked for again here.
const lostStyles = new Set();
globalThis.document?.addEventListener("error", (e) => e.target.rel === "stylesheet" && lostStyles.add(e.target), true);
const findLostStyles = () =>
  Promise.all(
    [...lostStyles].map((lost) => new Promise((done, fail) => {
      const again = Object.assign(lost.cloneNode(), { onload: done, onerror: fail });
      lostStyles.delete(lost);
      lost.replaceWith(again);
    })),
  );

/**
 * A page in a file of its own. Once warm() has fetched it, it opens at once, with no loading state in between.
 * When the file does not arrive, the page says so, or calls onFail and shows nothing. Opening it again asks again.
 */
export function lazyPage(load, name, onFail) {
  let ready = null;
  let asked = null;
  let Page;
  const fetchIt = () =>
    (asked ||= findLostStyles()
      .then(load)
      .then((m) => (ready = { default: m[name] }))
      .finally(() => (asked = null)));
  // lazy() keeps its first answer for good, so after a failure the next opening needs a new one.
  const renew = () => {
    Page = lazy(() => {
      // React treats a thenable that answers straight away as already loaded.
      if (ready) return { then: (show) => show(ready) };
      return fetchIt().catch(() => {
        setTimeout(renew, 1000); // for when the person has left, and Failed is never shown
        return { default: Failed };
      });
    });
  };
  function Failed() {
    useEffect(() => {
      renew();
      onFail?.();
    }, []);
    return onFail ? null : createElement(NotLoaded);
  }
  renew();
  function Opened(props) {
    const [Shown] = useState(Page); // the same one for as long as the page is open
    return createElement(Shown, props);
  }
  return Object.assign(Opened, { warm: () => (ready ? Promise.resolve() : fetchIt().catch(() => {})) });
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
