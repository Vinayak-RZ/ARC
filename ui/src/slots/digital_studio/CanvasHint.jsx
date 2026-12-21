import { useState } from "react";
import { X } from "lucide-react";

/** Quiet dismissible hint chip, same look as Control Studio's wiring hint. The dismissal is remembered. */
export function CanvasHint({ storageKey, children, reopenKey = 0 }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== "1";
    } catch {
      return true;
    }
  });
  const [seenReopen, setSeenReopen] = useState(reopenKey);
  if (reopenKey !== seenReopen) {
    setSeenReopen(reopenKey);
    setOpen(true);
  }
  if (!open) return null;
  return (
    <p className="studio-wire-hint" data-testid="canvas-hint">
      <span>{children}</span>
      <button
        type="button"
        className="studio-wire-hint-close"
        aria-label="Dismiss hint"
        onClick={() => {
          setOpen(false);
          try {
            localStorage.setItem(storageKey, "1");
          } catch {
            /* storage unavailable: the hint simply returns next visit */
          }
        }}
      >
        <X size={13} strokeWidth={2} aria-hidden />
      </button>
    </p>
  );
}
