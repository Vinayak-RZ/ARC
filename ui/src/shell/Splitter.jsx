import { useEffect, useRef, useState } from "react";

/** True when the media query matches (updates live). Empty query always matches. */
function useMedia(query) {
  const get = () => (!query || typeof window.matchMedia !== "function" ? true : window.matchMedia(query).matches);
  const [match, setMatch] = useState(get);
  useEffect(() => {
    if (!query || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

/**
 * Drag handle for a resizable region (see useResizable).
 *
 * Rendered as a direct child of the layout container. The frame is an
 * invisible overlay on the panel's own grid area (`area`) or, for non-grid
 * containers, an absolutely positioned box (`frameStyle`); only the 8px handle
 * on the panel's inner edge takes pointer events.
 */
export function Splitter({ resizable, label, area, frameStyle, media, className = "" }) {
  const frameRef = useRef(null);
  const rafRef = useRef(0);
  const dragRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const visible = useMedia(media);
  const { axis, side, minPx, maxPx, now, defaultPx, setSize, reset, enabled } = resizable;
  const [px, setPx] = useState(defaultPx);
  const show = visible && enabled;

  // aria-valuenow tracks the real size (the default may be a percentage); never while dragging.
  useEffect(() => {
    const el = frameRef.current;
    if (!show || !el) return undefined;
    const read = () => {
      if (dragRef.current) return;
      const r = el.getBoundingClientRect();
      setPx(Math.round(axis === "x" ? r.width : r.height));
    };
    read();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [show, axis, now]);
  if (!show) return null;

  const measure = () => {
    const r = frameRef.current?.getBoundingClientRect();
    return r ? (axis === "x" ? r.width : r.height) : defaultPx;
  };
  // +1 when moving the pointer toward the panel's far side grows it.
  const grow = side === "start" ? 1 : -1;

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { start: axis === "x" ? e.clientX : e.clientY, base: measure(), last: null };
    setDragging(true);
    document.body.classList.add("arc-resizing", axis === "x" ? "arc-resizing-x" : "arc-resizing-y");
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const pos = axis === "x" ? e.clientX : e.clientY;
    d.last = d.base + grow * (pos - d.start);
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        if (dragRef.current?.last != null) setSize(dragRef.current.last, { persist: false, commit: false });
      });
    }
  };
  const endDrag = (e) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    if (d.last != null) setSize(d.last);
    setDragging(false);
    document.body.classList.remove("arc-resizing", "arc-resizing-x", "arc-resizing-y");
    // Canvases that refit on size change (React Flow, wires) re-measure once, after the drop.
    window.dispatchEvent(new Event("resize"));
  };

  const onKeyDown = (e) => {
    const step = e.shiftKey ? 64 : 16;
    const keys = axis === "x" ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
    if (e.key in keys) {
      e.preventDefault();
      setSize(measure() + grow * keys[e.key] * step);
    } else if (e.key === "Home") {
      e.preventDefault();
      setSize(minPx);
    } else if (e.key === "End") {
      e.preventDefault();
      setSize(maxPx);
    } else if (e.key === "Enter") {
      e.preventDefault();
      reset();
    }
  };

  const frame = { ...(area ? { gridArea: area } : null), ...frameStyle };
  return (
    <div ref={frameRef} className={`arc-splitter-frame ${className}`} style={frame} aria-hidden={false}>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation={axis === "x" ? "vertical" : "horizontal"}
        aria-label={label}
        aria-valuenow={px}
        aria-valuemin={minPx}
        aria-valuemax={Math.round(maxPx)}
        className={`arc-splitter arc-splitter-${axis} arc-splitter-${side}${dragging ? " is-dragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={onKeyDown}
        onDoubleClick={reset}
      />
    </div>
  );
}
