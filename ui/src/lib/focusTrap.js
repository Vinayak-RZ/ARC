/** Trap Tab inside `root`; call `onEscape` on Escape. */
export function bindFocusTrap(root, onEscape) {
  function onKey(e) {
    if (e.key === "Escape") {
      onEscape?.();
      return;
    }
    if (e.key !== "Tab" || !root) return;
    const nodes = [
      ...root.querySelectorAll(
        'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true");
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
