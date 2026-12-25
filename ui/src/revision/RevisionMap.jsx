import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, useViewport } from "@xyflow/react";
import { HelpCircle, Maximize2, Minimize2, Search } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./revision.css";
import { MascotState } from "../components/MascotState.jsx";
import { bcStageColors, bcSubject, useStageTopBar } from "../bcSubject.js";
import { edgeKey, layout as computeLayout, neighbour, rescuePath, searchConcepts, subjectLens, trace } from "./graph.js";
import { edgeTypes, nodeTypes } from "./RevisionNodes.jsx";
import { ConceptPanel, EdgePanel } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";
import { useRevisionGraph } from "./useRevision.js";
import { Outline } from "./Outline.jsx";
import { Roadmap } from "./Roadmap.jsx";

const FAR_ZOOM = 0.36;
const TRAY_W = 328;

function Legend() {
  return (
    <div className="rm-legend" aria-hidden="true">
      <span><i className="rm-lg-line" /> is needed for</span>
      <span><i className="rm-lg-line is-dashed" /> also helps</span>
    </div>
  );
}

const KEYS = [
  ["/", "Search"],
  ["Arrow keys", "Up to what it needs, down to what it unlocks, left and right for neighbours"],
  ["Enter", "Open the revision path"],
  ["f", "Full screen"],
  ["r", "Revision path"],
  ["Esc", "Clear"],
];

function MapInner({ index, data, onNavigate, focus, onStageSubject }) {
  const rf = useReactFlow();
  const vp = useViewport();
  const [sel, setSel] = useState(null); // {kind:"concept", id} | {kind:"edge", edge}
  const [lens, setLens] = useState("");
  const [pathTarget, setPathTarget] = useState(null);
  const [q, setQ] = useState("");
  const [help, setHelp] = useState(false);
  const [hoverNode, setHoverNode] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [area, setArea] = useState("");
  const [full, setFull] = useState(false);
  const [ready0, setReady0] = useState(false);
  const searchRef = useRef(null);
  const canvasRef = useRef(null);
  const rootRef = useRef(null);

  const lay = useMemo(() => computeLayout(index), [index]);

  const selectedId = sel?.kind === "concept" ? sel.id : null;
  const active = useMemo(() => {
    if (selectedId) return trace(index, selectedId, "both", { depth: Infinity });
    if (lens) {
      const l = subjectLens(index, lens, 3);
      return { nodes: l.nodes, edges: l.edges, up: new Set(), down: new Set() };
    }
    return null;
  }, [index, selectedId, lens]);

  // Dynamic Big colour header & topbar: defaults to Circuits blue, shifts to active area/lens/selected concept
  const headerSubject = useMemo(() => {
    if (selectedId) return bcSubject(index.byId.get(selectedId)?.lane, "circuits");
    if (area) return bcSubject(area, "circuits");
    if (lens) {
      const subj = index.subjects.get(lens);
      return bcSubject(subj?.pack || subj?.title, "circuits");
    }
    return "circuits";
  }, [selectedId, area, lens, index]);

  const syncBar = useStageTopBar(headerSubject);
  useEffect(() => syncBar(), [syncBar]);
  useEffect(() => {
    onStageSubject?.(headerSubject);
    return () => onStageSubject?.("circuits");
  }, [headerSubject, onStageSubject]);

  const pathIds = useMemo(() => (pathTarget ? rescuePath(index, pathTarget) : []), [index, pathTarget]);
  const stepOf = useMemo(() => new Map(pathIds.map((id, i) => [id, i + 1])), [pathIds]);

  // Full screen for just the map section.
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.().catch(() => {});
  }, []);

  const prevView = useRef(null);
  const select = useCallback(
    (id, { camera = false } = {}) => {
      if (!id) {
        setSel(null);
        if (prevView.current) {
          const v = prevView.current;
          prevView.current = null;
          rf.setViewport(v, { duration: 380 });
        }
        return;
      }
      setSel({ kind: "concept", id });
      if (camera) {
        const p = lay.nodes.get(id);
        if (!p) return;
        if (!prevView.current) prevView.current = rf.getViewport();
        const z = Math.max(rf.getZoom(), 0.76);
        requestAnimationFrame(() => rf.setCenter(p.cx, p.cy, { zoom: z, duration: 360 }));
      }
    },
    [lay, rf],
  );

  // Deep link: ?focus=<concept> or ?focus=subject:<id>
  useEffect(() => {
    if (!focus || !ready0) return;
    if (focus.startsWith("subject:")) {
      const sid = focus.slice(8);
      setLens(sid);
      setSel(null);
      requestAnimationFrame(() => {
        const lensIds = [...subjectLens(index, sid, 3).nodes.keys()];
        if (lensIds.length) rf.fitView({ nodes: lensIds.map((id) => ({ id })), duration: 0, padding: 0.18, maxZoom: 0.95 });
      });
    } else if (index.byId.has(focus)) {
      setTimeout(() => select(focus, { camera: true }), 420);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, index, ready0]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedId) url.searchParams.set("focus", selectedId);
    else if (lens) url.searchParams.set("focus", `subject:${lens}`);
    else url.searchParams.delete("focus");
    window.history.replaceState({}, "", url);
  }, [selectedId, lens]);

  // ---- build React Flow nodes and edges ----
  const { nodes, edges } = useMemo(() => {
    const dimmed = (id) =>
      (Boolean(active) && !active.nodes.has(id)) ||
      (!active && Boolean(area) && index.byId.get(id).lane !== area);

    const conceptNodes = [...index.byId.values()].map((c) => {
      const p = lay.nodes.get(c.id);
      return {
        id: c.id,
        type: "concept",
        position: { x: p.x, y: p.y },
        zIndex: 4,
        draggable: false,
        data: {
          concept: c,
          r: p.r,
          state: {
            selected: c.id === selectedId,
            dim: dimmed(c.id),
            hover: hoverNode === c.id,
            hub: p.r >= 20,
            up: Boolean(active?.up?.has(c.id)),
            down: Boolean(active?.down?.has(c.id)),
            step: stepOf.get(c.id) || 0,
            inArea: p.tier >= 2,
          },
        },
      };
    });

    const restVisible = (e) => {
      if (e.kind !== "needs") return false;
      const p = lay.nodes.get(e.from);
      const q = lay.nodes.get(e.to);
      return p.lane === q.lane && Math.hypot(p.cx - q.cx, p.cy - q.cy) < 340;
    };

    const es = index.edges
      .filter((e) => {
        const k = edgeKey(e);
        if (active) return active.edges.has(k) && active.nodes.has(e.from) && active.nodes.has(e.to);
        if (area && !showAll) return index.byId.get(e.from).lane === area && index.byId.get(e.to).lane === area;
        return showAll || restVisible(e);
      })
      .map((e) => {
        const k = edgeKey(e);
        const traced = Boolean(active) && active.edges.has(k);
        const isSel = sel?.kind === "edge" && edgeKey(sel.edge) === k;
        const fromPos = lay.nodes.get(e.from);
        const toPos = lay.nodes.get(e.to);
        const local = fromPos.tier >= 2 && toPos.tier >= 2 && fromPos.lane === toPos.lane;
        const arrowCol = isSel
          ? "#1b2430"
          : traced
            ? local && (fromPos.lane === "power" || fromPos.lane === "signals")
              ? "#1b2430"
              : "#ffc53d"
            : local
              ? bcStageColors(fromPos.lane).on
              : "#5c6d82";
        return {
          id: k,
          source: e.from,
          target: e.to,
          type: "flow",
          zIndex: traced || isSel ? 3 : 2,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: traced || isSel ? 13 : 10,
            height: traced || isSel ? 13 : 10,
            color: arrowCol,
          },
          data: {
            rs: fromPos.r,
            rt: toPos.r,
            kind: e.kind,
            why: e.why,
            traced,
            flow: traced && Boolean(selectedId),
            dim: false,
            selected: isSel,
            local,
          },
        };
      });

    const tiers = lay.tiers.map((t) => ({
      id: `t:${t.id}`,
      type: "tier",
      position: { x: 0, y: t.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: -2,
      data: { label: t.label, index: t.id, odd: t.id % 2 === 1, w: lay.width, h: t.h },
    }));

    const areaNodes = lay.areas.map((a) => ({
      id: `a:${a.lane}`,
      type: "area",
      position: { x: a.x, y: a.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 0,
      data: {
        lane: a.lane,
        label: a.label,
        count: a.count,
        w: a.w,
        h: a.h,
        dim: (Boolean(area) && area !== a.lane) || (Boolean(active) && ![...active.nodes.keys()].some((id) => index.byId.get(id)?.lane === a.lane)),
      },
    }));

    const capNodes = lay.captions.map((c) => ({
      id: `c:${c.lane}:${c.y}`,
      type: "area",
      position: { x: c.x, y: c.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 1,
      data: {
        lane: c.lane,
        label: c.label,
        count: c.count,
        w: c.w,
        h: 26,
        plain: true,
        dim: Boolean(area) && area !== c.lane,
      },
    }));

    return { nodes: [...tiers, ...areaNodes, ...capNodes, ...conceptNodes], edges: es };
  }, [index, lay, active, selectedId, sel, stepOf, hoverNode, showAll, area]);

  const focusArea = useCallback(
    (id) => {
      setArea(id);
      setSel(null);
      const ids = id ? [...index.byId.values()].filter((c) => c.lane === id).map((c) => ({ id: c.id })) : undefined;
      requestAnimationFrame(() =>
        rf.fitView({
          nodes: ids,
          duration: 460,
          padding: id ? { top: "70px", right: "48px", bottom: "48px", left: "48px" } : 0.06,
          maxZoom: 0.95,
        }),
      );
    },
    [index, rf],
  );

  const results = useMemo(() => searchConcepts(index, q), [index, q]);

  useEffect(() => {
    if (!sel) return undefined;
    const onEsc = (e) => {
      if (e.key === "Escape" && !rootRef.current?.contains(document.activeElement)) select(null);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [sel, select]);

  const onKeyDown = useCallback(
    (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (e.key === "Escape") e.target.blur();
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        select(null);
        setPathTarget(null);
        setLens("");
        setHelp(false);
      } else if (e.key === "f") {
        toggleFull();
      } else if (e.key === "?") {
        setHelp((h) => !h);
      } else if (selectedId && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        const n = neighbour(index, lay, selectedId, e.key);
        if (n) select(n, { camera: true });
      } else if (selectedId && (e.key === "r" || e.key === "Enter")) {
        setPathTarget(selectedId);
      }
    },
    [index, lay, selectedId, select, toggleFull],
  );

  const subjectsList = data.subjects;
  const areas = useMemo(
    () =>
      [...index.lanes.values()]
        .sort((x, y) => x.order - y.order)
        .map((l) => ({ id: l.id, label: l.label, count: [...index.byId.values()].filter((c) => c.lane === l.id).length }))
        .filter((l) => l.count),
    [index],
  );

  const dockSubject = sel?.kind === "concept"
    ? index.byId.get(sel.id)?.lane || "circuits"
    : sel?.kind === "edge"
      ? index.byId.get(sel.edge.from)?.lane || "circuits"
      : "circuits";

  return (
    <div
      className={`rm-root is-game is-bc-map${full ? " is-full" : ""}${sel ? " has-dock" : ""}`}
      ref={rootRef}
      onKeyDown={onKeyDown}
      data-testid="rm-root"
    >
      {/* Full-bleed flat Big colour schematic control header */}
      <div className="rm-bc-head" data-subject={headerSubject}>
        <div className="rm-toolbar">
          <div className="rm-search">
            <Search size={14} aria-hidden />
            <input
              ref={searchRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search concepts"
              aria-label="Search concepts"
              onKeyDown={(e) => {
                if (e.key === "Enter" && results[0]) {
                  select(results[0], { camera: true });
                  setQ("");
                }
              }}
            />
            {q && results.length ? (
              <ul className="rm-results" role="listbox">
                {results.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => {
                        select(id, { camera: true });
                        setQ("");
                      }}
                    >
                      <span className={`rm-dot lane-${index.byId.get(id).lane}`} aria-hidden="true" />
                      {index.byId.get(id).title}
                      <span className="rm-link-sem">{index.subjects.get(index.byId.get(id).subject)?.code}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <label className="rm-select">
            <select
              aria-label="Course lens"
              value={lens}
              onChange={(e) => {
                setLens(e.target.value);
                setSel(null);
              }}
            >
              <option value="">All courses</option>
              {subjectsList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} {s.title}
                </option>
              ))}
            </select>
          </label>

          <button type="button" className="rm-seg-solo" aria-pressed={showAll} onClick={() => setShowAll((v) => !v)}>
            Show all links
          </button>

          <button
            type="button"
            className="rm-btn rm-fs"
            aria-label={full ? "Exit full screen" : "Full screen"}
            onClick={toggleFull}
          >
            {full ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
            {full ? "Exit full screen" : "Full screen"}
          </button>

          <button
            type="button"
            className="rm-icon"
            aria-label="How to use the map"
            aria-pressed={help}
            onClick={() => setHelp((h) => !h)}
          >
            <HelpCircle size={16} />
          </button>
        </div>

        <div className="rm-chips" role="group" aria-label="Jump to an area">
          {areas.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`rm-chip lane-${a.id}`}
              data-subject={a.id}
              aria-pressed={area === a.id}
              onClick={() => focusArea(area === a.id ? "" : a.id)}
            >
              <i aria-hidden="true" />
              {a.label}
              <span>{a.count}</span>
            </button>
          ))}
        </div>

        {help ? (
          <div className="rm-help-strip">
            <p className="rm-how">Foundations sit at the top, coloured subject territories below. Click any node to light its live wires and open its horizontal formulas dock.</p>
            <dl className="rm-keys" aria-label="Keyboard shortcuts">
              {KEYS.map(([k, d]) => (
                <div key={k}>
                  <dt><kbd>{k}</kbd></dt>
                  <dd>{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {/* Flat edge-to-edge schematic drafting canvas (zero dots, zero shadows) */}
      <div
        className="rm-canvas"
        ref={canvasRef}
        data-far={vp.zoom < FAR_ZOOM ? "true" : "false"}
        data-near={vp.zoom >= 0.48 || area ? "true" : "false"}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          minZoom={0.2}
          maxZoom={1.6}
          panOnScroll
          zoomOnScroll={false}
          onInit={(inst) => {
            // Frame only the top 2 sections (01 Foundations & 02 Core ideas) on load for readable nodes & labels.
            const topTwo = [...lay.nodes.entries()]
              .filter(([, p]) => p.tier < 2)
              .map(([id]) => ({ id }));
            inst.fitView({
              nodes: topTwo.length ? topTwo : undefined,
              padding: { top: "112px", right: "44px", bottom: "18px", left: "44px" },
              maxZoom: 0.95,
              duration: 0,
            });
            setReady0(true);
          }}
          onNodeClick={(_, n) => {
            if (n.type === "concept") select(n.id === selectedId ? null : n.id, { camera: n.id !== selectedId });
          }}
          onEdgeClick={(_, e) => {
            const ed = index.edges.find((x) => edgeKey(x) === e.id);
            if (ed) setSel({ kind: "edge", edge: ed });
          }}
          onPaneClick={() => select(null)}
          onNodeMouseEnter={(_, n) => n.type === "concept" && setHoverNode(n.id)}
          onNodeMouseLeave={() => setHoverNode(null)}
          proOptions={{ hideAttribution: true }}
        >
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>

        <Legend />

        {pathTarget ? (
          <div className="rm-tray-dock" style={{ width: TRAY_W }}>
            <PathTray
              index={index}
              target={pathTarget}
              ids={pathIds}
              onSelect={(id) => select(id, { camera: true })}
              onClose={() => setPathTarget(null)}
            />
          </div>
        ) : null}

      </div>

      {sel ? (
        <aside
          className={`rm-dock${sel.kind === "edge" ? " is-edge" : ""}`}
          data-subject={dockSubject}
          role="dialog"
          aria-label={sel.kind === "concept" ? `${index.byId.get(sel.id)?.title} details` : "Link details"}
        >
          {sel.kind === "concept" ? (
            <ConceptPanel
              index={index}
              id={sel.id}
              onSelect={(id) => select(id, { camera: true })}
              onSelectEdge={(e) => setSel({ kind: "edge", edge: e })}
              onRescue={(id) => setPathTarget(id)}
              onNavigate={onNavigate}
              onClose={() => select(null)}
            />
          ) : (
            <EdgePanel
              index={index}
              edge={sel.edge}
              onSelect={(id) => select(id, { camera: true })}
              onClose={() => select(null)}
            />
          )}
        </aside>
      ) : null}
    </div>
  );
}

export function RevisionMap({ onNavigate, focus: linkFocus, viewMode, onStageSubject }) {
  const { data, index, error, loading, reload } = useRevisionGraph();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const focus = useMemo(() => new URLSearchParams(window.location.search).get("focus"), [viewMode, linkFocus]);
  if (loading) return <div className="rm-loading" role="status" aria-busy="true" aria-label="Loading revision map" />;
  if (error || !data || !index) {
    return <MascotState kind="error" title="Could not load the revision map" actionLabel="Retry" onAction={reload} />;
  }
  if (viewMode === "roadmap" || viewMode === "board") {
    return <Roadmap key={viewMode} index={index} variant={viewMode} onNavigate={onNavigate} focus={focus} />;
  }
  return (
    <ReactFlowProvider>
      {viewMode === "outline" ? (
        <Outline index={index} data={data} onNavigate={onNavigate} focus={focus} />
      ) : (
        <MapInner index={index} data={data} onNavigate={onNavigate} focus={focus} onStageSubject={onStageSubject} />
      )}
    </ReactFlowProvider>
  );
}
