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
  ConnectionMode,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { MascotState } from "../../components/MascotState.jsx";
import { studioNodeTypes } from "./nodes.jsx";
import { cellIndex, diagramToFlow, flowToDiagram, grayCodes, kmapAxes } from "./utils.js";
import { LogicView } from "./logic/LogicView.jsx";
import { StatusChip } from "./logic/StatusChip.jsx";
import { EMPTY_LOGIC } from "./logic/logicModel.js";
import { fromSop } from "./logic/timingApi.js";
import { useLogicTiming } from "./logic/useLogicTiming.js";
import "../../control-studio/studio.css";
import "../../digital-studio/studio.css";
import "../../digital-studio/logic.css";

const LOGIC_GOLDENS = [
  { id: "hazard_static1", title: "Static-1 hazard (AB' + BC)" },
  { id: "full_adder_carry", title: "Full adder carry and sum" },
  { id: "ripple_carry_2bit", title: "2-bit ripple-carry adder" },
];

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

export function DigitalStudio({ autoBoot = false, initialGolden = "", urlTab = "digital" }) {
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
  const [selectedStateId, setSelectedStateId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [activeView, setActiveView] = useState("fsm");
  const [logic, setLogic] = useState(EMPTY_LOGIC);
  const [goldenId, setGoldenId] = useState("");
  const [logicMsg, setLogicMsg] = useState("");
  const logicRef = useRef(EMPTY_LOGIC);
  const diagramRef = useRef(null);
  const putChain = useRef(Promise.resolve());
  const sessionIdRef = useRef(null);
  const playRef = useRef(null);
  const fitRef = useRef(null);
  const sessionId = session?.session_id;
  const revision = session?.revision ?? 0;
  const lastSimRev = session?.last_sim_revision;
  const resultsStale = simResult && lastSimRev != null && revision > lastSimRev;

  sessionIdRef.current = sessionId;

  const applyLogic = useCallback((p) => {
    const next = p?.diagram?.logic || EMPTY_LOGIC;
    logicRef.current = next;
    setLogic(next);
    setActiveView(p?.diagram?.meta?.active_view === "logic" ? "logic" : "fsm");
    setGoldenId((cur) => cur || String(p?.diagram?.id || "").replace(/^golden-/, "").replace(/-/g, "_"));
    diagramRef.current = p?.diagram || null;
  }, []);

  const commitLogic = useCallback((fn, op = "edit_logic") => {
    const next = fn(logicRef.current);
    logicRef.current = next;
    setLogic(next);
    setLogicMsg("");
    putChain.current = putChain.current.then(() => {
      const base = diagramRef.current;
      if (!base || !sessionIdRef.current) return null;
      const diagram = { ...base, logic: logicRef.current, meta: { ...base.meta, active_view: "logic" } };
      return fetch(`/api/digital-studio/sessions/${sessionIdRef.current}/diagram`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diagram, author: "human", op }),
      })
        .then((r) => r.json())
        .then((p) => {
          if (p.error) {
            setLogicMsg(`Not saved yet: ${p.error}`);
            return;
          }
          diagramRef.current = p.diagram;
          setSession((cur) => (cur ? { ...cur, revision: p.revision, diagram: p.diagram } : cur));
        })
        .catch(() => setLogicMsg("Not saved yet: the studio server did not answer."));
    });
  }, []);

  const timing = useLogicTiming({
    logic,
    active: activeView === "logic" && !!sessionId,
    resetKey: sessionId,
    commit: commitLogic,
  });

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
          applyLogic(p);
          setMachineType(p.diagram?.meta?.machine_type || "moore");
          setInputString(p.diagram?.meta?.sim_example || "1011");
          const panel = p.diagram?.meta?.active_panel;
          if (panel === "kmap" || panel === "truth") setDockTab(panel === "truth" ? "truth" : "kmap");
          else if (panel === "fsm") setDockTab("table");
          paint(p.diagram, null);
          if (p.last_sim) setSimResult(p.last_sim);
          return p;
        }),
    [paint, applyLogic],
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
      body: JSON.stringify(
        initialGolden
          ? { title: "Digital Studio", golden: initialGolden }
          : { title: "Sequence detector 101", golden: "sequence_detector_101" },
      ),
    })
      .then((r) => r.json())
      .then((p) => {
        if (p.error) throw new Error(p.error);
        const url = new URL(window.location.href);
        url.searchParams.set("view", "studio");
        url.searchParams.set("tab", urlTab);
        url.searchParams.set("session", p.session_id);
        window.history.replaceState({}, "", url.toString());
        setSession(p);
        applyLogic(p);
        setGoldenId(initialGolden || "sequence_detector_101");
        setMachineType(p.diagram?.meta?.machine_type || "moore");
        setInputString(p.diagram?.meta?.sim_example || "1011");
        paint(p.diagram, null);
      })
      .catch((e) => setBootError(String(e.message || e)))
      .finally(() => setBooting(false));
  }, [autoBoot, bootKey, loadSession, paint, applyLogic, initialGolden, urlTab]);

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
        diagramRef.current = p.diagram;
        setSession((s) => ({ ...s, ...p, diagram: p.diagram, revision: p.revision }));
        paint(p.diagram, activeState);
      });
  }

  function startTemplate(e) {
    openGolden(e.currentTarget.dataset.id, e.currentTarget.dataset.title || "Digital Studio");
  }

  function openGolden(id, title) {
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
        url.searchParams.set("tab", urlTab);
        url.searchParams.set("session", p.session_id);
        window.history.replaceState({}, "", url.toString());
        setSession(p);
        applyLogic(p);
        setGoldenId(id);
        setLogicMsg("");
        setMachineType(p.diagram?.meta?.machine_type || "moore");
        setInputString(p.diagram?.meta?.sim_example || "");
        paint(p.diagram, null);
        setSimResult(null);
        setMinimizeResult(null);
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
    if (!diagram || !conn?.source || !conn?.target) return;
    if ((diagram.fsm?.transitions || []).length >= 32) {
      setCapMessage("At most 32 transitions.");
      return;
    }
    const dup = (diagram.fsm.transitions || []).some(
      (t) => t.from === conn.source && t.to === conn.target && String(t.input) === "0",
    );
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
            input: dup ? "1" : "0",
            output: machineType === "mealy" ? "0" : null,
            sourceHandle: conn.sourceHandle || null,
            targetHandle: conn.targetHandle || null,
          },
        ],
      },
      meta: { ...diagram.meta, sync: "from_fsm" },
    };
    setCapMessage("");
    persistDiagram(next, "connect");
  }

  function cycleEdgeInput(edgeId) {
    const diagram = session?.diagram;
    if (!diagram || !edgeId) return;
    const transitions = (diagram.fsm?.transitions || []).map((t) => {
      if (t.id !== edgeId) return t;
      const nextIn = String(t.input) === "0" ? "1" : "0";
      if (machineType === "mealy") {
        // cycle 0/0 → 0/1 → 1/0 → 1/1
        const a = String(t.input || "0");
        const b = String(t.output || "0");
        if (a === "0" && b === "0") return { ...t, input: "0", output: "1" };
        if (a === "0" && b === "1") return { ...t, input: "1", output: "0" };
        if (a === "1" && b === "0") return { ...t, input: "1", output: "1" };
        return { ...t, input: "0", output: "0" };
      }
      return { ...t, input: nextIn };
    });
    persistDiagram(
      { ...diagram, fsm: { ...diagram.fsm, transitions }, meta: { ...diagram.meta, sync: "from_fsm" } },
      "edit_edge",
    );
  }

  function updateSelectedState(patch) {
    const diagram = session?.diagram;
    if (!diagram || !selectedStateId) return;
    const states = (diagram.fsm?.states || []).map((s) => {
      if (s.id !== selectedStateId) {
        if (patch.initial) return { ...s, initial: false };
        return s;
      }
      return { ...s, ...patch };
    });
    persistDiagram(
      { ...diagram, fsm: { ...diagram.fsm, states }, meta: { ...diagram.meta, sync: "from_fsm" } },
      "edit_state",
    );
  }

  function deleteSelectedState() {
    const diagram = session?.diagram;
    if (!diagram || !selectedStateId) return;
    const states = (diagram.fsm?.states || []).filter((s) => s.id !== selectedStateId);
    const transitions = (diagram.fsm?.transitions || []).filter(
      (t) => t.from !== selectedStateId && t.to !== selectedStateId,
    );
    if (states.length && !states.some((s) => s.initial)) states[0].initial = true;
    setSelectedStateId(null);
    persistDiagram(
      { ...diagram, fsm: { states, transitions }, meta: { ...diagram.meta, sync: "from_fsm" } },
      "delete_state",
    );
  }

  function deleteSelectedEdge() {
    const diagram = session?.diagram;
    if (!diagram || !selectedEdgeId) return;
    const transitions = (diagram.fsm?.transitions || []).filter((t) => t.id !== selectedEdgeId);
    setSelectedEdgeId(null);
    persistDiagram(
      { ...diagram, fsm: { ...diagram.fsm, transitions }, meta: { ...diagram.meta, sync: "from_fsm" } },
      "disconnect",
    );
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

  function switchView(view) {
    if (view === activeView || !diagramRef.current) return;
    setActiveView(view);
    persistDiagram({ ...diagramRef.current, meta: { ...diagramRef.current.meta, active_view: view } }, "set_view");
  }

  function buildFromKmap() {
    if (!sessionId) return;
    setLogicMsg("");
    fetch(`/api/digital-studio/sessions/${sessionId}/minimize`, { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        setMinimizeResult(d);
        const n = session?.diagram?.combinational?.n_vars || 3;
        const vars = "ABCD".slice(0, n).split("");
        if (!d?.sop || d.sop === "0" || d.sop === "1") {
          throw new Error("Paint some K-map cells first; the minimised expression is constant.");
        }
        return fromSop(vars, { F: d.sop }, 2);
      })
      .then((r) => {
        setActiveView("logic");
        commitLogic(() => r.logic, "from_kmap");
      })
      .catch((e) => {
        setLogicMsg(String(e.message || e));
        setActiveView("logic");
      });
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
      <section className="ds-app digital-studio studio-idle">
        <h2>Digital: FSM and logic</h2>
        <p className="hint">Build state machines, transition tables, and K-maps. Simulate input sequences.</p>
        <div className="studio-pick-list">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="studio-pick-row"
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

  const presetList = [...templates, ...LOGIC_GOLDENS.filter((g) => !templates.some((t) => t.id === g.id))];
  const statesEmpty = !(session?.diagram?.fsm?.states || []).length;

  return (
    <section className={`ds-app digital-studio studio${activeView === "logic" ? " is-logic" : ""}`}>
      <ReactFlowProvider>
        <header className="studio-bar" aria-label="Digital Studio toolbar">
          <div className="studio-bar-title">
            <label className="ds-preset-field">
              <span className="hint">Example</span>
              <select
                className="ds-preset-select"
                aria-label="Preset"
                value={goldenId}
                onChange={(e) => {
                  const g = presetList.find((p) => p.id === e.target.value);
                  if (g) openGolden(g.id, g.title);
                }}
              >
                {goldenId ? null : (
                  <option value="" disabled>
                    Choose
                  </option>
                )}
                {presetList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="studio-segment" role="group" aria-label="View">
              <button type="button" className={activeView === "fsm" ? "is-active" : ""} aria-pressed={activeView === "fsm"} onClick={() => switchView("fsm")}>
                State machine
              </button>
              <button type="button" className={activeView === "logic" ? "is-active" : ""} aria-pressed={activeView === "logic"} onClick={() => switchView("logic")}>
                Logic &amp; timing
              </button>
            </div>
            {activeView === "fsm" ? (
            <div className="studio-segment" role="group" aria-label="Machine type">
              <button type="button" className={machineType === "moore" ? "is-active" : ""} aria-pressed={machineType === "moore"} onClick={() => setMachine("moore")}>
                Moore
              </button>
              <button type="button" className={machineType === "mealy" ? "is-active" : ""} aria-pressed={machineType === "mealy"} onClick={() => setMachine("mealy")}>
                Mealy
              </button>
            </div>
            ) : null}
            {activeView === "fsm" && resultsStale ? <span className="ds-badge-stale">Results stale</span> : null}
          </div>
          <div className="studio-bar-actions">
            {activeView === "logic" ? (
              <>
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
                <button type="button" className="cs-btn cs-btn-secondary" onClick={buildFromKmap} title="Turn the minimised K-map expression into gates">
                  Build from K-map
                </button>
                <StatusChip status={timing.status} testId="toolbar-status" />
              </>
            ) : (
              <>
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
              </>
            )}
          </div>
        </header>

        {activeView === "logic" ? (
          <LogicView logic={logic} commit={commitLogic} timing={timing} message={logicMsg} onMessage={setLogicMsg} />
        ) : (
          <>

        <aside className="ds-palette" aria-label="Palette">
          <button type="button" className="cs-btn cs-btn-secondary ds-palette-add" onClick={addState}>
            Add state
          </button>
          <p className="hint ds-palette-hint">
            Drag a blue port onto another state. Select a transition, then Flip — or double-click the edge. Delete removes the selection.
          </p>
          {capMessage ? (
            <p className="hint ds-error-hint" role="status">
              {capMessage}
            </p>
          ) : null}

          {selectedStateId ? (
            <div className="ds-inspector">
              <p className="ds-inspector-title">State {selectedStateId}</p>
              <label className="ds-inspector-field">
                Label
                <input
                  type="text"
                  value={(session?.diagram?.fsm?.states || []).find((s) => s.id === selectedStateId)?.label || ""}
                  onChange={(e) => updateSelectedState({ label: e.target.value })}
                />
              </label>
              <label className="ds-inspector-field">
                Output z
                <input
                  type="text"
                  value={(session?.diagram?.fsm?.states || []).find((s) => s.id === selectedStateId)?.output ?? ""}
                  onChange={(e) => updateSelectedState({ output: e.target.value })}
                />
              </label>
              <label className="ds-inspector-check">
                <input
                  type="checkbox"
                  checked={!!(session?.diagram?.fsm?.states || []).find((s) => s.id === selectedStateId)?.initial}
                  onChange={(e) => updateSelectedState({ initial: e.target.checked })}
                />
                Initial state
              </label>
              <button type="button" className="cs-btn cs-btn-secondary" onClick={deleteSelectedState}>
                Delete state
              </button>
            </div>
          ) : null}

          {selectedEdgeId ? (
            <div className="ds-inspector">
              <p className="ds-inspector-title">Transition</p>
              <p className="hint">
                {(session?.diagram?.fsm?.transitions || []).find((t) => t.id === selectedEdgeId)?.from} →{" "}
                {(session?.diagram?.fsm?.transitions || []).find((t) => t.id === selectedEdgeId)?.to}
              </p>
              <button type="button" className="cs-btn cs-btn-secondary" onClick={() => cycleEdgeInput(selectedEdgeId)}>
                Flip input / label
              </button>
              <button type="button" className="cs-btn cs-btn-secondary" onClick={deleteSelectedEdge}>
                Delete transition
              </button>
            </div>
          ) : null}
        </aside>

        <div className={`ds-canvas${connecting ? " is-connecting" : ""}`}>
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
            onConnectStart={() => setConnecting(true)}
            onConnectEnd={() => setConnecting(false)}
            onEdgesDelete={onEdgesDelete}
            onNodeDragStop={onNodeDragStop}
            onNodeClick={(_e, node) => {
              setSelectedStateId(node.id);
              setSelectedEdgeId(null);
            }}
            onEdgeClick={(_e, edge) => {
              setSelectedEdgeId(edge.id);
              setSelectedStateId(null);
            }}
            onEdgeDoubleClick={(_e, edge) => {
              setSelectedEdgeId(edge.id);
              cycleEdgeInput(edge.id);
            }}
            onNodesDelete={(deleted) => {
              if (!session?.diagram || !deleted?.length) return;
              const ids = new Set(deleted.map((n) => n.id));
              const states = (session.diagram.fsm?.states || []).filter((s) => !ids.has(s.id));
              const transitions = (session.diagram.fsm?.transitions || []).filter(
                (t) => !ids.has(t.from) && !ids.has(t.to),
              );
              if (states.length && !states.some((s) => s.initial)) states[0].initial = true;
              setSelectedStateId(null);
              persistDiagram(
                {
                  ...session.diagram,
                  fsm: { states, transitions },
                  meta: { ...session.diagram.meta, sync: "from_fsm" },
                },
                "delete_state",
              );
            }}
            onPaneClick={() => {
              setSelectedStateId(null);
              setSelectedEdgeId(null);
            }}
            deleteKeyCode={["Backspace", "Delete"]}
            connectionMode={ConnectionMode.Loose}
            connectionRadius={28}
            snapToGrid
            snapGrid={[GRID, GRID]}
            connectionLineType={ConnectionLineType.SmoothStep}
            defaultEdgeOptions={{
              type: "smoothstep",
              markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
            }}
            fitView
            proOptions={{ hideAttribution: true }}
            onInit={(inst) => {
              fitRef.current = () => inst.fitView({ padding: 0.2 });
            }}
          >
            <Background gap={GRID} />
            <Controls showInteractive={false} />
          </ReactFlow>
          {connecting ? <p className="ds-wire-hint">Drop on a state port to add a transition</p> : null}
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
                <button type="button" className="cs-btn cs-btn-secondary ds-kmap-build" onClick={buildFromKmap}>
                  Build gates from K-map
                </button>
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
              <div className="ds-sim">
                <div className="ds-sim-controls">
                  <label className="ds-sim-input-label">
                    Input sequence
                    <input
                      type="text"
                      value={inputString}
                      onChange={(e) => setInputString(e.target.value.replace(/[^01]/g, ""))}
                      aria-label="Simulation input string"
                      placeholder="e.g. 1011"
                    />
                  </label>
                  <div className="ds-sim-bitpad" role="group" aria-label="Append bit">
                    <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setInputString((s) => `${s}0`)}>
                      +0
                    </button>
                    <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setInputString((s) => `${s}1`)}>
                      +1
                    </button>
                    <button
                      type="button"
                      className="cs-btn cs-btn-secondary"
                      onClick={() => setInputString((s) => s.slice(0, -1))}
                      aria-label="Backspace"
                    >
                      ⌫
                    </button>
                  </div>
                  <button type="button" className="cs-btn cs-btn-primary" onClick={runSimulate}>
                    Run
                  </button>
                  <div className="ds-sim-transport">
                    <button
                      type="button"
                      className="cs-btn cs-btn-secondary"
                      onClick={() => {
                        setPlaying(false);
                        setPlayIdx(-1);
                      }}
                      disabled={!simResult?.trace?.length}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className="cs-btn cs-btn-secondary"
                      onClick={() => {
                        setPlaying(false);
                        setPlayIdx((i) => Math.max(-1, i - 1));
                      }}
                      disabled={!simResult?.trace?.length}
                    >
                      Prev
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
                        setPlayIdx((i) => Math.min((simResult?.trace?.length || 1) - 1, i + 1));
                      }}
                      disabled={!simResult?.trace?.length}
                    >
                      Step
                    </button>
                  </div>
                </div>
                {simResult && !simResult.ok ? (
                  <p className="hint ds-error-hint" role="alert">
                    {(simResult.errors || []).join("; ") || simResult.error}
                  </p>
                ) : null}
                {simResult?.ok ? (
                  <>
                    <div className="ds-sim-status">
                      <StatusChip
                        status={simResult.ok && !simResult.unchecked && !resultsStale ? "Verified" : "Unchecked"}
                        testId="sim-status"
                      />
                    </div>
                    <div className="ds-sim-summary">
                      <div>
                        <span className="hint">Output</span>
                        <strong className="ds-sop">{simResult.output_string || "—"}</strong>
                      </div>
                      <div>
                        <span className="hint">Final state</span>
                        <strong>{simResult.final_state || "—"}</strong>
                      </div>
                      <div>
                        <span className="hint">Step</span>
                        <strong>
                          {playIdx < 0 ? "—" : playIdx + 1}/{simResult.trace?.length || 0}
                        </strong>
                      </div>
                    </div>
                    <div
                      className={`ds-timing${resultsStale ? " is-stale" : ""}`}
                      style={{ "--ds-steps": Math.max(1, simResult.trace?.length || 1) }}
                    >
                      {playIdx >= 0 ? (
                        <div className="ds-playhead" style={{ left: `${72 + playIdx * 44 + 20}px` }} />
                      ) : null}
                      <div className="ds-timing-row">
                        <span>in</span>
                        {(simResult.trace || []).map((t, i) => (
                          <button
                            key={`in-${t.t}`}
                            type="button"
                            className={`ds-timing-cell${t.input === "1" ? " is-high" : ""}${playIdx === i ? " is-current" : ""}`}
                            onClick={() => {
                              setPlaying(false);
                              setPlayIdx(i);
                            }}
                          >
                            {t.input}
                          </button>
                        ))}
                      </div>
                      <div className="ds-timing-row">
                        <span>out</span>
                        {(simResult.trace || []).map((t, i) => (
                          <button
                            key={`out-${t.t}`}
                            type="button"
                            className={`ds-timing-cell${t.output === "1" ? " is-high" : ""}${playIdx === i ? " is-current" : ""}`}
                            onClick={() => {
                              setPlaying(false);
                              setPlayIdx(i);
                            }}
                          >
                            {t.output}
                          </button>
                        ))}
                      </div>
                      <div className="ds-timing-row">
                        <span>state</span>
                        {(simResult.trace || []).map((t, i) => (
                          <button
                            key={`st-${t.t}`}
                            type="button"
                            className={`ds-timing-cell${playIdx === i ? " is-current" : ""}`}
                            onClick={() => {
                              setPlaying(false);
                              setPlayIdx(i);
                            }}
                          >
                            {t.next}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="hint">Enter a bit string, then Run — the active state highlights on the canvas.</p>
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
          </>
        )}
      </ReactFlowProvider>
    </section>
  );
}
