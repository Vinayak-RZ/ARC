// Usage: {open && <HelpDialog title="..." onClose={() => setOpen(false)}>...content...</HelpDialog>}
// Generic modal: labelled, focus-trapped, Esc / backdrop close, returns focus to the opener.
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "./HelpDialog.css";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A centered modal dialog: labelled by its title, focus moves in and is trapped, Esc and a click on the
 * backdrop close it, and focus returns to whatever opened it. Content scrolls when it is tall.
 */
export function HelpDialog({ title, onClose, children, testId = "help-dialog" }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus();
    };
  }, []);

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const nodes = [...(panelRef.current?.querySelectorAll(FOCUSABLE) || [])];
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!panelRef.current?.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="hd-backdrop" data-testid={`${testId}-backdrop`} onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKeyDown}>
      <div ref={panelRef} className="hd-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid={testId}>
        <header className="hd-head">
          <h2 id={titleId} className="hd-title">
            {title}
          </h2>
          <button ref={closeRef} type="button" className="hd-close" aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </header>
        <div className="hd-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
