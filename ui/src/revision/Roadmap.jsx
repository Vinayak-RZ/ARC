import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lessonForTopic, topicPaths } from "./topicArt.js";
import { FormulaList } from "./Formulas.jsx";
import { useConfidence } from "./useRevision.js";
import { useForms } from "../solve/useForms.js";
import { useStageTopBar } from "../bcSubject.js";
import "./roadmap-bc.css";

/* Faithful React port of design-system/colour-and-wire/map.html.
   Nine stacked full-width subject bands on ONE continuous snaking wire with
   white circular topic nodes, custom SVG icons, Arc drag token, prerequisite
   highlighting, and sticky bottom bar. */

const AREA_ORDER = ["maths", "electronics", "signals", "circuits", "control", "machines", "measure", "power", "pe"];
const SUN = "#ffc53d";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const svgEl = (tag, attrs = {}, parent) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};

const sayText = (t = "") =>
  String(t)
    .replace(/d2delta\/dt2/g, "d²δ/dt²")
    .replace(/\(delta\)/g, "(δ)")
    .replace(/\b(omega|phi|lambda|alpha|pi)\b/g, (w) => ({ omega: "ω", phi: "φ", lambda: "λ", alpha: "α", pi: "π" })[w])
    .replace(/\bj ω/g, "jω")
    .replace(/\bk φ/g, "kφ")
    .replace(/\broot 3\b/g, "√3")
    .replace(/\b(ω|φ) (?=[ω=LC])/g, "$1");

/** The app scrolls its workspace, not the window. */
const scrollPage = (el, dy) => (el?.closest(".product-workspace") || window).scrollBy(0, dy);

export function Roadmap({ index, onNavigate, focus }) {
  const { map: conf = {}, set: setLevel } = useConfidence();
  const { forms } = useForms();
  const pageRef = useRef(null);
  const lanesRef = useRef(null);
  const wireRef = useRef(null);
  const arcRef = useRef(null);

  const [query, setQuery] = useState("");
  const [goal, setGoal] = useState(null);
  const [at, setAt] = useState(0);
  const [wide, setWide] = useState(false);
  const [toured, setToured] = useState(false);

  const syncBar = useStageTopBar("maths");
  useEffect(() => syncBar(), [syncBar]);

  const model = useMemo(() => {
    const concepts = [...index.byId.values()];
    const needsOf = (id) => (index.inn.get(id) || []).filter((e) => e.kind === "needs").map((e) => e.from);
    const opensOf = (id) => (index.out.get(id) || []).filter((e) => e.kind === "needs").map((e) => e.to);

    const left = concepts
      .map((c, i) => [c, i])
      .sort((a, b) => (a[0].sem ?? 9) - (b[0].sem ?? 9) || a[1] - b[1])
      .map((x) => x[0].id);
    const rank = new Map();
    while (left.length) {
      const idx = left.findIndex((id) => needsOf(id).every((n) => rank.has(n)));
      rank.set(left.splice(Math.max(0, idx), 1)[0], rank.size);
    }

    const presentLanes = AREA_ORDER.filter((l) => index.lanes.has(l) || concepts.some((c) => c.lane === l));
    const extraLanes = [...index.lanes.keys()].filter((l) => !presentLanes.includes(l));
    const allLaneIds = [...presentLanes, ...extraLanes];

    const lanes = allLaneIds
      .map((l) => ({
        id: l,
        label: index.lanes.get(l)?.label || l,
        list: concepts
          .filter((c) => c.lane === l)
          .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
          .map((c) => c.id),
      }))
      .filter((x) => x.list.length > 0);

    const study = lanes.flatMap((x) => x.list);
    const place = new Map(study.map((id, i) => [id, i]));
    const reach = (id, step) => {
      const seen = new Set();
      const walk = (x) =>
        step(x).forEach((n) => {
          if (!seen.has(n)) {
            seen.add(n);
            walk(n);
          }
        });
      walk(id);
      return seen;
    };
    const pathTo = (id) => [...reach(id, needsOf), id].sort((a, b) => (place.get(a) ?? 0) - (place.get(b) ?? 0));
    return { lanes, study, place, needsOf, opensOf, reach, pathTo };
  }, [index]);

  const knownSet = useMemo(() => {
    const s = new Set();
    for (const id of model.study) {
      if (conf[id] === "solid") s.add(id);
    }
    return s;
  }, [conf, model.study]);

  const trip = useMemo(() => (goal ? model.pathTo(goal) : []), [goal, model]);

  const wireStateRef = useRef({
    full: null,
    len: 0,
    spot: [],
    samples: [],
    hots: [],
    place: 0,
    anim: 0,
    at: 0,
    goal: null,
    trip: [],
  });

  const updateHot = useCallback(() => {
    const ws = wireStateRef.current;
    const g = ws.goal;
    const tr = ws.trip;
    if (!ws.hots.length || !ws.spot.length) return;
    const a0 = g && tr.length ? ws.spot[model.place.get(tr[0])]?.s ?? 0 : 0;
    const b0 = g ? Math.min(ws.place, ws.spot[model.place.get(g)]?.s ?? 0) : 0;
    for (const [p, a, b, d] of ws.hots) {
      const x = Math.max(a, a0);
      const y = Math.min(b, b0);
      if (y - x > 1) {
        p.setAttribute("d", d);
        p.setAttribute("stroke-dasharray", `0 ${x} ${y - x} ${ws.len}`);
      } else {
        p.removeAttribute("d");
      }
    }
  }, [model.place]);

  const putArc = useCallback(
    (s, skipAt = false) => {
      const ws = wireStateRef.current;
      const arc = arcRef.current;
      if (!ws.full || !arc || !ws.spot.length) return;
      ws.place = clamp(s, 0, ws.len);
      const p = ws.full.getPointAtLength(ws.place);
      arc.style.transform = `translate(${p.x}px,${p.y}px)`;
      if (!skipAt && !ws.goal) {
        let best = 0;
        for (let i = 0; i < ws.spot.length; i++) {
          if (Math.abs(ws.spot[i].s - ws.place) < Math.abs(ws.spot[best].s - ws.place)) best = i;
        }
        if (best !== ws.at) {
          ws.at = best;
          setAt(best);
        }
      }
      if (ws.goal) updateHot();
    },
    [updateHot],
  );

  // Build snaking SVG wire across all 9 subject bands
  useEffect(() => {
    const page = pageRef.current;
    const lanesEl = lanesRef.current;
    const root = wireRef.current;
    if (!page || !lanesEl || !root || !model.lanes.length) return undefined;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastW = 0;
    let beads = [];
    let raf = 0;

    const build = () => {
      const W = page.clientWidth;
      if (W < 100) return;
      lastW = W;
      const sm = W <= 720;
      const cols = sm ? 3 : W < 1180 ? 4 : 6;
      const ROW = sm ? 156 : 158;
      const dot = sm ? 35 : 44;
      const R = 24;
      root.replaceChildren();
      const ws = wireStateRef.current;
      ws.hots = [];
      ws.spot = [];

      let d = "";
      let back = false;
      let x0 = sm ? 14 : 40;
      let x1 = sm ? W - 14 : W - 25;
      const tops = [];
      const P = page.getBoundingClientRect().top;

      model.lanes.forEach(({ list }, li) => {
        const sec = lanesEl.children[li];
        const area = sec?.querySelector(".cw-map-stops");
        if (!sec || !area) return;
        const rows = Math.ceil(list.length / cols);
        const per = Array.from({ length: rows }, (_, r) => Math.floor(list.length / rows) + (r < list.length % rows ? 1 : 0));
        area.style.height = `${rows * ROW + (sm ? 26 : 62)}px`;
        const b = area.getBoundingClientRect();
        const left = b.left - page.getBoundingClientRect().left;
        const w = b.width;
        x0 = sm ? 14 : left - 14;
        x1 = sm ? W - 14 : W - 25;
        tops.push(sec.getBoundingClientRect().top - P);
        let i = 0;
        per.forEach((n, r) => {
          const y = b.top - P + (sm ? 4 : 36) + dot + r * ROW;
          const cw = w / n;
          const from = back ? x1 : x0;
          const to = back ? x0 : x1;
          const s = back ? -1 : 1;
          if (!d) d = `M${from} ${tops[0] - 10}V${y - R}`;
          else d += `V${y - R}`;
          d += `Q${from} ${y} ${from + s * R} ${y}H${to - s * R}Q${to} ${y} ${to} ${y + R}`;
          for (let k = 0; k < n; k++, i++) {
            const c = back ? n - 1 - k : k;
            const x = left + cw * (c + 0.5);
            const btn = area.children[i];
            if (btn) {
              const bw = Math.min(cw - 6, 190);
              btn.style.left = `${x - left - bw / 2}px`;
              btn.style.top = `${y - dot - (b.top - P)}px`;
              btn.style.width = `${bw}px`;
            }
            ws.spot.push({ x, y, s: 0 });
          }
          back = !back;
        });
      });

      const last = lanesEl.getBoundingClientRect().bottom - P;
      const gy = last - (sm ? 260 : 190);
      const gx = back ? x1 : x0;
      const fullPath = svgEl("path", { d: `${d}V${gy}`, fill: "none" }, root);
      const len = fullPath.getTotalLength();
      ws.full = fullPath;
      ws.len = len;
      root.setAttribute("viewBox", `0 0 ${W} ${page.scrollHeight}`);

      const samples = [];
      for (let s = 0; s <= len; s += 6) {
        const pt = fullPath.getPointAtLength(s);
        samples.push([pt.x, pt.y, s]);
      }
      ws.samples = samples;
      ws.spot.forEach((p) => {
        let best = 1e9;
        for (const [x, y, s] of samples) {
          const q = Math.abs(x - p.x) + Math.abs(y - p.y) * 3;
          if (q < best) {
            best = q;
            p.s = s;
          }
        }
      });

      tops.push(last);
      const cuts = tops.map((t, i) => (i ? samples.find((p) => p[1] >= t - 3)?.[2] ?? len : 0));
      const g = svgEl("g", {}, root);
      const pathD = fullPath.getAttribute("d");
      model.lanes.forEach((_, i) => {
        const cs = getComputedStyle(lanesEl.children[i]);
        const a = cuts[i];
        const b = cuts[i + 1];
        svgEl(
          "path",
          {
            class: "w",
            stroke: cs.getPropertyValue("--on").trim() || "#fff",
            d: pathD,
            "stroke-dasharray": `0 ${a} ${b - a} ${len}`,
            style: "stroke-linecap:butt",
          },
          g,
        );
        const hotEl = svgEl("path", { class: "hot", stroke: cs.getPropertyValue("--hi").trim() || SUN }, g);
        ws.hots.push([hotEl, a, b, pathD]);
      });

      svgEl(
        "path",
        {
          class: "w",
          stroke: "#fff",
          d: `M${gx - 26 + (sm ? 16 : 0)} ${gy}h${sm ? 36 : 52}M${gx - (sm ? 5 : 16)} ${gy + 13}h${sm ? 20 : 32}M${gx - (sm ? 0 : 6)} ${gy + 26}h${sm ? 8 : 12}`,
        },
        g,
      );

      beads = model.lanes.map(({ id }, i) => {
        const clipId = `cw-map-band-${i}`;
        const y = i ? tops[i] : 0;
        const cp = svgEl("clipPath", { id: clipId }, g);
        svgEl("rect", { x: 0, y, width: W, height: Math.max(0, tops[i + 1] - y) }, cp);
        return svgEl(
          "path",
          {
            class: "beads",
            "clip-path": `url(#${clipId})`,
            d: pathD,
            stroke: id === "power" ? "#fff" : SUN,
            "stroke-dasharray": `0 ${sm ? 90 : 130}`,
          },
          g,
        );
      });

      const targetId = ws.goal || model.study[ws.at];
      const targetIdx = model.place.get(targetId) ?? 0;
      putArc(ws.spot[targetIdx]?.s ?? 0, true);
      updateHot();
    };

    build();
    const ro = new ResizeObserver(() => {
      if (page.clientWidth !== lastW) build();
    });
    ro.observe(page);
    document.fonts?.ready?.then(build);

    if (!calm) {
      const t0 = performance.now();
      const loop = (now) => {
        const t = (now - t0) / 1000;
        beads.forEach((b) => b.setAttribute("stroke-dashoffset", (-t * 36).toFixed(1)));
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [model, putArc, updateHot]);

  const goTopic = useCallback(
    (id) => {
      const ws = wireStateRef.current;
      cancelAnimationFrame(ws.anim);
      setQuery("");
      if (!id) {
        ws.goal = null;
        ws.trip = [];
        setGoal(null);
        updateHot();
        return;
      }
      const tr = model.pathTo(id);
      ws.goal = id;
      ws.trip = tr;
      const idx = model.place.get(id) ?? 0;
      ws.at = idx;
      setGoal(id);
      setAt(idx);
      setToured(true);

      const a = ws.spot[model.place.get(tr[0])]?.s ?? 0;
      const b = ws.spot[idx]?.s ?? 0;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const seeY = (y, k = 1) => {
        const page = pageRef.current;
        if (!page) return;
        const want = window.innerHeight * 0.42;
        const d = y + page.getBoundingClientRect().top - want;
        if (Math.abs(d) > 40) scrollPage(pageRef.current, d * k);
      };
      if (calm || !ws.full) {
        putArc(b, true);
        if (ws.spot[idx]) seeY(ws.spot[idx].y);
        return;
      }
      const t0 = performance.now();
      const ms = Math.min(3200, 550 + Math.abs(b - a) * 0.5);
      putArc(a, true);
      let free = false;
      const stop = () => { free = true; };
      window.addEventListener("wheel", stop, { once: true, passive: true });
      window.addEventListener("touchstart", stop, { once: true, passive: true });
      const step = (now) => {
        const k = clamp((now - t0) / ms, 0, 1);
        const e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2;
        putArc(a + (b - a) * e, true);
        if (!free && ws.full) seeY(ws.full.getPointAtLength(ws.place).y, 0.16);
        if (k < 1) ws.anim = requestAnimationFrame(step);
      };
      ws.anim = requestAnimationFrame(step);
    },
    [model, putArc, updateHot],
  );

  // The chosen topic stays in the address, so a reload or a shared link comes back to it.
  const hadGoal = useRef(false);
  useEffect(() => {
    if (!goal && !hadGoal.current) return;
    hadGoal.current = Boolean(goal);
    const url = new URL(window.location.href);
    if (goal) url.searchParams.set("focus", goal);
    else url.searchParams.delete("focus");
    window.history.replaceState(window.history.state, "", url);
  }, [goal]);

  // "Builds on" on a course page links to a whole lane.
  useEffect(() => {
    if (!focus?.startsWith("lane:")) return;
    lanesRef.current?.querySelector(`[data-subject="${CSS.escape(focus.slice(5))}"]`)?.scrollIntoView();
  }, [focus]);

  // Respect incoming focus prop (e.g. from SubjectPage topic link)
  useEffect(() => {
    if (focus && index.byId.has(focus)) {
      const id = setTimeout(() => goTopic(focus), 80);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [focus, index.byId, goTopic]);

  // Drag Arc token along the continuous wire
  useEffect(() => {
    const arc = arcRef.current;
    const page = pageRef.current;
    if (!arc || !page) return undefined;

    const onDown = (e) => {
      e.preventDefault();
      arc.focus({ preventScroll: true });
      arc.setPointerCapture(e.pointerId);
      cancelAnimationFrame(wireStateRef.current.anim);
      if (wireStateRef.current.goal) goTopic(null);
      setToured(true);
    };
    const onMove = (e) => {
      if (!arc.hasPointerCapture(e.pointerId)) return;
      const r = page.getBoundingClientRect();
      const x = e.clientX - r.left - 30;
      const y = e.clientY - r.top + 34;
      let best = 1e9;
      let s = wireStateRef.current.place;
      for (const p of wireStateRef.current.samples) {
        const q = (p[0] - x) ** 2 + (p[1] - y) ** 2;
        if (q < best) {
          best = q;
          s = p[2];
        }
      }
      putArc(s);
      if (e.clientY > window.innerHeight * 0.7) scrollPage(pageRef.current, 10);
      else if (e.clientY < 110) scrollPage(pageRef.current, -10);
    };
    const onUp = () => {
      const ws = wireStateRef.current;
      if (ws.spot[ws.at]) putArc(ws.spot[ws.at].s, true);
    };
    const onKey = (e) => {
      const ws = wireStateRef.current;
      const next = {
        ArrowRight: ws.at + 1,
        ArrowDown: ws.at + 1,
        ArrowLeft: ws.at - 1,
        ArrowUp: ws.at - 1,
        Home: 0,
        End: model.study.length - 1,
      }[e.key];
      if (next == null) return;
      e.preventDefault();
      if (ws.goal) goTopic(null);
      const idx = clamp(next, 0, model.study.length - 1);
      ws.at = idx;
      setAt(idx);
      setToured(true);
      if (ws.spot[idx]) {
        putArc(ws.spot[idx].s, true);
        const d = ws.spot[idx].y + page.getBoundingClientRect().top - window.innerHeight * 0.42;
        if (Math.abs(d) > 40) scrollPage(pageRef.current, d);
      }
    };
    arc.addEventListener("pointerdown", onDown);
    arc.addEventListener("pointermove", onMove);
    arc.addEventListener("pointerup", onUp);
    arc.addEventListener("keydown", onKey);
    return () => {
      arc.removeEventListener("pointerdown", onDown);
      arc.removeEventListener("pointermove", onMove);
      arc.removeEventListener("pointerup", onUp);
      arc.removeEventListener("keydown", onKey);
    };
  }, [goTopic, model.study.length, putArc]);

  // Escape closes expanded formulas or active route
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (wide) setWide(false);
        else if (goal) goTopic(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wide, goal, goTopic]);

  const activeId = goal || model.study[at] || model.study[0];
  const active = activeId ? index.byId.get(activeId) : null;
  const activeLesson = activeId ? lessonForTopic(activeId) : null;
  const solver = (forms || []).find((f) => f.topic === activeId);
  const firstCount = activeId ? model.reach(activeId, model.needsOf).size : 0;
  const qNorm = query.trim().toLowerCase();

  const toggleKnown = (id, checked) => {
    if (!id) return;
    if (checked) {
      [id, ...model.reach(id, model.needsOf)].forEach((x) => setLevel(x, "solid"));
    } else {
      [id, ...model.reach(id, model.opensOf)].forEach((x) => setLevel(x, null));
    }
    setToured(true);
  };

  const handleNext = () => {
    const id = model.study.find((x) => !knownSet.has(x) && model.needsOf(x).every((n) => knownSet.has(n)));
    if (id) goTopic(id);
  };

  return (
    <div className={`cw-map${goal ? " trip" : ""}${toured || knownSet.size ? " toured" : ""}`} ref={pageRef}>
      <section className="cw-map-open" data-subject="maths">
        <div className="cw-map-open-in">
          <h1>Your whole degree on one wire.</h1>
          <div className="cw-map-look">
            <input
              type="search"
              value={query}
              placeholder="Find a topic"
              aria-label="Find a topic"
              onChange={(e) => {
                setQuery(e.target.value);
                if (goal) goTopic(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && qNorm) {
                  const hit = model.study.find((id) => index.byId.get(id)?.title.toLowerCase().includes(qNorm));
                  if (hit) goTopic(hit);
                }
              }}
            />
            <button type="button" className="cw-map-btn" onClick={handleNext}>
              What next?
            </button>
          </div>
        </div>
      </section>

      <div ref={lanesRef}>
        {model.lanes.map(({ id: laneId, label, list }) => (
          <section key={laneId} className="cw-map-lane" data-subject={laneId}>
            <h2>
              {label}
              <small>{list.length} topics</small>
            </h2>
            <div className="cw-map-stops">
              {list.map((topicId) => {
                const t = index.byId.get(topicId);
                const art = topicPaths(topicId);
                const stepIdx = trip.indexOf(topicId);
                const isStep = Boolean(goal && stepIdx >= 0);
                const isGoal = topicId === goal;
                const isKnown = knownSet.has(topicId);
                const isMiss = Boolean(!goal && qNorm && !t?.title.toLowerCase().includes(qNorm));
                const cls = [
                  "cw-map-stop",
                  isStep ? "step" : "",
                  isGoal ? "goal" : "",
                  isKnown ? "known" : "",
                  isMiss ? "miss" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={topicId}
                    type="button"
                    className={cls}
                    data-id={topicId}
                    aria-pressed={isGoal}
                    onClick={() => goTopic(topicId === goal ? null : topicId)}
                  >
                    <i>
                      <svg viewBox="0 0 64 44" aria-hidden="true">
                        {art.map((p, k) => (
                          <path key={k} d={p} />
                        ))}
                      </svg>
                    </i>
                    <span>{t?.title}</span>
                    {isStep && !isGoal ? <em>{stepIdx + 1}</em> : null}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <svg id="cw-map-wire" ref={wireRef} aria-hidden="true" />
      <div
        id="cw-map-arc"
        ref={arcRef}
        role="slider"
        tabIndex={0}
        aria-label="Arc's place on the wire"
        aria-valuemin={1}
        aria-valuemax={model.study.length}
        aria-valuenow={at + 1}
        aria-valuetext={active?.title || ""}
      >
        <b>
          <img src="/arc-icon.png" alt="" />
        </b>
        <span>Drag me</span>
      </div>

      {active ? (
        <aside className={`cw-map-sheet${wide ? " is-wide" : ""}`} data-subject={active.lane} aria-live="polite" aria-label="About this stop">
          <div className="cw-map-sheet-in">
            <div>
              <p className="of">
                {index.lanes.get(active.lane)?.label || active.lane},{" "}
                {firstCount ? `${firstCount} ${firstCount === 1 ? "topic" : "topics"} first` : "needs nothing earlier"}
              </p>
              <h3>{active.title}</h3>
            </div>
            <div className="cw-map-sheet-acts">
              <label>
                <input
                  type="checkbox"
                  checked={knownSet.has(active.id)}
                  onChange={(e) => toggleKnown(active.id, e.target.checked)}
                />
                I know this
              </label>
              {goal ? (
                <button type="button" className="cw-map-link" onClick={() => goTopic(null)}>
                  Whole wire
                </button>
              ) : firstCount ? (
                <button type="button" className="cw-map-link" onClick={() => goTopic(active.id)}>
                  Show the way here
                </button>
              ) : null}
              <button
                type="button"
                className="cw-map-link"
                aria-expanded={wide}
                onClick={() => setWide((w) => !w)}
              >
                {wide ? "Less" : "Formulas"}
              </button>
              {activeLesson ? (
                <button
                  type="button"
                  className="cw-map-btn"
                  onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: activeLesson.id })}
                >
                  Open lesson, {activeLesson.minutes} min
                </button>
              ) : null}
              {solver ? (
                <button
                  type="button"
                  className="cw-map-link"
                  onClick={() => onNavigate?.({ view: "solve", focus: solver.practice ? `practice-${solver.id}` : solver.id })}
                >
                  {solver.practice ? "Practise" : "Solve"}: {solver.title}
                </button>
              ) : null}
            </div>
            {wide ? (
              <div className="cw-map-more">
                <div className="cw-map-side">
                  <div className="cw-map-inshort">
                    <h4>In short</h4>
                    <p>{sayText(active.idea || active.remember || "")}</p>
                  </div>
                  {(model.needsOf(active.id).length || model.opensOf(active.id).length) ? (
                    <div className="cw-map-jumps">
                      {model.needsOf(active.id).length ? (
                        <div className="cw-map-jump-group">
                          <span className="cw-map-jump-label">Needs first</span>
                          <div className="cw-map-chips">
                            {model.needsOf(active.id).map((id) => {
                              const t = index.byId.get(id);
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  className="cw-map-chip"
                                  data-subject={t?.lane || active.lane}
                                  onClick={() => goTopic(id)}
                                >
                                  {t?.title || id}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                      {model.opensOf(active.id).length ? (
                        <div className="cw-map-jump-group">
                          <span className="cw-map-jump-label">Opens up</span>
                          <div className="cw-map-chips">
                            {model.opensOf(active.id).map((id) => {
                              const t = index.byId.get(id);
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  className="cw-map-chip"
                                  data-subject={t?.lane || active.lane}
                                  onClick={() => goTopic(id)}
                                >
                                  {t?.title || id}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="cw-map-fx">
                  <h4>
                    Formulas
                    {active.formulas?.length ? <small>{active.formulas.length}</small> : null}
                  </h4>
                  {active.formulas?.length ? (
                    <FormulaList formulas={active.formulas} />
                  ) : (
                    <p>No formulas listed for this topic.</p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
