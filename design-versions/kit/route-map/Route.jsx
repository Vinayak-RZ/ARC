import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import "../explore/kit/explore.css";
import "./route.css";
import { ArcMascot } from "../mascot/index.js";
import { AreaPicture } from "./AreaPicture.jsx";
import { isFinished, LessonArt, lessonById, lessonsForTopic, startedLessons, useDone } from "./lessons.js";
import { columnsFor, nearest, pointAt, ROW, stopsOf, wire } from "./route.js";
import { stageLesson } from "./roadmap.js";

const calm = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const nameOf = (stop) => (stop.topic ? stop.topic.title : stop.stage.label);

const Stop = memo(function Stop({ stop, x, y, w, order, state, step, onSelect }) {
  const { topic, stage } = stop;
  const style = { width: w, transform: `translate(${x - w / 2}px, ${y}px)`, "--i": order };
  if (!topic) {
    return (
      <h2 className={`rt-area lane-${stage.lane}${state}`} style={style}>
        <span className="rt-area-ring"><AreaPicture lane={stage.lane} /></span>
        <span className="rt-name">{stage.label}</span>
      </h2>
    );
  }
  const art = lessonsForTopic(topic.id)[0]?.art;
  return (
    <div className={`rt-stop lane-${stage.lane}${state}`} style={style}>
      <button type="button" className={`rd-topic${state}`} data-topic={topic.id} aria-pressed={state.includes("is-selected")} onClick={() => onSelect(state.includes("is-selected") ? null : topic.id)}>
        <span className="rt-ring">
          {art ? <LessonArt art={art} /> : <i />}
          {step ? <span className="rd-step"><span className="visually-hidden">Step </span>{step}</span> : null}
        </span>
        <span className="rt-name">{topic.title}</span>
        {state.includes("is-next") ? <span className="visually-hidden">next</span> : null}
      </button>
    </div>
  );
});

/** What is at the stop where Arc stands. It changes while Arc is dragged. */
export function StopCard({ stop, labelOf, onOpen, onNavigate }) {
  const done = useDone();
  const { stage, topic } = stop;
  const lesson = topic ? lessonsForTopic(topic.id)[0] : stageLesson(stage, lessonsForTopic, (id) => isFinished(done, id));
  return (
    <div className={`rt-card lane-${stage.lane}`} data-testid="rt-card">
      <div className="rt-card-art">{topic && lesson ? <LessonArt art={lesson.art} /> : <AreaPicture lane={stage.lane} />}</div>
      <p className="rt-card-area">{topic ? stage.label : `Area ${stage.n} of 9 · ${stage.topics.length} topics`}</p>
      <h2>{nameOf(stop)}</h2>
      <p>{topic ? topic.idea : stage.buildsOn.length ? `Builds on ${stage.buildsOn.map(labelOf).join(", ")}.` : "Needs nothing earlier, so you can start here."}</p>
      {topic ? (
        <button type="button" className="button-primary" onClick={() => onOpen(topic.id)}>
          Formulas and how to get here
        </button>
      ) : null}
      {lesson ? (
        <button type="button" className="rv-link rt-card-try" onClick={() => onNavigate({ view: "learn", tab: "explore", focus: lesson.id })}>
          Try it: {lesson.title}, {lesson.minutes} min <ArrowRight size={14} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

/** One wire through the whole degree. Arc can be dragged along it, and rides to the topic you pick. */
export function Route({ stages, selId, lit, hits, onSelect, onStop }) {
  const ref = useRef(null);
  const robot = useRef(null);
  const place = useRef(0);
  const ride = useRef(0);
  const [width, setWidth] = useState(0);
  const done = useDone();
  const stops = useMemo(() => stopsOf(stages), [stages]);
  const indexOf = useMemo(() => new Map(stops.map((s, i) => [s.key, i])), [stops]);
  const [at, setAt] = useState(() => {
    const topic = lessonById(startedLessons(done)[0])?.topics?.[0];
    return indexOf.get(topic) ?? 0;
  });
  const [held, setHeld] = useState(false);
  const cols = columnsFor(width || 720);
  const cw = (width || 720) / cols;

  useLayoutEffect(() => {
    const measure = () => setWidth(ref.current?.clientWidth || 0);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const moveTo = useCallback(
    (t) => {
      place.current = t;
      const p = pointAt(t, cols, cw);
      if (robot.current) robot.current.style.transform = `translate(${p.x}px, ${p.y}px)`;
      setAt(Math.round(t));
    },
    [cols, cw],
  );

  // A new width moves the stops, so Arc moves with them.
  useLayoutEffect(() => moveTo(Math.round(place.current || at)), [moveTo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pick a topic: Arc rides there from the first thing it needs, and lights each step on the way.
  const steps = useMemo(() => (lit ? [...lit.steps.keys()].map((id) => indexOf.get(id)).sort((a, b) => a - b) : []), [lit, indexOf]);
  const target = selId ? indexOf.get(selId) : null;
  const from = target == null ? null : Math.min(steps[0] ?? target, target);
  useEffect(() => {
    cancelAnimationFrame(ride.current);
    if (target == null) return undefined;
    if (calm() || from === target) {
      moveTo(target);
      return undefined;
    }
    const began = performance.now();
    const lasts = Math.min(3200, 700 + 60 * (target - from));
    const tick = (now) => {
      const f = Math.max(0, Math.min(1, (now - began) / lasts));
      moveTo(from + (target - from) * (f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f)));
      if (f < 1) ride.current = requestAnimationFrame(tick);
    };
    ride.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(ride.current);
  }, [target, from, moveTo]);

  useEffect(() => onStop(stops[at]), [at, stops, onStop]);

  function drag(e) {
    const box = ref.current.getBoundingClientRect();
    const zoom = ref.current.currentCSSZoom || 1; // the text size setting zooms the page
    moveTo(nearest((e.clientX - box.left) / zoom, (e.clientY - box.top) / zoom, cols, cw, stops.length));
  }
  function onKeyDown(e) {
    const go = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: stops.length - 1 }[e.key];
    if (go != null) {
      e.preventDefault();
      moveTo(Math.max(0, Math.min(stops.length - 1, go)));
      robot.current.scrollIntoView({ block: "nearest" });
    } else if ((e.key === "Enter" || e.key === " ") && stops[at].topic) {
      e.preventDefault();
      onSelect(stops[at].topic.id);
    }
  }

  const rows = Math.ceil(stops.length / cols);
  const heads = stops.flatMap((s, i) => (s.topic ? [] : [i]));
  const riding = target != null;
  return (
    <div className={`rt${riding ? " is-riding" : ""}${held ? " is-held" : ""}`} ref={ref} style={{ height: rows * ROW }}>
      <svg className="rt-wires" aria-hidden="true">
        {heads.map((a, i) => (
          <path key={a} className={`lane-${stops[a].stage.lane}`} style={{ "--i": i }} pathLength="1" d={wire(a, heads[i + 1] ?? stops.length - 1, cols, cw)} />
        ))}
        {riding && at > from ? <path className="rt-ridden" d={wire(from, Math.min(at, target), cols, cw)} /> : null}
      </svg>
      {riding ? null : (
        <div className="rt-current" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ offsetPath: `path("${wire(0, stops.length - 1, cols, cw)}")`, animationDelay: `${-i * 8}s` }} />
          ))}
        </div>
      )}
      {stops.map((stop, i) => {
        const p = pointAt(i, cols, cw);
        const id = stop.topic?.id;
        const step = id && lit?.steps.get(id);
        const state = id && id === selId ? " is-selected" : step ? (i <= at ? " is-step" : " is-dim") : id && lit?.next.has(id) ? " is-next" : lit ? " is-dim" : hits && !(id && hits.has(id)) ? " is-dim" : i === at ? " is-here" : "";
        return <Stop key={stop.key} stop={stop} x={p.x} y={p.y - 40} w={cw - 12} order={i} state={state} step={step && i <= at ? step : null} onSelect={onSelect} />;
      })}
      <div
        ref={robot}
        className="rt-arc"
        role="slider"
        tabIndex={0}
        aria-label="Arc's place on the route"
        aria-valuemin={1}
        aria-valuemax={stops.length}
        aria-valuenow={at + 1}
        aria-valuetext={nameOf(stops[at])}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          cancelAnimationFrame(ride.current);
          e.currentTarget.setPointerCapture(e.pointerId);
          if (selId) onSelect(null);
          setHeld(true);
        }}
        onPointerMove={(e) => held && drag(e)}
        onPointerUp={() => {
          setHeld(false);
          moveTo(Math.round(place.current));
        }}
        onPointerCancel={() => setHeld(false)}
      >
        <span className="rt-arc-body"><ArcMascot size={44} label="" mode="ambient" /></span>
        <span className="rt-arc-tip" aria-hidden="true">{held ? nameOf(stops[at]) : "Drag me"}</span>
      </div>
    </div>
  );
}
