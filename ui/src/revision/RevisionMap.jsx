import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Background, Controls, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { HelpCircle, Search } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./revision.css";
import { MascotState } from "../components/MascotState.jsx";
import { edgeKey, layout as computeLayout, neighbour, rescuePath, searchConcepts, subjectEdges, subjectLens, trace, readyConcepts, LAYOUT } from "./graph.js";
import { edgeTypes, nodeTypes } from "./RevisionNodes.jsx";
import { ConceptPanel, EdgePanel, PanelHome } from "./RevisionPanel.jsx";
import { PathTray } from "./PathTray.jsx";
import { useConfidence, useMySemester, useRevisionGraph } from "./useRevision.js";
import { Outline } from "./Outline.jsx";

const SUBJECT_H = 92;
const ZOOM_TO_SUBJECTS = 0.36;
const ZOOM_TO_CONCEPTS = 0.46;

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
      <span><i className="rm-mark-dot is-shaky" /> shaky</span>
      <span><i className="rm-mark-dot is-solid" /> solid</span>
      <span><i className="rm-mark-dot is-ready" /> ready</span>
    </div>
  );
}

const KEYS = [
  ["/", "Search"],
  ["Arrow keys", "Move along links (left = needs, right = unlocks)"],
  ["Enter", "Open the revision path"],
  ["s", "Mark shaky"],
  ["d", "Mark solid"],
  ["r", "Revision path"],
  ["Esc", "Clear"],
];

function MapInner({ index, data, onNavigate, focus }) {
  const rf = useReactFlow();
  const conf = useConfidence();
  const [mySem, setMySem] = useMySemester(5);
  const [sel, setSel] = useState(null); // {kind:"concept", id} | {kind:"edge", edge}
  const [mode, setMode] = useState("both");
  const [depth, setDepth] = useState(Infinity);
  const [level, setLevel] = useState("concepts");
  const [lens, setLens] = useState("");
  const [pathTarget, setPathTarget] = useState(null);
  const [hoverEdge, setHoverEdge] = useState(null);
  const [q, setQ] = useState("");
  const [help, setHelp] = useState(false);
  const [ready0, setReady0] = useState(false);
  const searchRef = useRef(null);
  const fitNext = useRef(false);
  const wrapRef = useRef(null);

  const lay = useMemo(() => computeLayout(index), [index]);
  const laneOfFrame = useMemo(() => {
    const m = new Map();
    for (const c of index.byId.values()) if (!m.has(c.subject)) m.set(c.subject, c.lane);
    return m;
  }, [index]);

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
  const ready = useMemo(() => readyConcepts(index, conf.solid), [index, conf.solid]);

  const select = useCallback(
    (id, { camera = false } = {}) => {
      if (!id) {
        setSel(null);
        return;
      }
      setSel({ kind: "concept", id });
      if (camera) {
        const t = trace(index, id, "both", { depth: 1 });
        requestAnimationFrame(() =>
          rf.fitView({ nodes: [...t.nodes.keys()].map((k) => ({ id: k })), duration: 350, padding: 0.35, maxZoom: 1.05 }),
        );
      }
    },
    [index, rf],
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
      select(focus, { camera: true });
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

  const zoomToSubject = useCallback(
    (subjectId) => {
      setLevel("concepts");
      const ids = [...index.byId.values()].filter((c) => c.subject === subjectId).map((c) => ({ id: c.id }));
      requestAnimationFrame(() => rf.fitView({ nodes: ids, duration: 400, padding: 0.5, maxZoom: 1 }));
    },
    [index, rf],
  );

  // ---- build React Flow nodes and edges ----
  const { nodes, edges } = useMemo(() => {
    const dimmed = (id) => Boolean(active) && !active.nodes.has(id);
    const heads = lay.cols.map((c) => ({
      id: `h:${c.sem}`,
      type: "colhead",
      position: { x: c.x, y: 10 },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 0,
      data: { label: c.label, current: c.sem === mySem, w: c.w },
    }));
    if (level === "subjects") {
      const cols = new Map();
      const pos = new Map();
      for (const f of lay.frames) {
        const y = cols.get(f.sem) ?? LAYOUT.top;
        pos.set(f.id, { x: f.x, y });
        cols.set(f.sem, y + SUBJECT_H + 28);
      }
      const subjActive = active
        ? new Set([...active.nodes.keys()].map((id) => index.byId.get(id).subject))
        : null;
      const ns = lay.frames.map((f) => ({
        id: `s:${f.id}`,
        type: "subject",
        position: pos.get(f.id),
        data: {
          frame: { ...f, laneId: laneOfFrame.get(f.id) },
          state: { dim: Boolean(subjActive) && !subjActive.has(f.id), fog: f.sem > mySem, selected: false },
          solidCount: [...index.byId.values()].filter((c) => c.subject === f.id && conf.solid.has(c.id)).length,
        },
        draggable: false,
        selectable: false,
      }));
      const es = subjectEdges(index).map((e) => ({
        id: `se:${e.from}>${e.to}`,
        source: `s:${e.from}`,
        target: `s:${e.to}`,
        type: "flow",
        zIndex: 1,
        data: {
          lane: laneOfFrame.get(e.from),
          kind: e.needs ? "needs" : "helps",
          traced: Boolean(subjActive) && subjActive.has(e.from) && subjActive.has(e.to),
          dim: Boolean(subjActive) && !(subjActive.has(e.from) && subjActive.has(e.to)),
          fog: (lay.frames.find((f) => f.id === e.to)?.sem || 0) > mySem,
        },
      }));
      return { nodes: [...heads, ...ns], edges: es };
    }
    const frameNodes = lay.frames.map((f) => ({
      id: `f:${f.id}`,
      type: "frame",
      position: { x: f.x, y: f.y },
      zIndex: 0,
      draggable: false,
      selectable: false,
      focusable: false,
      data: {
        frame: { ...f, laneId: laneOfFrame.get(f.id) },
        dim: Boolean(active) && ![...index.byId.values()].some((c) => c.subject === f.id && active.nodes.has(c.id)),
        fog: f.sem > mySem,
        onZoomTo: zoomToSubject,
      },
    }));
    const conceptNodes = [...index.byId.values()].map((c) => {
      const p = lay.nodes.get(c.id);
      return {
        id: c.id,
        type: "concept",
        position: { x: p.x, y: p.y },
        zIndex: 2,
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
            ready: ready.has(c.id),
            fog: c.sem > mySem,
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
        zIndex: traced ? 4 : 1,
        data: {
          lane: from.lane,
          kind: e.kind,
          why: e.why,
          traced,
          flow: traced && Boolean(selectedId),
          dim: Boolean(active) && !traced,
          selected: isSel,
          fog: index.byId.get(e.to).sem > mySem,
          showReason: isSel || hoverEdge === k,
        },
      };
    });
    return { nodes: [...heads, ...frameNodes, ...conceptNodes], edges: es };
  }, [index, lay, level, active, selectedId, sel, conf.shaky, conf.solid, ready, mySem, stepOf, hoverEdge, laneOfFrame, zoomToSubject]);

  // Fit after a level switch from the toolbar.
  useEffect(() => {
    if (!fitNext.current) return;
    fitNext.current = false;
    requestAnimationFrame(() => rf.fitView({ duration: 350, padding: 0.06 }));
  }, [level, rf]);

  const onMoveEnd = useCallback(
    (event, viewport) => {
      if (!event) return; // programmatic moves never change the level
      if (level === "concepts" && viewport.zoom < ZOOM_TO_SUBJECTS) setLevel("subjects");
      else if (level === "subjects" && viewport.zoom > ZOOM_TO_CONCEPTS) setLevel("concepts");
    },
    [level],
  );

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

  const subjectsList = useMemo(() => data.subjects.filter((s) => s.sem <= 5), [data]);

  return (
    <div className="rm-root" ref={wrapRef} onKeyDown={onKeyDown} data-testid="rm-root">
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
                    <span className="rm-link-sem">Sem {index.byId.get(id).sem}</span>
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
        <Seg
          label="Detail"
          value={level}
          onChange={(v) => {
            fitNext.current = true;
            setLevel(v);
          }}
          options={[["subjects", "Subjects"], ["concepts", "Concepts"]]}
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
        <label className="rm-select">
          <select aria-label="Which semester you are in" value={mySem} onChange={(e) => setMySem(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                I am in Sem {n}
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
      <div className="rm-body">
        <div className="rm-canvas" data-level={level}>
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
            fitView
            onInit={() => setReady0(true)}
            fitViewOptions={{ padding: 0.06 }}
            onNodeClick={(_, n) => {
              if (n.type === "concept") select(n.id === selectedId ? null : n.id);
              else if (n.type === "subject") zoomToSubject(n.id.slice(2));
            }}
            onEdgeClick={(_, e) => {
              if (e.id.startsWith("se:")) return;
              const ed = index.edges.find((x) => edgeKey(x) === e.id);
              if (ed) setSel({ kind: "edge", edge: ed });
            }}
            onEdgeMouseEnter={(_, e) => setHoverEdge(e.id)}
            onEdgeMouseLeave={() => setHoverEdge(null)}
            onPaneClick={() => setSel(null)}
            onMoveEnd={onMoveEnd}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={24} size={1} color="var(--ee-color-hairline)" />
            <Controls showInteractive={false} position="bottom-right" />
          </ReactFlow>
          <Legend />
        </div>
        <aside className="rm-panel" aria-label="Concept details">
          {pathTarget ? (
            <PathTray
              index={index}
              target={pathTarget}
              ids={pathIds}
              conf={conf}
              onSelect={(id) => select(id, { camera: true })}
              onClose={() => setPathTarget(null)}
            />
          ) : null}
          <div className="rm-panel-scroll">
          {sel?.kind === "concept" ? (
            <ConceptPanel
              index={index}
              id={sel.id}
              conf={conf}
              onSelect={(id) => select(id, { camera: true })}
              onSelectEdge={(e) => setSel({ kind: "edge", edge: e })}
              onRescue={(id) => setPathTarget(id)}
              onNavigate={onNavigate}
              onClose={() => setSel(null)}
            />
          ) : sel?.kind === "edge" ? (
            <EdgePanel
              index={index}
              edge={sel.edge}
              onSelect={(id) => select(id, { camera: true })}
              onClose={() => setSel(null)}
            />
          ) : (
            <PanelHome index={index} conf={conf} onSelect={(id) => select(id, { camera: true })} onRescue={(id) => setPathTarget(id)} />
          )}
          </div>
        </aside>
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
