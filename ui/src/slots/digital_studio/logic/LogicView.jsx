import { LogIn, LogOut } from "lucide-react";
import { CanvasHint } from "../CanvasHint.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  ConnectionLineType,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { logicNodeTypes } from "./gateNodes.jsx";
import { logicEdgeTypes } from "./wireEdge.jsx";
import { mergeMeasured } from "../utils.js";
import { GateSymbol } from "./gateNodes.jsx";
import { HazardPanel } from "./HazardPanel.jsx";
import { HelpButton } from "../../../components/HelpButton.jsx";
import { HELP } from "../help.js";
import { Sym } from "../../../components/rich.jsx";
import { LogicInspector } from "./LogicInspector.jsx";
import { TimingWaveform } from "./TimingWaveform.jsx";
import {
  GATE_TYPES,
  MAX_GATES,
  MAX_INPUTS,
  MAX_OUTPUTS,
  fmtNs,
  isUnary,
  logicToFlow,
  maxFanin,
  nextId,
  topoOrder,
  removeNodes,
  wouldLoop,
} from "./logicModel.js";

const GRID = 16;

// Gate labels hang below the symbol and arrival pills above it, outside the node box, so the fit
// adds that room (in flow units) to the node bounds; nothing is ever cropped.
function fitLogic(inst, duration) {
  const nodes = inst.getNodes();
  if (!nodes.length) {
    inst.fitView({ padding: 0.25, maxZoom: 1.1, duration });
    return;
  }
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of nodes) {
    const w = n.measured?.width ?? n.width ?? 64;
    const h = n.measured?.height ?? n.height ?? 44;
    x0 = Math.min(x0, n.position.x);
    y0 = Math.min(y0, n.position.y);
    x1 = Math.max(x1, n.position.x + w);
    y1 = Math.max(y1, n.position.y + h);
  }
  inst.fitBounds(
    { x: x0 - 8, y: y0 - 26, width: x1 - x0 + 16, height: y1 - y0 + 26 + 28 },
    { padding: 0.06, maxZoom: 1.1, duration },
  );
}

export function LogicView({ logic, commit, timing, onMessage, message, caption, fitApi, kmap }) {
  const [selectedId, setSelectedId] = useState(null);
  const { analysis, stim, setStim, pending, error, notice, fixedHazard } = timing;
  const flow = useMemo(() => logicToFlow(logic, analysis, selectedId), [logic, analysis, selectedId]);
  const [nodes, setNodes, onNodesChange] = useNodesState(flow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flow.edges);
  const [dockTab, setDockTab] = useState("timing");
  const [pickedKey, setPickedKey] = useState(null);
  const fitRef = useRef(null);
  const skipFit = useRef(false);

  useEffect(() => {
    setNodes((prev) => mergeMeasured(prev, flow.nodes));
    setEdges(flow.edges);
  }, [flow, setNodes, setEdges]);

  const idSig = useMemo(
    () => [...logic.inputs, ...logic.gates, ...logic.outputs].map((n) => n.id).sort().join("|"),
    [logic],
  );
  const [ready, setReady] = useState(false);
  const firstIds = useRef(idSig);
  useEffect(() => {
    // The view is keyed by session, so the first signature is already fitted by onInit.
    if (firstIds.current === idSig) return undefined;
    firstIds.current = idSig;
    if (skipFit.current) {
      skipFit.current = false;
      return undefined;
    }
    const t = setTimeout(() => fitRef.current?.(false), 60);
    return () => clearTimeout(t);
  }, [idSig]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    const g = logic.gates.find((n) => n.id === selectedId);
    if (g) return { kind: "gate", node: g };
    const i = logic.inputs.find((n) => n.id === selectedId);
    if (i) return { kind: "input", node: i };
    const o = logic.outputs.find((n) => n.id === selectedId);
    return o ? { kind: "output", node: o } : null;
  }, [logic, selectedId]);

  // ---- palette ---------------------------------------------------------------------------
  const addNode = useCallback(
    (kind, type) => {
      const cap = { input: MAX_INPUTS, gate: MAX_GATES, output: MAX_OUTPUTS }[kind];
      const list = { input: logic.inputs, gate: logic.gates, output: logic.outputs }[kind];
      if (list.length >= cap) {
        onMessage(`At most ${cap} ${kind}s.`);
        return;
      }
      onMessage("");
      skipFit.current = true;
      // Id and slot come from the latest logic inside the updater: two quick clicks must not
      // both read the same render-time logic and collide on one id.
      let id = null;
      commit((l) => {
        id = nextId(l, kind);
        const n = { input: l.inputs, gate: l.gates, output: l.outputs }[kind].length;
        if (kind === "input") return { ...l, inputs: [...l.inputs, { id, x: 0, y: n * 80 }] };
        if (kind === "output") return { ...l, outputs: [...l.outputs, { id, from: null, x: 640, y: n * 80 }] };
        return {
          ...l,
          gates: [
            ...l.gates,
            {
              id,
              type,
              inputs: [],
              tpd_ns: l.default_tpd_ns || 2,
              x: 200 + (n % 4) * 120,
              y: 20 + Math.floor(n / 4) * 90 + (n % 2) * 40,
            },
          ],
        };
      }, `add_${kind}`);
      setSelectedId(id);
    },
    [logic, commit, onMessage],
  );

  // ---- wiring ----------------------------------------------------------------------------
  const onConnect = useCallback(
    (conn) => {
      const { source, target, targetHandle } = conn;
      if (!source || !target) return;
      if (logic.outputs.some((o) => o.id === source)) return;
      if (wouldLoop(logic, source, target)) {
        onMessage("That wire would close a combinational loop.");
        return;
      }
      const gate = logic.gates.find((g) => g.id === target);
      const out = logic.outputs.find((o) => o.id === target);
      if (!gate && !out) return;
      onMessage("");
      commit((l) => {
        if (out) return { ...l, outputs: l.outputs.map((o) => (o.id === target ? { ...o, from: source } : o)) };
        return {
          ...l,
          gates: l.gates.map((g) => {
            if (g.id !== target) return g;
            const k = Number(String(targetHandle || "").replace("in-", ""));
            const inputs = [...(g.inputs || [])];
            if (Number.isInteger(k) && k < inputs.length) inputs[k] = source;
            else if (inputs.length < maxFanin(g.type)) inputs.push(source);
            else inputs[inputs.length - 1] = source;
            return { ...g, inputs };
          }),
        };
      }, "connect");
    },
    [logic, commit, onMessage],
  );

  const onEdgesDelete = useCallback(
    (deleted) => {
      if (!deleted?.length) return;
      commit((l) => {
        const drop = new Map();
        const outs = new Set();
        for (const e of deleted) {
          if (e.data?.kind === "gate") drop.set(e.data.target, [...(drop.get(e.data.target) || []), e.data.k]);
          else if (e.data?.kind === "output") outs.add(e.data.target);
        }
        return {
          ...l,
          gates: l.gates.map((g) =>
            drop.has(g.id) ? { ...g, inputs: g.inputs.filter((_, k) => !drop.get(g.id).includes(k)) } : g,
          ),
          outputs: l.outputs.map((o) => (outs.has(o.id) ? { ...o, from: null } : o)),
        };
      }, "disconnect");
    },
    [commit],
  );

  const onNodesDelete = useCallback(
    (deleted) => {
      if (!deleted?.length) return;
      setSelectedId(null);
      commit((l) => removeNodes(l, deleted.map((n) => n.id)), "delete_node");
    },
    [commit],
  );

  const onNodeDragStop = useCallback(
    (_e, node) => {
      const cur = [...logic.inputs, ...logic.gates, ...logic.outputs].find((n) => n.id === node.id);
      if (!cur) return;
      const x = Math.round(node.position.x);
      const y = Math.round(node.position.y);
      if (x === Math.round(cur.x ?? 0) && y === Math.round(cur.y ?? 0)) return;
      const place = (n) => (n.id === node.id ? { ...n, x, y } : n);
      commit((l) => ({ ...l, inputs: l.inputs.map(place), gates: l.gates.map(place), outputs: l.outputs.map(place) }), "move");
    },
    [logic, commit],
  );

  const updateSelected = useCallback(
    (next) => {
      commit((l) => ({ ...l, gates: l.gates.map((g) => (g.id === next.id ? next : g)) }), "edit_gate", next.id);
    },
    [commit],
  );

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const id = selectedId;
    setSelectedId(null);
    commit((l) => removeNodes(l, [id]), "delete_node");
  }, [selectedId, commit]);

  // ---- dock ------------------------------------------------------------------------------
  const sp = analysis?.static;
  const crit = sp?.critical_path;
  const hazards = analysis?.hazards || [];
  const stale = pending && !!analysis;
  const inputIds = logic.inputs.map((n) => n.id);
  const exprs = analysis?.truth?.expr || {};
  const order = useMemo(() => topoOrder(logic), [logic]);
  const toggle = stim.toggle
    ? { input: stim.toggle, dir: stim.initial[stim.toggle] ? "\u2193" : "\u2191", at: stim.at_ns }
    : null;
  const hazKey = (h) => `${h.output}|${h.kind}|${h.changing}|${JSON.stringify(h.fixed)}`;
  const selectedHazard = hazards.find((h) => hazKey(h) === pickedKey) || hazards[0] || null;
  const empty = !logic.inputs.length && !logic.gates.length && !logic.outputs.length;

  return (
    <>
      <aside className="studio-palette-pane ds-palette" aria-label="Logic palette">
        <div className="studio-palette-sections ds-fade">
          <section className="studio-palette-section" aria-label="Gates">
            <h4 className="studio-palette-section-label">Gates</h4>
            <div className="ds-gate-palette">
              {GATE_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="ds-gate-btn"
                  aria-label={`Add ${t} gate`}
                  title={`Add ${t} gate`}
                  onClick={() => addNode("gate", t)}
                >
                  <GateSymbol type={t} fanin={isUnary(t) ? 1 : 2} />
                  <span>{t}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="studio-palette-section" aria-label="Ports">
            <h4 className="studio-palette-section-label">Ports</h4>
            <ul className="studio-palette-rows">
              <li>
                <button type="button" className="studio-palette-row" aria-label="Add input" onClick={() => addNode("input")}>
                  <LogIn size={16} strokeWidth={1.6} aria-hidden />
                  <span>Input</span>
                </button>
              </li>
              <li>
                <button type="button" className="studio-palette-row" aria-label="Add output" onClick={() => addNode("output")}>
                  <LogOut size={16} strokeWidth={1.6} aria-hidden />
                  <span>Output</span>
                </button>
              </li>
            </ul>
          </section>
          {message ? (
            <p className="hint ds-error-hint" role="status">
              {message}
            </p>
          ) : null}
          <LogicInspector selected={selected} onChange={updateSelected} onDelete={deleteSelected} />
        </div>
      </aside>

      <div className="ds-canvas ds-logic-canvas" data-testid="logic-canvas">
        <div className="ds-caption-row">
          {caption ? (
            <p className="ds-caption" data-testid="example-summary" title={caption}>
              {caption}
            </p>
          ) : (
            <span className="ds-caption" />
          )}
          <CanvasHint storageKey="arc.digital.logicHintDismissed">Drag from a pin onto another pin to wire</CanvasHint>
        </div>
        {empty ? (
          <div className="ds-empty-canvas">
            <p className="hint">Add an input, a gate and an output, then wire them together.</p>
          </div>
        ) : null}
        <div className={`ds-canvas-flow${ready ? " is-ready" : ""}`}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={logicNodeTypes}
          edgeTypes={logicEdgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onEdgesDelete={onEdgesDelete}
          onNodesDelete={onNodesDelete}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={(_e, n) => setSelectedId(n.id)}
          onPaneClick={() => setSelectedId(null)}
          deleteKeyCode={["Backspace", "Delete"]}
          connectionRadius={28}
          snapToGrid
          snapGrid={[GRID, GRID]}
          connectionLineType={ConnectionLineType.SmoothStep}
          minZoom={0.2}
          maxZoom={1.5}
          fitView
          fitViewOptions={{ padding: 0.12, maxZoom: 1.1, duration: 0 }}
          proOptions={{ hideAttribution: true }}
          onInit={(inst) => {
            fitRef.current = (animated) => fitLogic(inst, animated ? 160 : 0);
            if (fitApi) fitApi.current = fitRef.current;
            fitLogic(inst, 0);
            setReady(true);
          }}
        >
          <Background gap={8} color="var(--cs-border)" size={1} />
          <Background gap={32} color="var(--cs-border-strong)" size={1} offset={0} />
        </ReactFlow>
        </div>
      </div>

      <div className="ds-dock ds-logic-dock">
        <div className="ds-dock-head">
          <h3 className="ds-dock-title">Results</h3>
          <HelpButton topic={HELP["logic.timing"]} label="How to read timing and hazards" />
          <div className="ds-dock-tabs" role="tablist">
            {[
              ["timing", "Timing"],
              ["hazards", `Hazards${analysis ? ` (${hazards.length})` : ""}`],
              ["kmap", "K-map"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={dockTab === id}
                className={dockTab === id ? "is-active" : ""}
                onClick={() => setDockTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="ds-dock-body">
          {error && dockTab !== "kmap" ? (
            <p className="hint" role="status" data-testid="logic-error">
              {error}
            </p>
          ) : null}

          {notice && dockTab === "hazards" ? (
            <p className="ds-hazard-notice" role="status" data-testid="hazard-notice">
              {notice}
            </p>
          ) : null}

          {dockTab === "timing" && analysis ? (
            <div className="ds-timing-grid">
              <div className="ds-timing-side">
                <dl className="ds-stat-list" data-testid="timing-summary">
                  <div>
                    <dt>Critical delay</dt>
                    <dd data-testid="critical-delay">{fmtNs(crit?.delay_ns)} ns</dd>
                  </div>
                  <div>
                    <dt>
                      <Sym k="fmax" />
                    </dt>
                    <dd>{sp?.fmax_mhz != null ? `${+Number(sp.fmax_mhz).toFixed(1)} MHz` : "-"}</dd>
                  </div>
                  <div>
                    <dt>Depth</dt>
                    <dd>{sp?.depth ?? "-"} gates</dd>
                  </div>
                  <div className="is-wide">
                    <dt>Critical path</dt>
                    <dd data-testid="critical-path">{(crit?.nodes || []).join(" \u2192 ") || "-"}</dd>
                  </div>
                </dl>
                {Object.keys(exprs).length ? (
                  <p className="ds-expr">
                    {Object.entries(exprs).map(([o, e]) => (
                      <span key={o}>
                        {o} = <span className="ds-sop">{e}</span>
                      </span>
                    ))}
                  </p>
                ) : null}
                <div className="ds-stim" aria-label="Stimulus">
                  <span className="ds-stim-label">Start with</span>
                  <div className="ds-stim-bits">
                    {inputIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={`ds-bit${stim.initial[id] ? " is-high" : ""}`}
                        aria-pressed={!!stim.initial[id]}
                        aria-label={`Initial ${id}`}
                        onClick={() =>
                          setStim((s) => ({ ...s, initial: { ...stim.initial, [id]: stim.initial[id] ? 0 : 1 } }))
                        }
                      >
                        {id}={stim.initial[id] ? 1 : 0}
                      </button>
                    ))}
                  </div>
                  <label className="ds-stim-flip">
                    Then flip
                    <select
                      aria-label="Input to flip"
                      value={stim.toggle || ""}
                      onChange={(e) => setStim((s) => ({ ...s, initial: stim.initial, toggle: e.target.value }))}
                    >
                      {inputIds.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              <div className="ds-timing-plot">
                <TimingWaveform
                  waveforms={analysis.waveforms}
                  glitches={analysis.glitches || []}
                  criticalDelay={crit?.delay_ns}
                  toggle={toggle}
                  order={order}
                  stale={stale}
                />
              </div>
            </div>
          ) : null}
          {dockTab === "timing" && !analysis && !error ? (
            <p className="hint">{pending ? "Checking timing..." : "Wire the circuit to see its timing."}</p>
          ) : null}

          {dockTab === "kmap" ? kmap : null}

          {dockTab === "hazards" ? (
            <HazardPanel
              logic={logic}
              analysis={analysis}
              hazards={hazards}
              selected={selectedHazard}
              fixed={fixedHazard}
              stale={stale}
              toggle={toggle}
              order={order}
              onSelect={(h) => {
                setPickedKey(hazKey(h));
                timing.replayHazard(h);
              }}
              onFix={timing.addConsensus}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
