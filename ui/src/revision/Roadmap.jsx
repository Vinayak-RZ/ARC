import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { LessonArt } from "../explore/ExplorePage.jsx";
import { isFinished, useDone } from "../explore/progress.js";
import { lessonsForTopic } from "../explore/registry.js";
import "./revision.css";
import "../explore/kit/explore.css";
import "./roadmap.css";
import "./roadmap-bc.css";
import { rescuePath, searchConcepts } from "./graph.js";
import { buildStages, COLUMNS, highlight, stageLesson } from "./roadmap.js";
import { ConceptPanel, EdgePanel } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";
import { SubjectPicture } from "./SubjectPictures.jsx";

function BoardTopic({ topic, selected, step, next, dim, onSelect }) {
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

function BoardTopics({ stage, selId, lit, hits, onSelect }) {
  return (
    <ul className="rd-topics">
      {stage.topics.map((t) => (
        <BoardTopic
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

/** Every topic on one page in framed groups. Selecting one draws its direct links. */
function Board({ stages, index, selId, ...rest }) {
  const ref = useRef(null);
  const [lines, setLines] = useState([]);

  const measure = useCallback(() => {
    const root = ref.current;
    if (!root || !selId) return setLines([]);
    const box = root.getBoundingClientRect();
    const scale = root.currentCSSZoom || 1;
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
                <BoardTopics stage={s} selId={selId} {...rest} />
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

/** Reworked Big colour + Live wire Roadmap:
 *  - Large live subject pictures (>=200px tall on desktop)
 *  - Plain dots for topics, big circle ONLY for the selected one
 *  - Left-to-right wire returning down the left margin
 *  - Folded lit route on selection (toggleable to show all topics)
 *  - Battery start symbol + unclipped ground ending. */
function BigColourRoadmap({ index, stages, selId, lit, hits, folded, onToggleFold, labelOf, onSelect, onNavigate }) {
  const done = useDone();
  const totalCount = index.byId.size;
  const routeSet = useMemo(() => {
    if (!selId || !lit) return null;
    return new Set([selId, ...lit.steps.keys()]);
  }, [selId, lit]);

  const showFolded = Boolean(selId && folded && routeSet);

  return (
    <ol className="rd-bc-bands">
      {stages.map((stage) => {
        const lesson = stageLesson(stage, lessonsForTopic, (id) => isFinished(done, id));
        const visibleTopics = showFolded ? stage.topics.filter((t) => routeSet.has(t.id)) : stage.topics;
        const hiddenInStage = showFolded && visibleTopics.length === 0;
        return (
          <li
            key={stage.lane}
            className="rd-bc-band"
            data-subject={stage.lane}
            aria-labelledby={`rd-${stage.lane}`}
          >
            <div className="rd-bc-band-in">
              <div className="rd-bc-return-wire" aria-hidden="true" />
              <div className="rd-bc-band-side">
                <h2 id={`rd-${stage.lane}`} className="rd-bc-stage-head">
                  <span className="rd-bc-stage-num">{stage.n}</span>
                  <span>{stage.label}</span>
                </h2>
                <p className="rd-bc-builds">
                  {stage.buildsOn.length
                    ? `Builds on ${stage.buildsOn.map(labelOf).join(", ")}`
                    : stage.n === 1
                      ? "Start here"
                      : "Needs nothing earlier"}
                </p>
                {!hiddenInStage ? <SubjectPicture lane={stage.lane} /> : null}
                {lesson ? (
                  <button
                    type="button"
                    className="rd-lesson"
                    onClick={() => onNavigate({ view: "learn", tab: "explore", focus: lesson.id })}
                  >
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

              {hiddenInStage ? (
                <p className="rd-bc-builds" style={{ paddingBlock: 12 }}>
                  Nothing from {stage.label} is needed for this route.
                </p>
              ) : (
                <ul className="rd-bc-wire-list">
                  {visibleTopics.map((topic) => {
                    const selected = topic.id === selId;
                    const step = lit?.steps.get(topic.id);
                    const next = lit?.next.has(topic.id);
                    const onRoute = Boolean(selected || step);
                    const dim = selId ? !onRoute && !next : hits ? !hits.has(topic.id) : false;
                    return (
                      <li
                        key={topic.id}
                        className={`rd-bc-topic-li${onRoute ? " is-route" : ""}${dim ? " is-dim" : ""}`}
                      >
                        <button
                          type="button"
                          className={`rd-topic${selected ? " is-selected" : step ? " is-step" : next ? " is-next" : dim ? " is-dim" : ""}`}
                          data-topic={topic.id}
                          aria-pressed={selected}
                          onClick={() => onSelect(selected ? null : topic.id)}
                        >
                          <span className="rd-bc-dot" aria-hidden="true">
                            {step ? <span className="rd-step">{step}</span> : selected ? "•" : null}
                          </span>
                          <span className="rd-bc-topic-label">
                            {topic.title}
                            {next ? <span className="rd-next">next</span> : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </li>
        );
      })}
      {showFolded ? (
        <li className="rd-bc-folded-bar">
          <span>Showing {routeSet.size} of {totalCount} topics on this route.</span>
          <button type="button" className="bc-btn is-ghost" onClick={onToggleFold}>
            Show all {totalCount} topics
          </button>
        </li>
      ) : null}
    </ol>
  );
}

export function Roadmap({ index, variant, onNavigate, focus }) {
  const initialFromHash = () => {
    if (typeof window === "undefined") return null;
    const h = window.location.hash.replace(/^#/, "");
    return h && index.byId.has(h) ? h : null;
  };
  const [selId, setSelId] = useState(() => (focus && index.byId.has(focus) ? focus : initialFromHash()));
  const [edge, setEdge] = useState(null);
  const [pathTarget, setPathTarget] = useState(null);
  const [q, setQ] = useState("");
  const [folded, setFolded] = useState(true);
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
    else setFolded(true);
  }, []);

  const jump = useCallback(
    (id) => {
      select(id);
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => {
        rootRef.current?.querySelector(`[data-topic="${id}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      }, 30);
    },
    [select],
  );

  const close = useCallback(() => {
    const id = selId;
    select(null);
    rootRef.current?.querySelector(`[data-topic="${id}"]`)?.focus({ preventScroll: true });
  }, [select, selId]);

  // Design bug fix: respond to hashchange after load!
  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace(/^#/, "");
      if (h && index.byId.has(h)) jump(h);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [index, jump]);

  useEffect(() => {
    if (selId) rootRef.current?.querySelector(`[data-topic="${selId}"]`)?.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const totalCount = index.byId.size;
  const routeCount = lit ? lit.steps.size + 1 : 0;
  const selectedConcept = selId ? index.byId.get(selId) : null;

  const firstNextTopic = useMemo(() => {
    for (const s of stages) {
      for (const t of s.topics) {
        if ((index.inn.get(t.id) || []).filter((e) => e.kind === "needs").length === 0) return t.id;
      }
    }
    return stages[0]?.topics[0]?.id || null;
  }, [index, stages]);

  if (variant === "board") {
    const shared = { stages, selId, lit, hits, onSelect: select };
    return (
      <div className={`rm-root rd-root${selId ? " has-aside" : ""}`} ref={rootRef} data-testid="rd-board">
        <div className="rm-toolbar">
          <div className="rm-search">
            <Search size={14} aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => { setQ(e.target.value); if (selId) select(null); }}
              onKeyDown={(e) => { if (e.key === "Enter" && hits?.size) { jump([...hits][0]); setQ(""); } }}
              placeholder="Find a topic"
              aria-label="Find a topic"
            />
          </div>
          <p className="rd-hint" role="status">
            {hits
              ? `${hits.size} ${hits.size === 1 ? "topic" : "topics"} found${hits.size ? ". Enter opens the best match." : ""}`
              : lit
                ? `${lit.steps.size ? "Numbered topics come first, in order" : "Nothing earlier is needed"}. ${lit.next.size ? `${lit.next.size} marked next.` : ""}`
                : "Read left to right, or pick a topic to see its formulas and what it needs."}
          </p>
        </div>
        <div className="rd-layout">
          <Board index={index} {...shared} />
          {selId ? (
            <aside className="rd-aside" ref={asideRef} aria-label={`${selectedConcept.title} details`}>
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

  return (
    <div className={`rd-bc-root${selId ? " has-aside" : ""}`} ref={rootRef} data-testid="rd-roadmap">
      <header className="rd-bc-hero">
        <div className="rd-bc-hero-in">
          <h2 className="rd-bc-hero-title">{totalCount} topics, one wire.</h2>
          <p className="rd-bc-hero-sub">
            One good order. Press a topic to see what it really needs.
          </p>
          <div className="rd-bc-toolbar">
            <label className="rd-bc-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => { setQ(e.target.value); if (selId) select(null); }}
                onKeyDown={(e) => { if (e.key === "Enter" && hits?.size) { jump([...hits][0]); setQ(""); } }}
                placeholder="Find a topic"
                aria-label="Find a topic"
              />
            </label>
            {firstNextTopic ? (
              <button type="button" className="bc-btn" onClick={() => jump(firstNextTopic)}>
                Start at the beginning
              </button>
            ) : null}
            {selId ? (
              <button type="button" className="bc-btn is-white" onClick={() => setFolded((f) => !f)}>
                {folded ? `Show all ${totalCount} topics` : `Only what it needs (${routeCount})`}
              </button>
            ) : null}
          </div>
          {/* Wire explicitly starts at a battery symbol */}
          <div className="rd-bc-battery-row">
            <svg width="88" height="44" viewBox="0 0 88 44" aria-label="Wire starts at battery">
              <line x1="16" y1="22" x2="16" y2="44" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
              <circle cx="16" cy="22" r="18" fill="#ffffff" />
              <text x="16" y="27" textAnchor="middle" fill="#1b2430" style={{ font: "800 13px Geist, sans-serif" }}>+</text>
              <line x1="34" y1="22" x2="72" y2="22" stroke="#ffd77a" strokeWidth="7" strokeLinecap="round" />
            </svg>
            <span className="rd-bc-battery-note" role="status">
              {hits
                ? `${hits.size} ${hits.size === 1 ? "topic" : "topics"} found${hits.size ? ". Press Enter to open." : ""}`
                : selectedConcept
                  ? `Showing route to ${selectedConcept.title} (${routeCount} ${routeCount === 1 ? "topic" : "topics"}).`
                  : "Wire starts here and visits every subject left to right."}
            </span>
          </div>
        </div>
      </header>

      <div className="rd-bc-layout">
        <BigColourRoadmap
          index={index}
          stages={stages}
          selId={selId}
          lit={lit}
          hits={hits}
          folded={folded}
          onToggleFold={() => setFolded((f) => !f)}
          labelOf={labelOf}
          onSelect={select}
          onNavigate={onNavigate}
        />
        {selId ? (
          <aside className="rd-aside" ref={asideRef} aria-label={`${selectedConcept.title} details`}>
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

      {/* Unclipped ending ground symbol */}
      <footer className="rd-bc-end">
        <p>{totalCount} topics mapped across {stages.length} subjects.</p>
        <svg width="84" height="58" viewBox="0 0 84 58" aria-label="Ground">
          <line x1="42" y1="0" x2="42" y2="24" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
          <circle cx="42" cy="9" r="6" fill="#ffd77a" />
          <line x1="12" y1="24" x2="72" y2="24" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
          <line x1="22" y1="38" x2="62" y2="38" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
          <line x1="33" y1="51" x2="51" y2="51" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
        </svg>
      </footer>

      {/* Compact mobile bar when a topic is selected (<=68px tall, never 170px!) */}
      {selectedConcept ? (
        <div className="rd-bc-mobile-bar">
          <div style={{ minWidth: 0 }}>
            <strong>{selectedConcept.title}</strong>
            <span>{routeCount} {routeCount === 1 ? "topic" : "topics"} on route</span>
          </div>
          <button type="button" className="bc-btn" style={{ minHeight: 38, paddingInline: 14, fontSize: 13 }} onClick={close}>
            Clear
          </button>
        </div>
      ) : null}
    </div>
  );
}
