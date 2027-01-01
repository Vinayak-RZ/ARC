import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { parseValue } from "../../units/paramFields.js";
import { trim } from "./numbers.js";

/** Does this student prefer no motion? */
export function useCalm() {
  const query = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  const [calm, setCalm] = useState(query.matches);
  useEffect(() => { const read = () => setCalm(query.matches); query.addEventListener("change", read); return () => query.removeEventListener("change", read); }, [query]);
  return calm;
}

const SAYS = { verified: "Verified", unchecked: "Unchecked", checking: "Checking", changing: "Changing", off: "Switched off" };
export function Mark({ status }) {
  return (
    <span className="mx-mark" data-status={status}>
      {status === "verified" ? <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9.5l4 4 8-9" /></svg> : null}{SAYS[status]}
    </span>
  );
}

/** Width and height of an element, kept up to date. */
export function useSize(ref) {
  const [size, setSize] = useState([0, 0]);
  useLayoutEffect(() => {
    const read = () => { const r = ref.current.getBoundingClientRect(); setSize([r.width, r.height]); };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return size;
}

/** An end for a scale: `usual`, or further out when a value was typed beyond it. It then stays there until `fresh` changes: an end that followed the thumb back would run away under the finger. */
export function useReach(usual, value, fresh) {
  const kept = useRef({}), key = `${usual} ${fresh}`;
  if (kept.current.key !== key) kept.current = { key, end: usual };
  kept.current.end = Math.max(kept.current.end, value);
  return kept.current.end;
}
export function Range({ label, low, high, value, step, text, onSet, fresh }) {
  const min = -useReach(-low, -value, fresh), max = useReach(high, value, fresh);
  return <input className="mx-slider" type="range" aria-label={`${label}, slider`} min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onSet(Number(e.target.value))} />;
}

/** A value you can type. It is used when you press Enter or leave the box; a wrong one says what is allowed and changes nothing. */
export function Typed({ label, value, unit, min, max, digits = 1, even, onSet, className = "" }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const v = draft === null ? null : parseValue(draft.replace(",", "."));
  const wrong = draft !== null && (v === null || v < min || v > max || (even && v % 2 !== 0));
  const commit = () => { if (draft !== null && !wrong) onSet(v); setDraft(null); };
  return (
    <span className={`mx-typed ${className}`}>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" aria-label={`${label}${unit ? `, ${unit}` : ""}`} value={draft ?? trim(value, digits)} aria-invalid={wrong || undefined} aria-describedby={wrong ? `${id}-e` : undefined}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setDraft(null); }} />
      {unit ? <i aria-hidden="true">{unit}</i> : null}
      {wrong ? <small id={`${id}-e`} role="alert">{even && v !== null && v >= min && v <= max ? "Poles come in pairs: 2, 4, 6 and so on." : `Use a number from ${trim(min, 3)} to ${trim(max, 3)}.`}</small> : null}
    </span>
  );
}
