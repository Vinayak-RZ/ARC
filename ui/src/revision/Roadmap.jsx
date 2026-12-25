import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { LessonArt } from "../explore/ExplorePage.jsx";
import { isFinished, useDone } from "../explore/progress.js";
import { lessonsForTopic } from "../explore/registry.js";
import "./revision.css";
import "../explore/kit/explore.css";
import "./roadmap.css";
import { rescuePath, searchConcepts } from "./graph.js";
import { buildStages, COLUMNS, highlight, stageLesson } from "./roadmap.js";
import { ConceptPanel, EdgePanel } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";

function Topic({ topic, selected, step, next, dim, onSelect }) {
  const state = selected ? " is-selected" : step ? " is-step" : next ? " is-next" : dim ? " is-dim" : "";
  return (
    <li>
      <button
        type="button"
        className={`rd-topic lane-${topic.lane}${state}`}
        data-topic={topic.id}
        aria-pressed={selected}
        onClick={() => onSelect(selected ? null : topic.id)}
      >
        {step ? (
          <span className="rd-step">
            <span className="visually-hidden">Step </span>
            {step}
          </span>
        ) : null}
        <span>{topic.title}</span>
        {next ? <span className="rd-next">next</span> : null}
      </button>
    </li>
  );
}

function Topics({ stage, selId, lit, hits, onSelect }) {
  return (
    <ul className="rd-topics">
      {stage.topics.map((t) => (
        <Topic
          key={t.id}
          topic={t}
          selected={t.id === selId}
          step={lit?.steps.get(t.id)}
          next={lit?.next.has(t.id)}
          dim={lit ? true : hits ? !hits.has(t.id) : false}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

/** What a stage rests on, and one lesson of it to play with. */
function Beside({ stage, labelOf, done, onNavigate }) {
  const lesson = stageLesson(stage, lessonsForTopic, (id) => isFinished(done, id));
  return (
    <div className="rd-beside">
      <p className="rd-builds">
        {stage.buildsOn.length ? `Builds on ${stage.buildsOn.map(labelOf).join(", ")}` : stage.n === 1 ? "Start here" : "Needs nothing earlier"}
      </p>
      {lesson ? (
        <button type="button" className="rd-lesson" onClick={() => onNavigate({ view: "learn", tab: "explore", focus: lesson.id })}>
          <LessonArt art={lesson.art} />
          <span>
            <strong>{lesson.title}</strong>
            <span>
              Try it, {lesson.minutes} min <ArrowRight size={14} aria-hidden />
            </span>
          </span>
        </button>
      ) : null}
    </div>
  );
}

/** One line down the page. Numbered stages sit on it and their topics branch off, side by side. */
function Spine({ stages, labelOf, onNavigate, ...rest }) {
  const done = useDone();
  return (
    <ol className="rd-spine">
      {stages.map((s, i) => (
        <li key={s.lane} className={`rd-stage lane-${s.lane}${i % 2 ? " is-left" : ""}`} aria-labelledby={`rd-${s.lane}`}>
          <h2 id={`rd-${s.lane}`} className="rd-stage-name">
            <span className="rd-stage-n">{s.n}</span>
            {s.label}
          </h2>
          <div className="rd-branch">
            <Topics stage={s} {...rest} />
          </div>
          <Beside stage={s} labelOf={labelOf} done={done} onNavigate={onNavigate} />
        </li>
      ))}
    </ol>
  );
}

/** Every topic on one page in framed groups. Selecting one draws its direct links. */
function Board({ stages, index, selId, ...rest }) {
  const ref = useRef(null);
  const [lines, setLines] = useState([]);

  const measure = useCallback(() => {
    const root = ref.current;
    if (!root || !selId) return setLines([]);
    const box = root.getBoundingClientRect();
    const scale = root.currentCSSZoom || 1; // the text size setting zooms the page
    const at = (id) => root.querySelector(`[data-topic="${id}"]`)?.getBoundingClientRect();
    const edges = [...(index.inn.get(selId) || []), ...(index.out.get(selId) || [])];
    return setLines(
      edges.flatMap((e) => {
        const a = at(e.from);
        const b = at(e.to);
        if (!a || !b) return [];
        const sameCol = Math.abs(a.left - b.left) < 40;
        const right = b.left > a.left;
        const x1 = ((sameCol || !right ? a.left : a.right) - box.left) / scale;
        const x2 = ((sameCol || right ? b.left : b.right) - box.left) / scale;
        const y1 = (a.top + a.height / 2 - box.top) / scale;
        const y2 = (b.top + b.height / 2 - box.top) / scale;
        const mid = sameCol ? Math.min(x1, x2) - 14 : (x1 + x2) / 2;
        return [{ key: `${e.from}>${e.to}`, kind: e.kind, d: `M${x1} ${y1}H${mid}V${y2}H${x2}`, x2, y2 }];
      }),
    );
  }, [index, selId]);

  useLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined" || !ref.current) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div className="rd-board" ref={ref}>
      {COLUMNS.map((col, i) => (
        <section key={col.id} className="rd-col" aria-labelledby={`rd-col-${col.id}`}>
          <h2 id={`rd-col-${col.id}`} className="rd-col-name">
            <span className="rd-stage-n">{i + 1}</span>
            {col.label}
          </h2>
          {stages
            .filter((s) => col.lanes.includes(s.lane))
            .map((s) => (
              <section key={s.lane} className={`rd-frame lane-${s.lane}`} aria-labelledby={`rd-f-${s.lane}`}>
                <h3 id={`rd-f-${s.lane}`}>{s.label}</h3>
                <Topics stage={s} selId={selId} {...rest} />
              </section>
            ))}
        </section>
      ))}
      <svg className="rd-lines" aria-hidden="true">
        {lines.map((l) => (
          <g key={l.key} className={l.kind === "helps" ? "is-helps" : undefined}>
            <path d={l.d} />
            <circle cx={l.x2} cy={l.y2} r="3.5" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function Roadmap({ index, variant, onNavigate, focus }) {
  const [selId, setSelId] = useState(() => (focus && index.byId.has(focus) ? focus : null));
  const [edge, setEdge] = useState(null);
  const [pathTarget, setPathTarget] = useState(null);
  const [q, setQ] = useState("");
  const rootRef = useRef(null);
  const asideRef = useRef(null);

  const stages = useMemo(() => buildStages(index), [index]);
  const lit = useMemo(() => highlight(index, selId), [index, selId]);
  const hits = useMemo(() => (q.trim() ? new Set(searchConcepts(index, q, 100)) : null), [index, q]);
  const pathIds = useMemo(() => (pathTarget ? rescuePath(index, pathTarget) : []), [index, pathTarget]);
  const labelOf = useCallback((lane) => index.lanes.get(lane)?.label || lane, [index]);

  const select = useCallback((id) => {
    setEdge(null);
    setSelId(id);
    if (!id) setPathTarget(null);
  }, []);

  /** Picked from the details, so the topic may be off screen. */
  const jump = useCallback(
    (id) => {
      select(id);
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      rootRef.current?.querySelector(`[data-topic="${id}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    },
    [select],
  );

  const close = useCallback(() => {
    const id = selId;
    select(null);
    rootRef.current?.querySelector(`[data-topic="${id}"]`)?.focus({ preventScroll: true });
  }, [select, selId]);

  // Opened from a link or another view: bring the topic on screen.
  useEffect(() => {
    if (selId) rootRef.current?.querySelector(`[data-topic="${selId}"]`)?.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the view opens
  }, []);

  useEffect(() => {
    if (!selId) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selId, close]);

  useEffect(() => {
    asideRef.current?.querySelector(".rd-aside-scroll")?.scrollTo(0, 0);
    const url = new URL(window.location.href);
    if (selId) url.searchParams.set("focus", selId);
    else url.searchParams.delete("focus");
    window.history.replaceState({}, "", url);
  }, [selId]);

  const shared = { stages, selId, lit, hits, onSelect: select };
  return (
    <div className={`rm-root rd-root${selId ? " has-aside" : ""}`} ref={rootRef} data-testid={`rd-${variant}`}>
      <div className="rm-toolbar">
        <div className="rm-search">
          <Search size={14} aria-hidden />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); if (selId) select(null); }} onKeyDown={(e) => { if (e.key === "Enter" && hits?.size) { jump([...hits][0]); setQ(""); } }} placeholder="Find a topic" aria-label="Find a topic" />
        </div>
        <p className="rd-hint" role="status">
          {hits
            ? `${hits.size} ${hits.size === 1 ? "topic" : "topics"} found${hits.size ? ". Enter opens the best match." : ""}`
            : lit
              ? `${lit.steps.size ? "Numbered topics come first, in order" : "Nothing earlier is needed"}. ${lit.next.size ? `${lit.next.size} marked next.` : ""}`
              : `${variant === "board" ? "Read left to right" : "Start at the top and work down"}, or pick a topic to see its formulas and what it needs.`}
        </p>
      </div>
      <div className="rd-layout">
        {variant === "board" ? <Board index={index} {...shared} /> : <Spine labelOf={labelOf} onNavigate={onNavigate} {...shared} />}
        {selId ? (
          <aside className="rd-aside" ref={asideRef} aria-label={`${index.byId.get(selId).title} details`}>
            <div className="rd-aside-scroll">
              {pathTarget ? (
                <PathTray index={index} target={pathTarget} ids={pathIds} onSelect={jump} onClose={() => setPathTarget(null)} />
              ) : null}
              {edge ? (
                <EdgePanel index={index} edge={edge} onSelect={jump} onClose={() => setEdge(null)} />
              ) : (
                <ConceptPanel key={selId} index={index} id={selId} onSelect={jump} onSelectEdge={setEdge} onRescue={setPathTarget} onNavigate={onNavigate} onClose={close} />
              )}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
