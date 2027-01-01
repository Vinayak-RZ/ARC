import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LESSONS } from "./registry.js";
import { isFinished, useDone } from "./progress.js";
import { suggestLesson } from "../onboarding/profile.js";
import "./learn-shelf.css";

/* Faithful React port of design-system/references/pages/learn/c.html.
   One featured lesson fills the subject-colour stage with its smoothed SVG drawing
   and the 44-lesson rainbow colour-bar shelf runs along the bottom. */

const INK = "#1b2430";
const WH = "#ffffff";

const AREA_COLORS = {
  Circuits: ["#285fc5", WH, "#ffc27a"],
  Electronics: ["#17706f", WH, "#ffc27a"],
  Signals: ["#dc6d34", INK, WH],
  Machines: ["#33753e", WH, "#ffd36b"],
  "Power systems": ["#d39c1c", INK, WH],
  "Power electronics": ["#8a5a3c", WH, "#ffc27a"],
  Control: ["#b93832", WH, "#ffd0a8"],
  Measurements: ["#59697c", WH, "#ffc27a"],
  Maths: ["#6c5ba8", WH, "#ffc27a"],
  Communication: ["#a13c66", WH, "#ffd0a8"],
  "Machine learning": ["#56671f", WH, "#ffd36b"],
};
const AREA_ORDER = Object.keys(AREA_COLORS);

// Smooth polyline paths into cubic Beziers while keeping sharp corners sharp (exact match to learn/c.html)
function smoothPath(d) {
  if (!d || !/^M[-\d. ]+(L[-\d. ]+){9,}$/.test(d)) return d;
  const p = d
    .slice(1)
    .split("L")
    .map((s) => s.trim().split(/\s+/).map(Number));
  const g = p.map((q, i) => {
    const a = p[i - 1];
    const b = p[i + 1];
    if (!a || !b) return [0, 0];
    const t = Math.atan2(b[1] - q[1], b[0] - q[0]) - Math.atan2(q[1] - a[1], q[0] - a[0]);
    return Math.cos(t) < 0.45 ? [0, 0] : [(b[0] - a[0]) / 6, (b[1] - a[1]) / 6];
  });
  return (
    "M" +
    p[0].join(" ") +
    p
      .slice(1)
      .map((q, i) => `C${[p[i][0] + g[i][0], p[i][1] + g[i][1], q[0] - g[i + 1][0], q[1] - g[i + 1][1], q[0], q[1]].map((v) => v.toFixed(2)).join(" ")}`)
      .join("")
  );
}

export function LearnShelf({ onOpenLesson, onNavigate, navActive = "explore" }) {
  const done = useDone();
  const ordered = useMemo(
    () =>
      AREA_ORDER.flatMap((a) =>
        LESSONS.filter((l) => l.area === a)
          .sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
          .map((l) => ({ ...l, smoothArt: (l.art || []).map(smoothPath) })),
      ),
    [],
  );

  const initialIdx = useMemo(() => {
    const i = ordered.findIndex((l) => l.id === (suggestLesson(ordered, done)?.id || "sampling"));
    return i >= 0 ? i : 0;
  }, [ordered]);

  const [idx, setIdx] = useState(initialIdx);
  const [dir, setDir] = useState(1);
  const [first, setFirst] = useState(true);
  const [allOpen, setAllOpen] = useState(false);
  const [query, setQuery] = useState("");
  const booksRef = useRef(null);
  const pageRef = useRef(null);
  const searchRef = useRef(null);
  const draggingRef = useRef(false);
  const swipeXRef = useRef(null);

  const current = ordered[idx] || ordered[0];
  const [bg, fg, soft] = AREA_COLORS[current?.area] || AREA_COLORS.Signals;

  // Keep the app topbar matched to the active lesson's subject colour
  useEffect(() => {
    const shell = document.querySelector(".product-shell");
    if (!shell) return undefined;
    shell.style.setProperty("--bc-topbar-bg", bg);
    shell.style.setProperty("--bc-topbar-on", fg);
    return () => {
      shell.style.removeProperty("--bc-topbar-bg");
      shell.style.removeProperty("--bc-topbar-on");
    };
  }, [bg, fg]);

  const flip = useCallback(
    (nextIdx) => {
      const clamped = Math.max(0, Math.min(ordered.length - 1, nextIdx));
      if (clamped === idx) return;
      setDir(Math.sign(clamped - idx) || 1);
      setIdx(clamped);
      setFirst(false);
    },
    [idx, ordered.length],
  );

  // Keyboard navigation across the 44-lesson shelf
  useEffect(() => {
    const onKey = (e) => {
      if (allOpen || e.target?.matches?.("input,textarea,select")) return;
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) {
        e.preventDefault();
        flip(idx + d);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allOpen, flip, idx]);

  useEffect(() => {
    if (allOpen) setTimeout(() => searchRef.current?.focus(), 10);
  }, [allOpen]);

  const pickFromClientX = useCallback(
    (clientX) => {
      const el = booksRef.current;
      if (!el) return;
      const children = [...el.children];
      let best = idx;
      let minDist = 1e9;
      children.forEach((child, i) => {
        const r = child.getBoundingClientRect();
        const dist = Math.abs(clientX - r.left - r.width / 2);
        if (dist < minDist) {
          minDist = dist;
          best = i;
        }
      });
      if (best !== idx) flip(best);
    },
    [flip, idx],
  );

  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const qWords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = ordered.filter((l) =>
    qWords.every((w) => [l.title, l.question, l.covers, l.area, ...(l.courses || [])].join(" ").toLowerCase().includes(w)),
  );

  if (!current) return null;
  const finished = isFinished(done, current.id);

  return (
    <div
      className="bc-ls"
      style={{
        "--ls-bg": bg,
        "--ls-fg": fg,
        "--ls-soft": soft,
        "--dir": dir,
      }}
    >
      <div className="bc-ls-nav" role="tablist" aria-label="Learn sections">
        <button type="button" role="tab" className="bc-ls-tab" aria-selected={navActive === "explore"} onClick={() => onNavigate?.({ view: "learn", tab: "explore" })}>
          Lessons
        </button>
        <button type="button" role="tab" className="bc-ls-tab" aria-selected={navActive === "semesters"} onClick={() => onNavigate?.({ view: "learn", tab: "semesters" })}>
          Semesters
        </button>
        <button type="button" role="tab" className="bc-ls-tab" aria-selected={navActive === "revision"} onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>
          Revision map
        </button>
        <button type="button" role="tab" className="bc-ls-tab bc-mobile-only-tab" aria-selected={false} onClick={() => onNavigate?.({ view: "library" })}>
          Library
        </button>
      </div>

      <section
        className="bc-ls-page"
        ref={pageRef}
        aria-live="polite"
        onPointerDown={(e) => {
          if (!e.target.closest("button")) swipeXRef.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeXRef.current == null) return;
          const d = e.clientX - swipeXRef.current;
          swipeXRef.current = null;
          if (Math.abs(d) > 50) flip(idx - Math.sign(d));
        }}
      >
        <div key={`w-${current.id}`} className={`bc-ls-words${first ? " now" : ""}`}>
          <p className="bc-ls-sub">{current.title}</p>
          <h1>{current.question}</h1>
          <button
            type="button"
            className="bc-ls-big"
            onClick={() => onOpenLesson?.(current.id)}
          >
            {finished ? "Open it again" : "Open this lesson"}
          </button>
        </div>

        <svg
          key={`s-${current.id}`}
          className={`bc-ls-draw${first ? " now" : ""}`}
          viewBox="2 2 60 40"
          aria-hidden="true"
        >
          {current.smoothArt.map((p, k) => (
            <path key={k} pathLength="1" className={k ? "two" : undefined} d={p} />
          ))}
          {!reduced && current.smoothArt[0] ? (
            <circle className="run" r="2.1">
              <animateMotion dur="3.6s" begin="0.8s" repeatCount="indefinite" path={current.smoothArt[0]} />
            </circle>
          ) : null}
        </svg>
      </section>

      <section className="bc-ls-shelf">
        <div
          className="bc-ls-books"
          ref={booksRef}
          role="slider"
          tabIndex={0}
          aria-label="Lesson"
          aria-valuemin={1}
          aria-valuemax={ordered.length}
          aria-valuenow={idx + 1}
          aria-valuetext={`${current.title}, ${current.area}`}
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pickFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) pickFromClientX(e.clientX);
          }}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerCancel={() => { draggingRef.current = false; }}
        >
          {ordered.map((l, i) => {
            const g = Math.abs(i - idx);
            const scaleY = g === 0 ? 1.6 : g === 1 ? 1.22 : g === 2 ? 1.08 : 1;
            const isLastInArea = ordered[i + 1] && ordered[i + 1].area !== l.area;
            return (
              <button
                key={l.id}
                type="button"
                tabIndex={-1}
                aria-label={`${l.title} (${l.area})`}
                className={`bc-ls-bk${isLastInArea ? " last" : ""}`}
                style={{
                  background: AREA_COLORS[l.area]?.[0] || "#285fc5",
                  transform: scaleY === 1 ? undefined : `scaleY(${scaleY})`,
                }}
                onMouseEnter={() => {
                  if (!draggingRef.current) flip(i);
                }}
                onClick={() => flip(i)}
              />
            );
          })}
        </div>

        <div className="bc-ls-cap">
          <b>{current.area}</b>
          <span>
            {current.covers} · {current.minutes} min{finished ? " · Done" : ""}
          </span>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setAllOpen(true);
            }}
          >
            All {ordered.length} lessons
          </button>
        </div>
      </section>

      {allOpen ? (
        <div
          className="bc-ls-dialog"
          role="dialog"
          aria-modal="true"
          aria-label="All lessons"
          onKeyDown={(e) => {
            if (e.key === "Escape") setAllOpen(false);
          }}
        >
          <div className="bc-ls-dialog-in">
            <div className="bc-ls-dialog-bar">
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Find a lesson"
                placeholder="Type motor, diode or Fourier"
                autoComplete="off"
              />
              <button type="button" className="bc-ls-dialog-x" onClick={() => setAllOpen(false)}>
                Close
              </button>
            </div>
            <div className="bc-ls-cols">
              {AREA_ORDER.map((area) => {
                const list = filtered.filter((l) => l.area === area);
                if (!list.length) return null;
                const [b, f] = AREA_COLORS[area];
                return (
                  <section key={area} className="bc-ls-group" style={{ "--b": b, "--f": f }}>
                    <h3>{area}</h3>
                    {list.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setAllOpen(false);
                          const next = ordered.findIndex((x) => x.id === l.id);
                          if (next >= 0) flip(next);
                        }}
                      >
                        {l.title}
                        {isFinished(done, l.id) ? " (done)" : ""}
                      </button>
                    ))}
                  </section>
                );
              })}
            </div>
            {filtered.length === 0 ? <p>No lesson has those words. Try a shorter word.</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
