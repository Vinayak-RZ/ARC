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
import { HELP } from "../help.js";
import { Sym } from "../../../components/rich.jsx";
import { HelpContent } from "../../../components/HelpButton.jsx";
import { FLOW_IN_PAGE, NumbersTable, TextbookBody, TextbookPart } from "../../../components/TextbookPage.jsx";
import { Tex } from "../../control_studio/Tex.jsx";
import { ZoomTools } from "../DigitalToolbar.jsx";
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

export function LogicView({ logic, commit, timing, onMessage, message, fitApi, kmap, example, history }) {
  const [selectedId, setSelectedId] = useState(null);
  const { analysis, stim, setStim, pending, error, notice, fixedHazard } = timing;
  const flow = useMemo(() => logicToFlow(logic, analysis, selectedId), [logic, analysis, selectedId]);
  const [nodes, setNodes, onNodesChange] = useNodesState(flow.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flow.edges);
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
  const status = analysis ? timing.status : "";
  const ids = (list) => (list || []).join(" \u2192 ") || "-";
  const delayOf = (id) => logic.gates.find((g) => g.id === id)?.tpd_ns;
  const critGates = (crit?.nodes || []).filter((id) => delayOf(id) != null);
  const mhz = sp?.fmax_mhz != null ? `${+Number(sp.fmax_mhz).toFixed(1)} MHz` : "-";
  const glitches = analysis?.glitches || [];
  const truth = analysis?.truth;
  const flipText = toggle ? `${toggle.input} ${toggle.dir}` : "";
  const say = error
    ? error
    : !analysis
      ? pending
        ? "Checking the circuit..."
        : "Wire the circuit to see its timing."
      : `The slowest path takes ${fmtNs(crit?.delay_ns)} ns: ${ids(crit?.nodes)}. ${
          glitches.length
            ? `When ${toggle?.input} flips, ${[...new Set(glitches.map((g) => g.signal))].join(" and ")} glitches.`
            : hazards.length
              ? `${hazards.length === 1 ? "One change of input" : `${hazards.length} changes of input`} can still make it glitch.`
              : "No single change of input makes it glitch."
        }`;
  const rows = [
    { name: "Critical delay", value: `${fmtNs(crit?.delay_ns)} ns`, means: "The longest wait between an input changing and the output being right.", check: status, testId: "critical-delay" },
    { name: "Critical path", value: ids(crit?.nodes), means: "The slowest way through the circuit. It is drawn thicker in the picture.", check: status, testId: "critical-path" },
    ...((sp?.per_output || []).length > 1 ? sp.per_output.map((o) => ({ name: `Delay to ${o.output}`, value: `${fmtNs(o.delay_ns)} ns`, means: ids(o.path), check: status })) : []),
    { name: <>Fastest clock <Sym k="fmax" /></>, value: mhz, means: "How often you could use the circuit if each result must be ready first.", check: status },
    { name: "Depth", value: `${sp?.depth ?? "-"} gates`, means: "The most gates a signal passes through.", check: status },
    { name: "Hazards", value: hazards.length, tone: hazards.length ? "bad" : "ok", means: "Single input changes that can make an output blink to the wrong value.", check: status },
    { name: "Glitches in this run", value: glitches.length, tone: glitches.length ? "bad" : "ok", means: flipText ? `Wrong blinks when ${flipText} with the inputs you set.` : "Wrong blinks for the inputs you set.", check: status },
    ...Object.entries(exprs).map(([o, e]) => ({ name: `${o} =`, value: <span className="ds-sop">{e}</span>, means: "The shortest sum of products for this output.", check: status })),
  ];
  const empty = !logic.inputs.length && !logic.gates.length && !logic.outputs.length;

  return (
    <TextbookBody
      say={say}
      keys={[
        { name: "Critical delay", value: analysis ? `${fmtNs(crit?.delay_ns)} ns` : "-" },
        { name: "Fastest clock", value: mhz },
        { name: "Hazards", value: analysis ? hazards.length : "-", tone: hazards.length ? "bad" : null },
        { name: "Glitches", value: analysis ? glitches.length : "-", tone: glitches.length ? "bad" : null },
      ]}
      tools={{ picture: <ZoomTools onFit={() => fitApi.current?.(true)} /> }}
      picture={
        <>
      <div className="ds-canvas ds-logic-canvas tb-canvas" data-testid="logic-canvas">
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
          {...FLOW_IN_PAGE}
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
          <CanvasHint storageKey="arc.digital.logicHintDismissed">Drag from a pin onto another pin to wire</CanvasHint>
        </>
      }
      numbers={
        <>
          {error ? (
            <p role="status" data-testid="logic-error">
              {error}
            </p>
          ) : null}
          {analysis ? <NumbersTable data-testid="timing-summary" rows={rows} /> : !error ? <p>{pending ? "Checking timing..." : "Wire the circuit to see its numbers."}</p> : null}
          {truth?.vars?.length ? (
            <TextbookPart title="Truth table">
              <TruthTable truth={truth} />
            </TextbookPart>
          ) : null}
        </>
      }
      setup={
        <>
          {example}
          <TextbookPart title="Inputs for the graph">
                <div className="ds-stim" aria-label="Stimulus">
                  <span className="ds-stim-label">Start with</span>
                  <div className="ds-stim-bits">
                    {inputIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={`ds-bit${stim.initial[id] ? " is-high" : ""}`}
                        aria-pressed={!!stim.initial[id]}
                        aria-label={`${id}=${stim.initial[id] ? 1 : 0} at the start`}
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
          </TextbookPart>
          <TextbookPart title="Build the circuit">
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
          </TextbookPart>
        </>
      }
      graphs={
        analysis ? (
          <TextbookPart title="Every signal over time">
                <TimingWaveform
                  waveforms={analysis.waveforms}
                  glitches={analysis.glitches || []}
                  criticalDelay={crit?.delay_ns}
                  toggle={toggle}
                  order={order}
                  stale={stale}
                />
          </TextbookPart>
        ) : (
          <p>{pending ? "Checking timing..." : "Wire the circuit to see its signals."}</p>
        )
      }
      working={
        <>
          {analysis ? (
            <ol className="tb-steps">
              <li>
                <h3>Write each output as a sum of products</h3>
                <p className="ds-expr">
                  {Object.entries(exprs).map(([o, e]) => (
                    <span key={o}>
                      {o} = <span className="ds-sop">{e}</span>
                    </span>
                  ))}
                </p>
              </li>
              {critGates.length ? (
                <li data-testid="delay-working">
                  <h3>Add the delays along the slowest path</h3>
                  <p>{crit.nodes.map((id) => (delayOf(id) != null ? `${id} (${fmtNs(delayOf(id))} ns)` : id)).join(" \u2192 ")}</p>
                  <Tex tex={`${critGates.map((id) => fmtNs(delayOf(id))).join(" + ")} = ${fmtNs(crit.delay_ns)}\\ \\text{ns}`} />
                </li>
              ) : null}
              {sp?.fmax_mhz != null ? (
                <li>
                  <h3>Turn the delay into a clock limit</h3>
                  <Tex tex={`f_{max} = 1000 / ${fmtNs(crit?.delay_ns)} = ${+Number(sp.fmax_mhz).toFixed(1)}\\ \\text{MHz}`} />
                </li>
              ) : null}
            </ol>
          ) : null}
          <TextbookPart title={`Hazards${analysis ? ` (${hazards.length})` : ""}`}>
            {notice ? (
              <p className="ds-hazard-notice" role="status" data-testid="hazard-notice">
                {notice}
              </p>
            ) : null}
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
          </TextbookPart>
          <TextbookPart title="Start from a K-map">
            <p>A separate function F you can draw here, then turn into gates. Building replaces the circuit above; Undo brings it back.</p>
            {kmap}
          </TextbookPart>
        </>
      }
      notes={
        <div className="tb-two">
          <TextbookPart title="Reading timing and hazards">
            <HelpContent topic={HELP["logic.timing"]} />
          </TextbookPart>
          {history}
        </div>
      }
    />
  );
}

/** One row for each mix of inputs. */
function TruthTable({ truth }) {
  const n = truth.vars.length;
  const outs = Object.entries(truth.outputs || {}).map(([o, ones]) => [o, new Set(ones)]);
  return (
    <div className="tb-scroll ds-truth" tabIndex={0} role="group" aria-label="Truth table rows">
      <table className="ds-table ds-table-compact" data-testid="truth-table">
        <thead>
          <tr>
            {truth.vars.map((v) => (
              <th key={v}>{v}</th>
            ))}
            {outs.map(([o]) => (
              <th key={o}>{o}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 2 ** n }, (_, m) => (
            <tr key={m}>
              {truth.vars.map((v, k) => (
                <td key={v}>{(m >> (n - 1 - k)) & 1}</td>
              ))}
              {outs.map(([o, ones]) => (
                <td key={o}>
                  <strong>{ones.has(m) ? 1 : 0}</strong>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
