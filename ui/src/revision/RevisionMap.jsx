import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Background, Controls, ReactFlow, ReactFlowProvider, useReactFlow, useViewport } from "@xyflow/react";
import { HelpCircle, Search, Trophy } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./revision.css";
import { MascotState } from "../components/MascotState.jsx";
import { edgeKey, layout as computeLayout, neighbour, openConcepts, rescuePath, searchConcepts, subjectLens, trace } from "./graph.js";
import { edgeTypes, nodeTypes } from "./RevisionNodes.jsx";
import { ConceptPanel, EdgePanel, PanelHome } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";
import { useConfidence, useRevisionGraph } from "./useRevision.js";
import { Outline } from "./Outline.jsx";

const FAR_ZOOM = 0.52;
const POP_W = 400;
const EDGE_POP_W = 330;
const TRAY_W = 332;
const STEP_XP = 5;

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
      <span><i className="rm-lg-line" /> needs</span>
      <span><i className="rm-lg-line is-dashed" /> helps</span>
      <span><i className="rm-lg-orb is-ready" /> ready</span>
      <span><i className="rm-lg-orb is-shaky" /> shaky</span>
      <span><i className="rm-lg-orb is-solid" /> mastered</span>
    </div>
  );
}

const KEYS = [
  ["/", "Search"],
  ["Arrow keys", "Move along links (left = needs, right = unlocks)"],
  ["Enter", "Open the revision path"],
  ["s", "Mark shaky"],
  ["d", "Mark mastered"],
  ["r", "Revision path"],
  ["Esc", "Clear"],
];

/** Where the popover goes: beside the node, flipping to the other side when there is no room. */
function placePopover({ sx, sy, r, width, size, reserveRight }) {
  const gap = 16;
  const avail = size.w - reserveRight;
  let left = sx + r + gap;
  if (left + width > avail) left = sx - r - gap - width;
  left = Math.max(12, Math.min(left, Math.max(12, avail - width)));
  const top = Math.max(12, Math.min(sy - 56, size.h * 0.42));
  return { left, top, maxHeight: Math.max(220, size.h - top - 12) };
}

function MapInner({ index, data, onNavigate, focus }) {
  const rf = useReactFlow();
  const vp = useViewport();
  const conf = useConfidence();
  const [sel, setSel] = useState(null); // {kind:"concept", id} | {kind:"edge", edge, at}
  const [mode, setMode] = useState("both");
  const [depth, setDepth] = useState(Infinity);
  const [lens, setLens] = useState("");
  const [pathTarget, setPathTarget] = useState(null);
  const [hoverEdge, setHoverEdge] = useState(null);
  const [q, setQ] = useState("");
  const [help, setHelp] = useState(false);
  const [hud, setHud] = useState(false);
  const [ready0, setReady0] = useState(false);
  const [size, setSize] = useState({ w: 1000, h: 640 });
  const searchRef = useRef(null);
  const canvasRef = useRef(null);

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
  const open = useMemo(() => openConcepts(index, conf.solid), [index, conf.solid]);

  const select = useCallback(
    (id, { camera = false } = {}) => {
      if (!id) {
        setSel(null);
        return;
      }
      setSel({ kind: "concept", id });
      if (camera) {
        const p = lay.nodes.get(id);
        if (!p) return;
        const z = Math.max(rf.getZoom(), 0.9);
        // Put the node left of centre so the popover beside it has room.
        const wide = (canvasRef.current?.clientWidth || 1000) / 6 / z;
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
      setTimeout(() => select(focus, { camera: true }), 150);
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
    const dimmed = (id) => Boolean(active) && !active.nodes.has(id);
    const bands = lay.bands.map((b) => ({
      id: `b:${b.lane}`,
      type: "band",
      position: { x: 0, y: b.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 0,
      data: { lane: b.lane, label: b.label, w: lay.width, h: b.h },
    }));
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
          state: {
            selected: c.id === selectedId,
            dim: dimmed(c.id),
            up: Boolean(active?.up?.has(c.id)),
            down: Boolean(active?.down?.has(c.id)),
            shaky: conf.shaky.has(c.id),
            solid: conf.solid.has(c.id),
            open: open.has(c.id),
            step: stepOf.get(c.id) || 0,
          },
        },
      };
    });
    const es = index.edges.map((e) => {
      const k = edgeKey(e);
      const traced = Boolean(active) && active.edges.has(k) && active.nodes.has(e.from) && active.nodes.has(e.to);
      const isSel = sel?.kind === "edge" && edgeKey(sel.edge) === k;
      const from = index.byId.get(e.from);
      return {
        id: k,
        source: e.from,
        target: e.to,
        type: "flow",
        zIndex: 1,
        data: {
          lane: from.lane,
          kind: e.kind,
          why: e.why,
          traced,
          flow: traced && Boolean(selectedId),
          learned: conf.solid.has(e.from) && conf.solid.has(e.to),
          dim: Boolean(active) && !traced,
          selected: isSel,
          showReason: isSel || hoverEdge === k,
        },
      };
    });
    return { nodes: [...bands, ...conceptNodes], edges: es };
  }, [index, lay, active, selectedId, sel, conf.shaky, conf.solid, open, stepOf, hoverEdge]);

  const results = useMemo(() => searchConcepts(index, q), [index, q]);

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
        setSel(null);
        setPathTarget(null);
        setLens("");
        setHelp(false);
        setHud(false);
      } else if (e.key === "?") {
        setHelp((h) => !h);
      } else if (selectedId && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        const n = neighbour(index, lay, selectedId, e.key);
        if (n) select(n, { camera: true });
      } else if (selectedId && e.key === "s") {
        conf.set(selectedId, conf.map[selectedId] === "shaky" ? null : "shaky");
      } else if (selectedId && e.key === "d") {
        conf.set(selectedId, conf.map[selectedId] === "solid" ? null : "solid");
      } else if (selectedId && (e.key === "r" || e.key === "Enter")) {
        setPathTarget(selectedId);
      }
    },
    [index, lay, selectedId, select, conf],
  );

  const subjectsList = data.subjects;
  const total = index.byId.size;
  const mastered = conf.solid.size;
  const level = 1 + Math.floor(mastered / STEP_XP);
  const toNext = STEP_XP - (mastered % STEP_XP);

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
    <div className="rm-root is-game" onKeyDown={onKeyDown} data-testid="rm-root">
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
        <Seg
          label="Trace"
          value={mode}
          onChange={setMode}
          options={[["needs", "Needs"], ["unlocks", "Unlocks"], ["both", "Both"]]}
        />
        <Seg
          label="Depth"
          value={depth}
          onChange={setDepth}
          options={[[1, "1 hop"], [2, "2 hops"], [Infinity, "All"]]}
        />
        <label className="rm-select">
          <select aria-label="Course lens" value={lens} onChange={(e) => { setLens(e.target.value); setSel(null); }}>
            <option value="">Course lens: off</option>
            {subjectsList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} {s.title}
              </option>
            ))}
          </select>
        </label>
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
      <div className="rm-canvas" ref={canvasRef} data-far={vp.zoom < FAR_ZOOM ? "true" : "false"}>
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
          defaultViewport={{ x: 12, y: 66, zoom: 0.7 }}
          onInit={(inst) => {
            const w = canvasRef.current?.clientWidth || 1000;
            inst.setViewport({ x: 12, y: 66, zoom: Math.max(0.62, Math.min(0.9, (w - 24) / lay.width)) });
            setReady0(true);
          }}
          onNodeClick={(_, n) => {
            if (n.type === "concept") select(n.id === selectedId ? null : n.id);
          }}
          onEdgeClick={(ev, e) => {
            const ed = index.edges.find((x) => edgeKey(x) === e.id);
            const box = canvasRef.current?.getBoundingClientRect();
            if (ed) setSel({ kind: "edge", edge: ed, at: { x: ev.clientX - (box?.left || 0), y: ev.clientY - (box?.top || 0) } });
          }}
          onEdgeMouseEnter={(_, e) => setHoverEdge(e.id)}
          onEdgeMouseLeave={() => setHoverEdge(null)}
          onPaneClick={() => {
            setSel(null);
            setHud(false);
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={22} size={1.2} color="rgba(255,255,255,0.07)" />
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>

        <div className="rm-hud">
          <button type="button" className="rm-hud-btn" aria-expanded={hud} onClick={() => setHud((v) => !v)}>
            <Trophy size={16} aria-hidden />
            <span className="rm-hud-level">Level {level}</span>
            <span className="rm-hud-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={mastered} aria-label="Concepts mastered">
              <i style={{ width: `${(mastered / total) * 100}%` }} />
            </span>
            <span className="rm-hud-count">{mastered} / {total}</span>
          </button>
          <span className="rm-hud-hint">{mastered ? `${toNext} more to level ${level + 1}` : "Mark concepts mastered to level up"}</span>
          {hud ? (
            <div className="rm-hud-menu">
              <PanelHome
                index={index}
                conf={conf}
                onSelect={(id) => {
                  setHud(false);
                  select(id, { camera: true });
                }}
                onRescue={(id) => {
                  setHud(false);
                  setPathTarget(id);
                }}
              />
            </div>
          ) : null}
        </div>

        <Legend />

        {pop && sel ? (
          <div
            className={`rm-pop${sel.kind === "edge" ? " is-edge" : ""}`}
            style={{ left: pop.left, top: pop.top, maxHeight: pop.maxHeight, width: sel.kind === "edge" ? EDGE_POP_W : POP_W }}
            role="dialog"
            aria-label={sel.kind === "concept" ? `${index.byId.get(sel.id)?.title} details` : "Link details"}
          >
            {sel.kind === "concept" ? (
              <ConceptPanel
                index={index}
                id={sel.id}
                conf={conf}
                onSelect={(id) => select(id, { camera: true })}
                onSelectEdge={(e) => setSel({ kind: "edge", edge: e, at: { x: pop.left + 40, y: pop.top + 80 } })}
                onRescue={(id) => setPathTarget(id)}
                onNavigate={onNavigate}
                onClose={() => setSel(null)}
              />
            ) : (
              <EdgePanel
                index={index}
                edge={sel.edge}
                onSelect={(id) => select(id, { camera: true })}
                onClose={() => setSel(null)}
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
              conf={conf}
              onSelect={(id) => select(id, { camera: true })}
              onClose={() => setPathTarget(null)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function RevisionMap({ onNavigate, focus, viewMode, onViewMode }) {
  const { data, index, error, loading, reload } = useRevisionGraph();
  if (loading) return <div className="rm-loading" aria-busy="true" aria-label="Loading revision map" />;
  if (error || !data || !index) {
    return <MascotState kind="error" title="Could not load the revision map" actionLabel="Retry" onAction={reload} />;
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
