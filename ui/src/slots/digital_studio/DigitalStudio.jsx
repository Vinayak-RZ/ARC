import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MarkerType,
  useEdgesState,
  useNodesState,
  ConnectionLineType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { MascotState } from "../../components/MascotState.jsx";
import { studioNodeTypes } from "./nodes.jsx";
import { cellIndex, diagramToFlow, flowToDiagram, grayCodes, kmapAxes } from "./utils.js";
import "../../control-studio/studio.css";
import "../../digital-studio/studio.css";

const GRID = 16;

function nextStateId(states) {
  let i = states.length;
  let id = `S${i}`;
  const ids = new Set(states.map((s) => s.id));
  while (ids.has(id)) {
    i += 1;
    id = `S${i}`;
  }
  return id;
}

export function DigitalStudio({ autoBoot = false }) {
  const [templates, setTemplates] = useState([]);
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(false);
  const [bootError, setBootError] = useState("");
  const [bootKey, setBootKey] = useState(0);
  const [dockTab, setDockTab] = useState("table");
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [validateMsg, setValidateMsg] = useState(null);
  const [minimizeResult, setMinimizeResult] = useState(null);
  const [simResult, setSimResult] = useState(null);
  const [inputString, setInputString] = useState("1011");
  const [playIdx, setPlayIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [machineType, setMachineType] = useState("moore");
  const [capMessage, setCapMessage] = useState("");
  const playRef = useRef(null);
  const fitRef = useRef(null);
  const sessionId = session?.session_id;
  const revision = session?.revision ?? 0;
  const lastSimRev = session?.last_sim_revision;
  const resultsStale = simResult && lastSimRev != null && revision > lastSimRev;

  const activeState =
    playIdx >= 0 && simResult?.trace?.[playIdx]
      ? simResult.trace[playIdx].next
      : playIdx === -1 && simResult?.trace?.length
        ? simResult.trace[0]?.state
        : simResult?.final_state || null;

  const paint = useCallback(
    (diagram, active) => {
      const { nodes: n, edges: e } = diagramToFlow(diagram, active);
      setNodes(n);
      setEdges(e);
    },
    [setNodes, setEdges],
  );

  const loadSession = useCallback(
    (sid) =>
      fetch(`/api/digital-studio/sessions/${sid}`)
        .then((r) => r.json())
        .then((p) => {
          if (p.error) throw new Error(p.error);
          setSession(p);
          setMachineType(p.diagram?.meta?.machine_type || "moore");
          setInputString(p.diagram?.meta?.sim_example || "1011");
          const panel = p.diagram?.meta?.active_panel;
          if (panel === "kmap" || panel === "truth") setDockTab(panel === "truth" ? "truth" : "kmap");
          else if (panel === "fsm") setDockTab("table");
          paint(p.diagram, null);
          if (p.last_sim) setSimResult(p.last_sim);
          return p;
        }),
    [paint],
  );

  useEffect(() => {
    fetch("/api/digital-studio/palette")
      .then((r) => r.json())
      .then((d) => setTemplates(d.templates || []))
      .catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get("session");
    if (sid) {
      setBooting(true);
      loadSession(sid)
        .catch((e) => setBootError(String(e.message || e)))
        .finally(() => setBooting(false));
      return;
    }
    if (!autoBoot) return;
    setBooting(true);
    fetch("/api/digital-studio/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Sequence detector 101", golden: "sequence_detector_101" }),
    })
      .then((r) => r.json())
      .then((p) => {
        if (p.error) throw new Error(p.error);
        const url = new URL(window.location.href);
        url.searchParams.set("view", "studio");
        url.searchParams.set("tab", "digital");
        url.searchParams.set("session", p.session_id);
        window.history.replaceState({}, "", url.toString());
        setSession(p);
        setMachineType(p.diagram?.meta?.machine_type || "moore");
        setInputString(p.diagram?.meta?.sim_example || "1011");
        paint(p.diagram, null);
      })
      .catch((e) => setBootError(String(e.message || e)))
      .finally(() => setBooting(false));
  }, [autoBoot, bootKey, loadSession, paint]);

  useEffect(() => {
    if (!session?.diagram) return;
    paint(session.diagram, activeState);
  }, [activeState, session?.diagram, paint]);

  useEffect(() => {
    if (!playing || !simResult?.trace?.length) return undefined;
    playRef.current = setInterval(() => {
      setPlayIdx((i) => {
        const next = i + 1;
        if (next >= simResult.trace.length) {
          setPlaying(false);
          return simResult.trace.length - 1;
        }
        return next;
      });
    }, 400);
    return () => clearInterval(playRef.current);
  }, [playing, simResult]);

  function persistDiagram(nextDiagram, op = "edit") {
    if (!sessionId) return;
    fetch(`/api/digital-studio/sessions/${sessionId}/diagram`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diagram: nextDiagram, author: "human", op }),
    })
      .then((r) => r.json())
      .then((p) => {
        if (p.error) {
          setCapMessage(p.error);
          return;
        }
        setSession((s) => ({ ...s, ...p, diagram: p.diagram, revision: p.revision }));
        paint(p.diagram, activeState);
      });
  }

  function startTemplate(e) {
    const id = e.currentTarget.dataset.id;
    const title = e.currentTarget.dataset.title || "Digital Studio";
    setBooting(true);
    setBootError("");
    fetch("/api/digital-studio/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, golden: id }),
    })
      .then((r) => r.json())
      .then((p) => {
        if (p.error) throw new Error(p.error);
        const url = new URL(window.location.href);
        url.searchParams.set("view", "studio");
        url.searchParams.set("tab", "digital");
        url.searchParams.set("session", p.session_id);
        window.history.replaceState({}, "", url.toString());
        setSession(p);
        setMachineType(p.diagram?.meta?.machine_type || "moore");
        setInputString(p.diagram?.meta?.sim_example || "");
        paint(p.diagram, null);
        setSimResult(null);
      })
      .catch((err) => setBootError(String(err.message || err)))
      .finally(() => setBooting(false));
  }

  function addState() {
    const diagram = session?.diagram;
    if (!diagram) return;
    if ((diagram.fsm?.states || []).length >= 16) {
      setCapMessage("At most 16 states.");
      return;
    }
    const id = nextStateId(diagram.fsm.states || []);
    const next = {
      ...diagram,
      fsm: {
        ...diagram.fsm,
        states: [
          ...(diagram.fsm.states || []),
          {
            id,
            label: id,
            output: "0",
            initial: !(diagram.fsm.states || []).some((s) => s.initial),
            x: 80 + (diagram.fsm.states || []).length * 40,
            y: 120,
          },
        ],
      },
      meta: { ...diagram.meta, sync: "from_fsm" },
    };
    persistDiagram(next, "add_state");
  }

  function onConnect(conn) {
    const diagram = session?.diagram;
    if (!diagram) return;
    if ((diagram.fsm?.transitions || []).length >= 32) {
      setCapMessage("At most 32 transitions.");
      return;
    }
    const tid = `t${Date.now().toString(36)}`;
    const next = {
      ...diagram,
      fsm: {
        ...diagram.fsm,
        transitions: [
          ...(diagram.fsm.transitions || []),
          {
            id: tid,
            from: conn.source,
            to: conn.target,
            input: "0",
            output: machineType === "mealy" ? "0" : null,
          },
        ],
      },
      meta: { ...diagram.meta, sync: "from_fsm" },
    };
    persistDiagram(next, "connect");
  }

  function onNodeDragStop(_e, node) {
    if (!session?.diagram) return;
    const next = flowToDiagram(session.diagram, nodes.map((n) => (n.id === node.id ? node : n)), edges);
    persistDiagram(next, "move");
  }

  function onEdgesDelete(deleted) {
    if (!session?.diagram || !deleted?.length) return;
    const ids = new Set(deleted.map((e) => e.id));
    const next = {
      ...session.diagram,
      fsm: {
        ...session.diagram.fsm,
        transitions: (session.diagram.fsm.transitions || []).filter((t) => !ids.has(t.id)),
      },
      meta: { ...session.diagram.meta, sync: "from_fsm" },
    };
    persistDiagram(next, "disconnect");
  }

  function setMachine(nextType) {
    if (!session?.diagram || nextType === machineType) return;
    if (!window.confirm(`Switch to ${nextType}? Transition outputs may be cleared.`)) return;
    const diagram = {
      ...session.diagram,
      meta: { ...session.diagram.meta, machine_type: nextType },
      fsm: {
        ...session.diagram.fsm,
        transitions: (session.diagram.fsm.transitions || []).map((t) => ({
          ...t,
          output: nextType === "mealy" ? t.output ?? "0" : null,
        })),
      },
    };
    setMachineType(nextType);
    persistDiagram(diagram, "set_machine_type");
  }

  function runValidate() {
    if (!sessionId) return;
    fetch(`/api/digital-studio/sessions/${sessionId}/validate`, { method: "POST" })
      .then((r) => r.json())
      .then(setValidateMsg);
  }

  function runMinimize() {
    if (!sessionId) return;
    fetch(`/api/digital-studio/sessions/${sessionId}/minimize`, { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        setMinimizeResult(d);
        setDockTab("kmap");
      });
  }

  function runSimulate() {
    if (!sessionId) return;
    fetch(`/api/digital-studio/sessions/${sessionId}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input_string: inputString }),
    })
      .then((r) => r.json())
      .then((d) => {
        setSimResult(d);
        setPlayIdx(-1);
        setDockTab("sim");
        setSession((s) =>
          s
            ? {
                ...s,
                last_sim: d,
                last_sim_revision: s.revision,
              }
            : s,
        );
      });
  }

  function toggleMinterm(idx) {
    const diagram = session?.diagram;
    if (!diagram) return;
    const mt = new Set(diagram.combinational?.minterms || []);
    const dc = new Set(diagram.combinational?.dont_cares || []);
    if (mt.has(idx)) {
      mt.delete(idx);
      dc.add(idx);
    } else if (dc.has(idx)) {
      dc.delete(idx);
    } else {
      mt.add(idx);
    }
    const next = {
      ...diagram,
      combinational: {
        ...diagram.combinational,
        minterms: [...mt].sort((a, b) => a - b),
        dont_cares: [...dc].sort((a, b) => a - b),
      },
      meta: { ...diagram.meta, active_panel: "kmap", sync: "from_fsm" },
    };
    persistDiagram(next, "set_minterms");
  }

  function updateTableCell(rowIdx, field, value) {
    const diagram = session?.diagram;
    if (!diagram) return;
    const rows = [...(diagram.transition_table?.rows || [])];
    rows[rowIdx] = { ...rows[rowIdx], [field]: value };
    const next = {
      ...diagram,
      transition_table: { rows },
      meta: { ...diagram.meta, sync: "from_table" },
    };
    persistDiagram(next, "edit_table");
  }

  const kmap = useMemo(() => {
    const n = session?.diagram?.combinational?.n_vars || 3;
    const { rowBits, colBits } = kmapAxes(n);
    const rows = grayCodes(rowBits);
    const cols = grayCodes(colBits);
    return { n, rows, cols, rowBits, colBits };
  }, [session?.diagram?.combinational?.n_vars]);

  if (!sessionId && !session && !booting && bootKey === 0 && !autoBoot) {
    return (
      <section className="ds-app digital-studio studio-idle card-surface">
        <h2>Digital — FSM &amp; logic</h2>
        <p className="hint">Build state machines, transition tables, and K-maps. Simulate input sequences.</p>
        <div className="learn-lab-grid studio-pick-grid">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="learn-lab-card"
              data-id={t.id}
              data-title={t.title}
              onClick={startTemplate}
            >
              <strong>{t.title}</strong>
              <span className="hint">{t.blurb}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (booting) {
    return (
      <section className="ds-app digital-studio studio studio-booting">
        <MascotState kind="loading" title="Opening Digital Studio…" message="Loading session." />
      </section>
    );
  }
  if (bootError && !session) {
    return (
      <section className="ds-app digital-studio studio studio-booting">
        <MascotState
          kind="error"
          title="Studio did not start"
          message={bootError}
          actionLabel="Retry"
          onAction={() => {
            setBootError("");
            setBootKey((k) => k + 1);
            setBooting(true);
          }}
        />
      </section>
    );
  }

  const statesEmpty = !(session?.diagram?.fsm?.states || []).length;

  return (
    <section className="ds-app digital-studio studio">
      <ReactFlowProvider>
        <header className="studio-bar" aria-label="Digital Studio toolbar">
          <nav className="studio-crumb" aria-label="Breadcrumb">
            <span>Studio</span>
            <span className="breadcrumb-sep">/</span>
            <span className="breadcrumb-current">{session?.diagram?.title || "Digital"}</span>
            {resultsStale ? <span className="ds-badge-stale">Results stale</span> : null}
          </nav>
          <div className="studio-segment" role="group" aria-label="Machine type">
            <button type="button" className={machineType === "moore" ? "is-active" : ""} aria-pressed={machineType === "moore"} onClick={() => setMachine("moore")}>
              Moore
            </button>
            <button type="button" className={machineType === "mealy" ? "is-active" : ""} aria-pressed={machineType === "mealy"} onClick={() => setMachine("mealy")}>
              Mealy
            </button>
          </div>
          <div className="studio-bar-actions">
            <button
              type="button"
              className="cs-btn cs-btn-secondary"
              onClick={() =>
                fetch(`/api/digital-studio/sessions/${sessionId}/undo`, { method: "POST", body: "{}" }).then(() =>
                  loadSession(sessionId),
                )
              }
            >
              Undo
            </button>
            <button type="button" className="cs-btn cs-btn-secondary" onClick={runValidate}>
              Validate
            </button>
            <button type="button" className="cs-btn cs-btn-secondary" onClick={runMinimize}>
              Minimize
            </button>
            <button
              type="button"
              className={`cs-btn cs-btn-primary cs-simulate-btn${resultsStale ? " is-stale" : ""}`}
              onClick={runSimulate}
            >
              {resultsStale ? "Simulate again" : "Simulate"}
            </button>
          </div>
        </header>

        <aside className="ds-palette" aria-label="Palette">
          <p className="hint">FSM</p>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={addState}>
            Add state
          </button>
          <p className="hint" style={{ marginTop: 12 }}>
            Drag a port to another state to add a transition. Cap: 16 states / 32 transitions.
          </p>
          {capMessage ? <p className="hint" style={{ color: "var(--ee-semantic-down)" }}>{capMessage}</p> : null}
        </aside>

        <div className="ds-canvas">
          {statesEmpty ? (
            <div className="ds-empty-canvas">
              <p className="hint">Add a state to begin</p>
              <button type="button" className="cs-btn cs-btn-primary" onClick={addState}>
                Add state
              </button>
            </div>
          ) : null}
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={studioNodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onEdgesDelete={onEdgesDelete}
            onNodeDragStop={onNodeDragStop}
            deleteKeyCode={["Backspace", "Delete"]}
            snapToGrid
            snapGrid={[GRID, GRID]}
            connectionLineType={ConnectionLineType.SmoothStep}
            defaultEdgeOptions={{
              type: "smoothstep",
              markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
            }}
            fitView
            onInit={(inst) => {
              fitRef.current = () => inst.fitView({ padding: 0.2 });
            }}
          >
            <Background gap={GRID} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>

        <div className="ds-dock">
          <div className="ds-dock-tabs" role="tablist">
            {[
              ["table", "Transition table"],
              ["truth", "Truth table"],
              ["kmap", "K-map"],
              ["sim", "Sim"],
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
          <div className="ds-dock-body">
            {dockTab === "table" ? (
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>State</th>
                    <th>Input</th>
                    <th>Next</th>
                    <th>Output</th>
                  </tr>
                </thead>
                <tbody>
                  {(session?.diagram?.transition_table?.rows || []).map((row, i) => (
                    <tr key={`${row.state}-${row.input}-${i}`}>
                      <td>{row.state}</td>
                      <td>{row.input}</td>
                      <td>
                        <input
                          aria-label={`Next state for ${row.state} / ${row.input}`}
                          value={row.next || ""}
                          onChange={(e) => updateTableCell(i, "next", e.target.value)}
                          style={{ width: "100%", fontFamily: "inherit", border: "none", textAlign: "center" }}
                        />
                      </td>
                      <td>{row.output ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}

            {dockTab === "truth" ? (
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>m</th>
                    <th>F</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 2 ** (session?.diagram?.combinational?.n_vars || 3) }, (_, i) => {
                    const mt = new Set(session?.diagram?.combinational?.minterms || []);
                    const dc = new Set(session?.diagram?.combinational?.dont_cares || []);
                    const val = mt.has(i) ? "1" : dc.has(i) ? "X" : "0";
                    return (
                      <tr key={i}>
                        <td>{i}</td>
                        <td
                          className="ds-cell-btn"
                          tabIndex={0}
                          onClick={() => toggleMinterm(i)}
                          onKeyDown={(e) => {
                            if (e.key === " " || e.key === "Enter") {
                              e.preventDefault();
                              toggleMinterm(i);
                            }
                          }}
                        >
                          {val}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}

            {dockTab === "kmap" ? (
              <div>
                <div
                  className="ds-kmap"
                  style={{
                    gridTemplateColumns: `48px repeat(${kmap.cols.length}, 48px)`,
                  }}
                >
                  <div />
                  {kmap.cols.map((c) => (
                    <div key={c} className="hint" style={{ textAlign: "center" }}>
                      {c}
                    </div>
                  ))}
                  {kmap.rows.map((r) => (
                    <Fragment key={`row-${r}`}>
                      <div className="hint">{r}</div>
                      {kmap.cols.map((c) => {
                        const idx = cellIndex(r, c);
                        const mt = new Set(session?.diagram?.combinational?.minterms || []);
                        const dc = new Set(session?.diagram?.combinational?.dont_cares || []);
                        const val = mt.has(idx) ? "1" : dc.has(idx) ? "X" : "0";
                        return (
                          <button
                            key={`${r}-${c}`}
                            type="button"
                            className={`ds-kmap-cell${val === "1" ? " is-one" : ""}${val === "X" ? " is-x" : ""}`}
                            onClick={() => toggleMinterm(idx)}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
                {minimizeResult?.sop ? (
                  <p className="ds-results">
                    SOP: <span className="ds-sop">{minimizeResult.sop}</span> · literals{" "}
                    {minimizeResult.literal_count}
                  </p>
                ) : (
                  <p className="hint" style={{ marginTop: 8 }}>
                    Paint 1 / X cells, then Minimize.
                  </p>
                )}
              </div>
            ) : null}

            {dockTab === "sim" ? (
              <div>
                <div className="ds-sim-controls">
                  <label>
                    Input{" "}
                    <input
                      type="text"
                      value={inputString}
                      onChange={(e) => setInputString(e.target.value)}
                      aria-label="Simulation input string"
                    />
                  </label>
                  <button type="button" className="cs-btn cs-btn-secondary" onClick={runSimulate}>
                    Simulate
                  </button>
                  <button
                    type="button"
                    className="cs-btn cs-btn-secondary"
                    onClick={() => setPlayIdx((i) => Math.min((simResult?.trace?.length || 1) - 1, i + 1))}
                    disabled={!simResult?.trace?.length}
                  >
                    Step
                  </button>
                  <button
                    type="button"
                    className="cs-btn cs-btn-secondary"
                    onClick={() => setPlaying((p) => !p)}
                    disabled={!simResult?.trace?.length}
                  >
                    {playing ? "Pause" : "Play"}
                  </button>
                  <button
                    type="button"
                    className="cs-btn cs-btn-secondary"
                    onClick={() => {
                      setPlaying(false);
                      setPlayIdx(-1);
                    }}
                  >
                    Reset
                  </button>
                </div>
                {simResult && !simResult.ok ? (
                  <p className="hint" style={{ color: "var(--ee-semantic-down)" }}>
                    {(simResult.errors || []).join("; ") || simResult.error}
                  </p>
                ) : null}
                {simResult?.ok ? (
                  <>
                    <p className="hint">
                      output=<span className="ds-sop">{simResult.output_string}</span> · final=
                      {simResult.final_state}
                    </p>
                    <div
                      className={`ds-timing${resultsStale ? " is-stale" : ""}`}
                      style={{ "--ds-steps": Math.max(1, simResult.trace?.length || 1) }}
                    >
                      {playIdx >= 0 ? (
                        <div className="ds-playhead" style={{ left: `${64 + playIdx * 38 + 18}px` }} />
                      ) : null}
                      <div className="ds-timing-row">
                        <span>in</span>
                        {(simResult.trace || []).map((t) => (
                          <span key={`in-${t.t}`} className={`ds-timing-cell${t.input === "1" ? " is-high" : ""}`}>
                            {t.input}
                          </span>
                        ))}
                      </div>
                      <div className="ds-timing-row">
                        <span>out</span>
                        {(simResult.trace || []).map((t) => (
                          <span key={`out-${t.t}`} className={`ds-timing-cell${t.output === "1" ? " is-high" : ""}`}>
                            {t.output}
                          </span>
                        ))}
                      </div>
                      <div className="ds-timing-row">
                        <span>state</span>
                        {(simResult.trace || []).map((t) => (
                          <span key={`st-${t.t}`} className="ds-timing-cell">
                            {t.next}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="hint">Run Simulate to see the timing strip.</p>
                )}
              </div>
            ) : null}
          </div>
          {validateMsg ? (
            <div className="ds-results" role="status">
              {validateMsg.ok ? "Valid" : "Invalid"}: {(validateMsg.errors || []).join("; ") || "ok"}
              {(validateMsg.warnings || []).length ? ` · warnings: ${validateMsg.warnings.slice(0, 3).join("; ")}` : ""}
            </div>
          ) : null}
        </div>
      </ReactFlowProvider>
    </section>
  );
}
