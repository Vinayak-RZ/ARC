import { useCallback, useEffect, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  ConnectionLineType,
  ConnectionMode,
  addEdge,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useLayout } from "../../store.js";
import { Palette } from "./Palette.jsx";
import { fromFlow, MAX_EDGES, MAX_NODES, nextEdgeId, nextPartId, nextRefdes, PARTS, toFlow } from "./graph.js";
import { nodeTypes } from "./nodes.jsx";
import { DiagramView } from "../../studio-engine/DiagramView.jsx";
import { drawingsOf } from "../../studio-engine/spec.js";
import { hasDrawing, waitsForYou } from "../engine/tabs.js";

const EDGE_STYLE = { stroke: "var(--ee-color-ink)", strokeWidth: 1.5 };
const GRID = 16;

function exportDiagramSvg() {
  const svg = document.querySelector(".se-diagram-view svg");
  if (!svg) return;
  const clone = svg.cloneNode(true);
  const style = getComputedStyle(document.documentElement);
  const colors = [
    "--ee-color-ink",
    "--ee-color-body",
    "--ee-color-primary",
    "--ee-color-muted",
    "--ee-color-surface-card",
    "--ee-color-hairline",
    "--ee-color-copper",
    "--ee-semantic-up",
    "--ee-semantic-down",
    "--ee-color-primary-tint",
    "--ee-color-primary-ink",
  ];
  let css = ":root{";
  for (const c of colors) css += `${c}:${style.getPropertyValue(c)};`;
  css += "}";
  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = css;
  clone.insertBefore(styleEl, clone.firstChild);
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "arc-diagram.svg";
  a.click();
  URL.revokeObjectURL(url);
}

export function Canvas({ id, data }) {
  if (drawingsOf(data?.diagram).length) {
    return (
      <div className="canvas-lab control-only diagram-run-view">
        <div className="diagram-run-toolbar">
          <button type="button" className="button-secondary button-compact" onClick={exportDiagramSvg}>
            Export SVG
          </button>
        </div>
        <DiagramView diagram={data.diagram} />
      </div>
    );
  }
  return hasDrawing(data) ? <CircuitCanvas id={id} data={data} /> : null;
}

function CircuitCanvas({ id, data }) {
  const [start] = useState(() => toFlow(data?.graph || {})); // there from the first render, so that the view fits it
  const [nodes, setNodes, onNodesChange] = useNodesState(start.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(start.edges);
  const [msg, setMsg] = useState("");
  const past = useRef([]);
  const future = useRef([]);
  const setGraphDirty = useLayout((s) => s.setGraphDirty);
  const setSelectedNodeId = useLayout((s) => s.setSelectedNodeId);
  const setFlow = useLayout((s) => s.setFlow);
  const setCapMessage = useLayout((s) => s.setCapMessage);
  const capMessage = useLayout((s) => s.capMessage);
  const inspectorEpoch = useLayout((s) => s.inspectorEpoch);
  const loaded = useRef("");
  const revision = useRef(0);

  useEffect(() => {
    loaded.current = "";
    revision.current = 0;
  }, [id]);

  useEffect(() => {
    if (!id) return undefined;
    const es = new EventSource(`/api/runs/${id}/events`);
    es.onmessage = (ev) => {
      try {
        const body = JSON.parse(ev.data);
        if (body.type === "graph" && (body.revision || 0) > revision.current) {
          fetch(`/api/runs/${id}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((payload) => {
              if (!payload?.graph) return;
              revision.current = body.revision || revision.current;
              const { nodes: n, edges: e } = toFlow(payload.graph);
              setNodes(n);
              setEdges(e);
              setFlow(n, e);
              loaded.current = id;
            })
            .catch(() => {});
        }
      } catch {
        /* ignore */
      }
    };
    return () => es.close();
  }, [id, setEdges, setFlow, setNodes]);

  useEffect(() => {
    if (!data || loaded.current === id) return;
    const { nodes: n, edges: e } = toFlow(data.graph || {});
    setNodes(n);
    setEdges(e);
    setFlow(n, e);
    setGraphDirty(false);
    loaded.current = id;
  }, [data, id, setEdges, setFlow, setGraphDirty, setNodes]);

  useEffect(() => {
    if (!inspectorEpoch) return;
    setNodes(useLayout.getState().flowNodes);
  }, [inspectorEpoch, setNodes]);

  useEffect(() => {
    setFlow(nodes, edges);
  }, [nodes, edges, setFlow]);

  const snapshot = useCallback(() => {
    past.current = [...past.current, { nodes, edges }].slice(-40);
    future.current = [];
  }, [nodes, edges]);

  const undo = useCallback(() => {
    const prev = past.current.at(-1);
    if (!prev) return;
    future.current = [{ nodes, edges }, ...future.current];
    past.current = past.current.slice(0, -1);
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setGraphDirty(true);
  }, [edges, nodes, setEdges, setGraphDirty, setNodes]);

  const redo = useCallback(() => {
    const next = future.current[0];
    if (!next) return;
    past.current = [...past.current, { nodes, edges }];
    future.current = future.current.slice(1);
    setNodes(next.nodes);
    setEdges(next.edges);
    setGraphDirty(true);
  }, [edges, nodes, setEdges, setGraphDirty, setNodes]);

  useEffect(() => {
    function onKey(ev) {
      const tag = ev.target && ev.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        if (ev.shiftKey) redo();
        else undo();
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
        ev.preventDefault();
        redo();
      }
      if (ev.key === "Escape") setSelectedNodeId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [redo, setSelectedNodeId, undo]);

  const onConnect = useCallback(
    (conn) => {
      if (edges.length >= MAX_EDGES) {
        setCapMessage("16 parts or 24 wires is the cap for this lab.");
        return;
      }
      snapshot();
      setEdges((eds) =>
        addEdge({ ...conn, id: nextEdgeId(eds), type: "step", style: EDGE_STYLE }, eds),
      );
      setGraphDirty(true);
    },
    [edges.length, setCapMessage, setEdges, setGraphDirty, snapshot],
  );

  function addPart(type) {
    if (nodes.length >= MAX_NODES) {
      setCapMessage("16 parts or 24 wires is the cap for this lab.");
      return;
    }
    const spec = PARTS.find((p) => p.type === type);
    snapshot();
    const node = {
      id: nextPartId(nodes, type),
      type: "part",
      position: { x: 80 + (nodes.length % 6) * 72, y: 48 + Math.floor(nodes.length / 6) * 72 },
      data: {
        kind: type,
        refdes: nextRefdes(nodes, type),
        value: type === "ground" ? 0 : type === "source_v" ? 10 : type === "source_i" ? 0.001 : 1000,
        unit: spec?.unit || "",
        rot: 0,
      },
    };
    setNodes((ns) => [...ns, node]);
    setSelectedNodeId(node.id);
    setGraphDirty(true);
    setCapMessage("");
  }

  async function saveGraph() {
    const graph = fromFlow(nodes, edges);
    try {
      const r = await fetch(`/api/runs/${id}/graph`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(graph),
      });
      if (!r.ok) throw new Error("save");
      setGraphDirty(false);
      setMsg("");
    } catch {
      setMsg("The circuit could not be saved. Check that Arc is still running.");
    }
  }

  async function confirm() {
    const graph = fromFlow(nodes, edges);
    try {
      const r = await fetch(`/api/runs/${id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph, simulate: false }),
      });
      if (!r.ok) throw new Error("confirm");
      setGraphDirty(false);
      setMsg("Confirmed. Open it in Studio to solve it.");
    } catch {
      setMsg("The circuit could not be saved. Check that Arc is still running.");
    }
  }

  const editing = waitsForYou(data); // otherwise the circuit is only shown; Open in Studio changes it

  return (
    <ReactFlowProvider>
    <div className={editing ? "canvas-lab" : "canvas-lab control-only"}>
      {editing ? <Palette onAdd={addPart} /> : null}
      <div className="flow-wrap">
        {editing ? (
          <p className="hint canvas-hint">
            Is this your circuit? Add, move or join parts until it is, then confirm it.
          </p>
        ) : null}
        {capMessage ? <p className="hint">{capMessage}</p> : null}
        {/* React Flow is 100% high whatever its style says, so the height belongs to the box around it. */}
        <div style={{ height: 400 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={(c) => {
            onNodesChange(c);
            if (c.some((x) => x.type === "remove" || (x.type === "position" && x.dragging === false))) {
              setGraphDirty(true);
            }
          }}
          onEdgesChange={(c) => {
            onEdgesChange(c);
            if (c.some((x) => x.type === "remove")) setGraphDirty(true);
          }}
          onConnect={onConnect}
          onNodeClick={(_, node) => setSelectedNodeId(node.id)}
          onPaneClick={() => setSelectedNodeId(null)}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={{ type: "step", style: EDGE_STYLE }}
          connectionLineType={ConnectionLineType.Step}
          connectionLineStyle={EDGE_STYLE}
          connectionMode={ConnectionMode.Loose}
          snapToGrid
          snapGrid={[GRID, GRID]}
          deleteKeyCode={editing ? ["Backspace", "Delete"] : null}
          nodesDraggable={editing}
          nodesConnectable={editing}
          elementsSelectable={editing}
          fitView
          fitViewOptions={{ maxZoom: 1.25 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={16} color="var(--ee-color-hairline)" />
        </ReactFlow>
        </div>
      </div>
      {editing ? (
        <div className="confirm-row">
          <button className="button-secondary" type="button" onClick={saveGraph}>
            Save circuit
          </button>
          <button className="button-primary" type="button" onClick={confirm}>
            Confirm circuit
          </button>
        </div>
      ) : null}
      {msg ? <p className="hint" role="status">{msg}</p> : null}
    </div>
    </ReactFlowProvider>
  );
}
