import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

const PREFIX = "arc.layout.";

function readSaved(key) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    const n = raw == null ? NaN : parseFloat(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeSaved(key, px) {
  try {
    if (px == null) window.localStorage.removeItem(PREFIX + key);
    else window.localStorage.setItem(PREFIX + key, String(Math.round(px)));
  } catch {
    /* storage unavailable: layout still works for this session */
  }
}

/**
 * Resizable region state. The size lives in a CSS variable on the container so
 * existing grid templates consume `var(--x, <today's default>)`; nothing is set
 * (and nothing changes) until the user drags, or a saved size is restored.
 *
 * side: "end" = the panel sits after the handle (right / bottom), so dragging
 * toward the start makes it larger. "start" = the panel sits before the handle.
 * minOtherPx: space the rest of the container must keep (canvas, fixed columns).
 */
export function useResizable({
  key,
  cssVar,
  axis = "x",
  defaultPx,
  minPx,
  maxPx,
  side = "end",
  containerRef,
  minOtherPx = 0,
  enabled = true,
}) {
  const minOtherRef = useRef(minOtherPx);
  minOtherRef.current = minOtherPx;
  const sizeRef = useRef(null); // null = untouched, layout default applies
  const [now, setNow] = useState(defaultPx);
  const [maxNow, setMaxNow] = useState(maxPx);

  const containerSize = useCallback(() => {
    const el = containerRef?.current;
    if (!el) return Infinity;
    const r = el.getBoundingClientRect();
    return axis === "x" ? r.width : r.height;
  }, [containerRef, axis]);

  const maxEff = useCallback(() => {
    const mo = minOtherRef.current;
    const other = typeof mo === "function" ? mo() : mo;
    const room = containerSize() - other;
    const hi = Math.min(maxPx, Number.isFinite(room) ? room : maxPx);
    return Math.max(minPx, hi);
  }, [containerSize, maxPx, minPx]);

  const clamp = useCallback((px) => Math.min(maxEff(), Math.max(minPx, px)), [maxEff, minPx]);

  const apply = useCallback(
    (px) => {
      const el = containerRef?.current;
      if (!el) return;
      if (px == null) el.style.removeProperty(cssVar);
      else el.style.setProperty(cssVar, `${Math.round(px)}px`);
    },
    [containerRef, cssVar],
  );

  const setSize = useCallback(
    (px, { persist = true, commit = true } = {}) => {
      const v = clamp(px);
      sizeRef.current = v;
      apply(v);
      if (commit) setNow(Math.round(v));
      if (persist) writeSaved(key, v);
      return v;
    },
    [clamp, apply, key],
  );

  const reset = useCallback(() => {
    sizeRef.current = null;
    apply(null);
    writeSaved(key, null);
    setNow(defaultPx);
    setMaxNow(Math.round(maxEff()));
  }, [apply, key, defaultPx, maxEff]);

  // The container can mount after the first render, or be replaced (loading states), without
  // another render following. Check after every commit so the effect below always sees it.
  const [mounted, setMounted] = useState(null);
  useLayoutEffect(() => {
    setMounted(containerRef?.current ?? null);
  });

  // Restore saved size, and keep it inside bounds when the container changes.
  useEffect(() => {
    const el = mounted;
    if (!el || !enabled) return undefined;
    const saved = readSaved(key);
    if (saved != null) {
      sizeRef.current = Math.min(maxEff(), Math.max(minPx, saved));
      apply(sizeRef.current);
      setNow(Math.round(sizeRef.current));
    }
    setMaxNow(Math.round(maxEff()));
    let frame = 0;
    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
              setMaxNow(Math.round(maxEff()));
              if (sizeRef.current != null) {
                const v = clamp(sizeRef.current);
                if (Math.abs(v - sizeRef.current) > 0.5) {
                  sizeRef.current = v;
                  apply(v);
                  setNow(Math.round(v));
                }
              }
            });
          });
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      // The variable is container-scoped; leave nothing behind if the panel unmounts.
      el.style.removeProperty(cssVar);
    };
  }, [mounted, enabled, key, cssVar, minPx, maxEff, clamp, apply]);

  return useMemo(
    () => ({ axis, side, minPx, maxPx: maxNow, now, defaultPx, setSize, reset, clamp, sizeRef, enabled }),
    [axis, side, minPx, maxNow, now, defaultPx, setSize, reset, clamp, enabled],
  );
}
