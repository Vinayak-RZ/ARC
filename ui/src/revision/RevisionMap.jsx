import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Background, Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, useViewport } from "@xyflow/react";
import { HelpCircle, Maximize2, Minimize2, Search } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./revision.css";
import { MascotState } from "../components/MascotState.jsx";
import { edgeKey, layout as computeLayout, neighbour, rescuePath, searchConcepts, subjectLens, trace } from "./graph.js";
import { edgeTypes, nodeTypes } from "./RevisionNodes.jsx";
import { ConceptPanel, EdgePanel } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";
import { useRevisionGraph } from "./useRevision.js";
import { Outline } from "./Outline.jsx";
import { Roadmap } from "./Roadmap.jsx";

const FAR_ZOOM = 0.42;
const POP_W = 700;
const EDGE_POP_W = 340;
const TRAY_W = 332;

function Seg({ label, value, onChange, options }) {
  return (
    <div className="rm-seg-mini" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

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

/** Where the popover goes: beside the node, flipping to the other side when there is no room. */
function placePopover({ sx, sy, r, width: maxW, minW = 440, size, reserveRight }) {
  // Clear the node's label as well as the node itself.
  const reach = Math.max(r, 62);
  const gap = 14;
  const avail = size.w - reserveRight;
  const right = avail - (sx + reach + gap);
  const left = sx - reach - gap - 12;
  let width;
  let x;
  if (right >= minW || right >= left) {
    width = Math.max(260, Math.min(maxW, right));
    x = sx + reach + gap;
  } else {
    width = Math.max(260, Math.min(maxW, left));
    x = sx - reach - gap - width;
  }
  x = Math.max(12, Math.min(x, Math.max(12, avail - width)));
  const top = Math.max(12, Math.min(sy - 56, size.h * 0.42));
  return { left: x, top, width, maxHeight: Math.max(220, size.h - top - 12) };
}

function MapInner({ index, data, onNavigate, focus }) {
  const rf = useReactFlow();
  const vp = useViewport();
  const [sel, setSel] = useState(null); // {kind:"concept", id} | {kind:"edge", edge, at}
  const [mode, setMode] = useState("both");
  const [depth, setDepth] = useState(Infinity);
  const [lens, setLens] = useState("");
  const [pathTarget, setPathTarget] = useState(null);
  const [hoverEdge, setHoverEdge] = useState(null);
  const [q, setQ] = useState("");
  const [help, setHelp] = useState(false);
  const [hoverNode, setHoverNode] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [area, setArea] = useState("");
  const [hint, setHint] = useState(() => {
    try {
      return localStorage.getItem("arc.revision.hint") !== "1";
    } catch {
      return true;
    }
  });
  const [full, setFull] = useState(false);
  const [ready0, setReady0] = useState(false);
  const [size, setSize] = useState({ w: 1000, h: 640 });
  const searchRef = useRef(null);
  const canvasRef = useRef(null);
  const rootRef = useRef(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const lay = useMemo(() => computeLayout(index), [index]);

  const selectedId = sel?.kind === "concept" ? sel.id : null;
  const active = useMemo(() => {
    if (selectedId) return trace(index, selectedId, mode, { depth });
    if (lens) {
      const l = subjectLens(index, lens, 3);
      return { nodes: l.nodes, edges: l.edges, up: new Set(), down: new Set() };
    }
    return null;
  }, [index, selectedId, mode, depth, lens]);

  const pathIds = useMemo(() => (pathTarget ? rescuePath(index, pathTarget) : []), [index, pathTarget]);
  const stepOf = useMemo(() => new Map(pathIds.map((id, i) => [id, i + 1])), [pathIds]);
  // Hovering only names a concept. It never draws extra links, so the board stays quiet until you select something.
  const hoverTrace = null;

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
        // Fly back to wherever the reader was before they zoomed into a concept.
        if (prevView.current) {
          const v = prevView.current;
          prevView.current = null;
          rf.setViewport(v, { duration: 420 });
        }
        return;
      }
      setSel({ kind: "concept", id });
      if (camera) {
        const p = lay.nodes.get(id);
        if (!p) return;
        if (!prevView.current) prevView.current = rf.getViewport();
        const z = Math.max(rf.getZoom(), 1);
        // Put the node left of centre so the popover beside it has room.
        const wide = ((canvasRef.current?.clientWidth || 1000) * 0.3) / z;
        requestAnimationFrame(() => rf.setCenter(p.cx + wide, p.cy + 40, { zoom: z, duration: 380 }));
      }
    },
    [lay, rf],
  );

  // Deep link: ?focus=<concept> or ?focus=subject:<id>
  useEffect(() => {
    if (!focus || !ready0) return;
    if (focus.startsWith("subject:")) {
      setLens(focus.slice(8));
      setSel(null);
      requestAnimationFrame(() => {
        const lensIds = [...subjectLens(index, focus.slice(8), 3).nodes.keys()];
        rf.fitView({ nodes: lensIds.map((id) => ({ id })), duration: 0, padding: 0.2, maxZoom: 1 });
      });
    } else if (index.byId.has(focus)) {
      setTimeout(() => select(focus, { camera: true }), 450);
      setTimeout(() => select(focus, { camera: true }), 1100);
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
    const dimmed = (id) => (Boolean(active) && !active.nodes.has(id)) || (!active && Boolean(area) && index.byId.get(id).lane !== area);
    const conceptNodes = [...index.byId.values()].map((c) => {
      const p = lay.nodes.get(c.id);
      return {
        id: c.id,
        type: "concept",
        position: { x: p.x, y: p.y },
        zIndex: 3,
        draggable: false,
        data: {
          concept: c,
          r: p.r,
          state: {
            selected: c.id === selectedId,
            dim: dimmed(c.id) || (!active && Boolean(hoverTrace) && !hoverTrace.nodes.has(c.id)),
            hover: hoverNode === c.id,
            hub: p.r >= 22,
            up: Boolean(active?.up?.has(c.id)),
            down: Boolean(active?.down?.has(c.id)),
            step: stepOf.get(c.id) || 0,
          },
        },
      };
    });
    // At rest show only short, local prerequisite links. Hover, select or "All links" reveal the rest.
    const restVisible = (e) => {
      if (e.kind !== "needs") return false;
      const p = lay.nodes.get(e.from);
      const q = lay.nodes.get(e.to);
      return p.lane === q.lane && Math.hypot(p.cx - q.cx, p.cy - q.cy) < 330;
    };
    const es = index.edges.filter((e) => {
      const k = edgeKey(e);
      if (active) return active.edges.has(k) && active.nodes.has(e.from) && active.nodes.has(e.to);
      if (hoverTrace) return hoverTrace.edges.has(k) || showAll || restVisible(e);
      if (area && !showAll) return index.byId.get(e.from).lane === area && index.byId.get(e.to).lane === area;
      return showAll || restVisible(e);
    }).map((e) => {
      const k = edgeKey(e);
      const traced =
        (Boolean(active) && active.edges.has(k)) || (!active && Boolean(hoverTrace) && hoverTrace.edges.has(k));
      const isSel = sel?.kind === "edge" && edgeKey(sel.edge) === k;
      const from = index.byId.get(e.from);
      return {
        id: k,
        source: e.from,
        target: e.to,
        type: "flow",
        zIndex: 1,
        markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color: traced ? "#285fc5" : "#a8b3c2" },
        data: {
          rs: lay.nodes.get(e.from).r,
          rt: lay.nodes.get(e.to).r,
          kind: e.kind,
          why: e.why,
          traced,
          flow: traced && Boolean(selectedId),
          dim: Boolean(hoverTrace) && !traced,
          selected: isSel,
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
      zIndex: -1,
      data: { label: t.label, index: t.id, odd: t.id % 2 === 1, w: lay.width, h: t.h },
    }));
    const areaNodes = lay.areas.map((a) => ({
      id: `a:${a.lane}`,
      type: "area",
      position: { x: a.x, y: a.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 1,
      data: { lane: a.lane, label: a.label, count: a.count, w: a.w, h: a.h, dim: Boolean(area) && area !== a.lane },
    }));
    const capNodes = lay.captions.map((c) => ({
      id: `c:${c.lane}:${c.y}`,
      type: "area",
      position: { x: c.x, y: c.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 1,
      data: { lane: c.lane, label: c.label, count: c.count, w: c.w, h: 24, plain: true, dim: Boolean(area) && area !== c.lane },
    }));
    return { nodes: [...tiers, ...areaNodes, ...capNodes, ...conceptNodes], edges: es };
  }, [index, lay, active, selectedId, sel, stepOf, hoverEdge, hoverTrace, showAll, area]);

  const focusArea = useCallback(
    (id) => {
      setArea(id);
      setSel(null);
      const ids = id ? [...index.byId.values()].filter((c) => c.lane === id).map((c) => ({ id: c.id })) : undefined;
      requestAnimationFrame(() => rf.fitView({ nodes: ids, duration: 520, padding: id ? { top: "110px", right: "40px", bottom: "40px", left: "40px" } : 0.06, maxZoom: 1 }));
    },
    [index, rf],
  );

  const results = useMemo(() => searchConcepts(index, q), [index, q]);

  // Escape closes the box and flies back, even when focus has drifted out of the map.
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
  const areas = useMemo(() => [...index.lanes.values()].sort((x, y) => x.order - y.order).map((l) => ({ id: l.id, label: l.label, count: [...index.byId.values()].filter((c) => c.lane === l.id).length })).filter((l) => l.count), [index]);

  // Popover placement, in canvas pixels.
  const pop = useMemo(() => {
    const reserveRight = pathTarget ? TRAY_W + 12 : 12;
    if (sel?.kind === "concept") {
      const p = lay.nodes.get(sel.id);
      if (!p) return null;
      return placePopover({
        sx: vp.x + p.cx * vp.zoom,
        sy: vp.y + p.cy * vp.zoom,
        r: (25 * vp.zoom),
        width: POP_W,
        size,
        reserveRight,
      });
    }
    if (sel?.kind === "edge" && sel.at) {
      return placePopover({ sx: sel.at.x, sy: sel.at.y, r: 8, width: EDGE_POP_W, size, reserveRight });
    }
    return null;
  }, [sel, lay, vp.x, vp.y, vp.zoom, size, pathTarget]);

  return (
    <div className={`rm-root is-game${full ? " is-full" : ""}`} ref={rootRef} onKeyDown={onKeyDown} data-testid="rm-root">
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
          <select aria-label="Course lens" value={lens} onChange={(e) => { setLens(e.target.value); setSel(null); }}>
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
        <button type="button" className="rm-btn rm-fs" aria-label={full ? "Exit full screen" : "Full screen"} onClick={toggleFull}>
          {full ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
          {full ? "Exit full screen" : "Full screen"}
        </button>
        <button type="button" className="rm-icon" aria-label="Keyboard shortcuts" aria-pressed={help} onClick={() => setHelp((h) => !h)}>
          <HelpCircle size={16} />
        </button>
      </div>
      {help ? (
        <dl className="rm-keys" aria-label="Keyboard shortcuts">
          {KEYS.map(([k, d]) => (
            <div key={k}>
              <dt><kbd>{k}</kbd></dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="rm-chips" role="group" aria-label="Areas">
        <span className="rm-chips-label">Jump to area</span>
        {areas.map((a) => (
          <button key={a.id} type="button" className={`rm-chip lane-${a.id}`} aria-pressed={area === a.id} onClick={() => focusArea(area === a.id ? "" : a.id)}>
            <i aria-hidden="true" />
            {a.label}
            <span>{a.count}</span>
          </button>
        ))}
        {full ? (
          <button type="button" className="rm-btn rm-fs rm-fs-exit" onClick={toggleFull}>
            <Minimize2 size={15} aria-hidden />
            Exit full screen
          </button>
        ) : null}
      </div>
      <div className="rm-canvas" ref={canvasRef} data-far={vp.zoom < FAR_ZOOM ? "true" : "false"} data-near={vp.zoom >= 0.58 || area ? "true" : "false"}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          minZoom={0.22}
          maxZoom={1.6}
          panOnScroll
          zoomOnScroll={false}
          onInit={(inst) => {
            // Open on the shared trunk; the area territories sit below it.
            const trunk = [...lay.nodes.entries()].filter(([, p]) => p.tier < 2).map(([id]) => ({ id }));
            inst.fitView({ nodes: trunk, padding: { top: "96px", right: "36px", bottom: "36px", left: "36px" }, maxZoom: 0.95, duration: 0 });
            setReady0(true);
          }}
          onNodeClick={(_, n) => {
            if (n.type === "concept") select(n.id === selectedId ? null : n.id, { camera: n.id !== selectedId });
          }}
          onEdgeClick={(ev, e) => {
            const ed = index.edges.find((x) => edgeKey(x) === e.id);
            const box = canvasRef.current?.getBoundingClientRect();
            if (ed) setSel({ kind: "edge", edge: ed, at: { x: ev.clientX - (box?.left || 0), y: ev.clientY - (box?.top || 0) } });
          }}
          onPaneClick={() => select(null)}
          onNodeMouseEnter={(_, n) => n.type === "concept" && setHoverNode(n.id)}
          onNodeMouseLeave={() => setHoverNode(null)}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={26} size={1.3} color="rgba(27,36,48,0.14)" />
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>

        <Legend />
        {hint ? (
          <div className="rm-hint-card" role="note">
            <p><strong>Foundations at the top, advanced topics below.</strong> Hover a concept to see what it connects to, click it for its formulas. Use the area chips to focus one subject.</p>
            <button type="button" className="rm-btn" onClick={() => { setHint(false); try { localStorage.setItem("arc.revision.hint", "1"); } catch { /* ignore */ } }}>Got it</button>
          </div>
        ) : null}

        {pop && sel ? (
          <div
            className={`rm-pop${sel.kind === "edge" ? " is-edge" : ""}${pop.width < 520 ? " is-narrow" : ""}`}
            style={{ left: pop.left, top: pop.top, maxHeight: pop.maxHeight, width: pop.width }}
            role="dialog"
            aria-label={sel.kind === "concept" ? `${index.byId.get(sel.id)?.title} details` : "Link details"}
          >
            {sel.kind === "concept" ? (
              <ConceptPanel
                index={index}
                id={sel.id}
                onSelect={(id) => select(id, { camera: true })}
                onSelectEdge={(e) => setSel({ kind: "edge", edge: e, at: { x: pop.left + 40, y: pop.top + 80 } })}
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
          </div>
        ) : null}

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
    </div>
  );
}

export function RevisionMap({ onNavigate, focus: linkFocus, viewMode }) {
  const { data, index, error, loading, reload } = useRevisionGraph();
  // Every view keeps the open topic in the URL, so it carries over when the view changes.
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
        <MapInner index={index} data={data} onNavigate={onNavigate} focus={focus} />
      )}
    </ReactFlowProvider>
  );
}
