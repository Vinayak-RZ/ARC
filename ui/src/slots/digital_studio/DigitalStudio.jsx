import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  useEdgesState,
  useNodesState,
  ConnectionLineType,
  ConnectionMode,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowRight, ArrowRightToLine, CircleDot } from "lucide-react";
import { MascotState } from "../../components/MascotState.jsx";
import { CanvasHint } from "./CanvasHint.jsx";
import { DigitalToolbar } from "./DigitalToolbar.jsx";
import { studioEdgeTypes } from "./edges.jsx";
import { studioNodeTypes } from "./nodes.jsx";
import { allTokens, cellIndex, diagramToFlow, examplesFor, flowToDiagram, grayCodes, kmapAxes } from "./utils.js";
import { LogicView } from "./logic/LogicView.jsx";
import { StatusChip } from "./logic/StatusChip.jsx";
import { EMPTY_LOGIC } from "./logic/logicModel.js";
import { fromSop } from "./logic/timingApi.js";
import { useLogicTiming } from "./logic/useLogicTiming.js";
import "../../control-studio/studio.css";
import "../../digital-studio/studio.css";
import "../../digital-studio/logic.css";

// Used only until the server's palette lists them; each carries view: "logic".
const LOGIC_GOLDENS = [
  { id: "hazard_static1", title: "Static-1 hazard (AB' + BC)", view: "logic" },
  { id: "full_adder_carry", title: "Full adder carry and sum", view: "logic" },
  { id: "ripple_carry_2bit", title: "2-bit ripple-carry adder", view: "logic" },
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
  const [simRunning, setSimRunning] = useState(false);
  const [hintReopen, setHintReopen] = useState(0);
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
    setGoldenId((cur) => cur || p?.diagram?.meta?.golden_id || new URLSearchParams(window.location.search).get("golden") || "");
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
        url.searchParams.set("golden", initialGolden || "sequence_detector_101");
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

  // A session opened by link may not say which example it came from: fall back on its title.
  useEffect(() => {
    if (!templates.length || !session?.diagram || templates.some((t) => t.id === goldenId)) return;
    const title = String(session.diagram.title || "").toLowerCase();
    const hit = templates.find((t) => t.id === title) || templates.find((t) => t.title.toLowerCase() === title);
    if (hit) setGoldenId(hit.id);
  }, [templates, session?.diagram, goldenId]);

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

  function openGolden(id, title, section = {}) {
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
        url.searchParams.set("golden", id);
        window.history.replaceState({}, "", url.toString());
        setSession(p);
        applyLogic(p);
        setGoldenId(id);
        setLogicMsg("");
        setMachineType(section.machine || p.diagram?.meta?.machine_type || "moore");
        if (section.view) setActiveView(section.view);
        setInputString(p.diagram?.meta?.sim_example || "");
        paint(p.diagram, null);
        setSimResult(null);
        setMinimizeResult(null);
        setValidateMsg(null);
        setPlayIdx(-1);
        setPlaying(false);
        setSelectedStateId(null);
        setSelectedEdgeId(null);
      })
      .catch((err) => setBootError(String(err.message || err)))
      .finally(() => setBooting(false));
  }

  function addState(opts = {}) {
    const diagram = session?.diagram;
    if (!diagram) return;
    if ((diagram.fsm?.states || []).length >= 16) {
      setCapMessage("At most 16 states.");
      return;
    }
    const id = nextStateId(diagram.fsm.states || []);
    const existing = diagram.fsm.states || [];
    const makeInitial = opts.initial || !existing.some((s) => s.initial);
    const next = {
      ...diagram,
      fsm: {
        ...diagram.fsm,
        states: [
          ...existing.map((s) => (opts.initial ? { ...s, initial: false } : s)),
          {
            id,
            label: id,
            output: "0".repeat(Math.max(1, (diagram.outputs || []).length)),
            initial: makeInitial,
            x: 80 + existing.length * 40,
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
    const used = new Set(
      (diagram.fsm.transitions || []).filter((t) => t.from === conn.source).map((t) => String(t.input)),
    );
    const tokens = allTokens((diagram.inputs || ["x"]).length);
    const pick = tokens.find((tk) => !used.has(tk)) || tokens[0];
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
            input: pick,
            output: machineType === "mealy" ? "0".repeat(Math.max(1, (diagram.outputs || []).length)) : null,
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
      const tokens = allTokens((diagram.inputs || ["x"]).length);
      const nextIn = tokens[(tokens.indexOf(String(t.input)) + 1) % tokens.length];
      if (machineType === "mealy" && tokens.length === 2 && (diagram.outputs || ["z"]).length <= 1) {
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
    if (!session?.diagram || (nextType === machineType && activeView === "fsm")) return;
    const first = examplesFor(presetList, "fsm", nextType)[0];
    if (first) {
      openGolden(first.id, first.title, { view: "fsm", machine: nextType });
      return;
    }
    // No example of that type is published: convert the open machine in place.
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
    const machine = examplesFor(presetList, "fsm", machineType).length ? machineType : "moore";
    const first = (view === "logic" ? examplesFor(presetList, "logic") : examplesFor(presetList, "fsm", machine))[0];
    if (first) {
      openGolden(first.id, first.title, { view, machine: view === "fsm" ? machine : undefined });
      return;
    }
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
    setSimRunning(true);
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
      })
      .finally(() => setSimRunning(false));
  }

  function undoRedo(kind) {
    if (!sessionId) return;
    fetch(`/api/digital-studio/sessions/${sessionId}/${kind}`, { method: "POST", body: "{}" })
      .then(() => loadSession(sessionId))
      .catch(() => {});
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
  const sectionOptions = examplesFor(presetList, activeView, machineType);
  const currentExample = presetList.find((p) => p.id === goldenId);
  const summary = currentExample ? currentExample.summary || currentExample.blurb || "" : "";
  const statesEmpty = !(session?.diagram?.fsm?.states || []).length;
  const diagram = session?.diagram;
  const inputNames = diagram?.inputs?.length ? diagram.inputs : ["x"];
  const outputNames = diagram?.outputs?.length ? diagram.outputs : ["z"];
  const nBits = inputNames.length;
  const trace = simResult?.trace || [];
  const outWidth = trace.length ? String(trace[0].output ?? "").length : 1;
  const splitOut = outputNames.length > 1 && outWidth === outputNames.length;
  const taken = playIdx >= 0 ? trace[playIdx] : null;
  const selState = (diagram?.fsm?.states || []).find((s) => s.id === selectedStateId);
  const selEdge = (diagram?.fsm?.transitions || []).find((t) => t.id === selectedEdgeId);

  const cleanInput = (v) =>
    nBits === 1 ? v.replace(/[^01]/g, "") : v.replace(/[^01 ]/g, "").replace(/ {2,}/g, " ").replace(/^ /, "");
  const appendToken = (tk) => setInputString((s) => (nBits === 1 || !s.trim() ? `${s.trim()}${tk}` : `${s.trim()} ${tk}`));
  const dropToken = () =>
    setInputString((s) => (nBits === 1 ? s.slice(0, -1) : s.trim().split(/\s+/).slice(0, -1).join(" ")));
  const cellButton = (key, value, i, high) => (
    <button
      key={key}
      type="button"
      className={`ds-timing-cell${high ? " is-high" : ""}${playIdx === i ? " is-current" : ""}`}
      onClick={() => {
        setPlaying(false);
        setPlayIdx(i);
      }}
    >
      {value}
    </button>
  );
  const dockTabs = [
    ["table", "Transition table"],
    ["truth", "Truth table"],
    ["kmap", "K-map"],
    ["sim", "Sim"],
  ];
  const simStatus = simResult?.ok
    ? simResult.ok && !simResult.unchecked && !resultsStale
      ? "Verified"
      : "Unchecked"
    : "Idle";

  return (
    <section className={`ds-app digital-studio studio cs-ctl${activeView === "logic" ? " is-logic" : ""}`}>
      <ReactFlowProvider>
        <DigitalToolbar
          presetValue={goldenId}
          presetOptions={sectionOptions}
          onPreset={(id) => {
            const g = presetList.find((p) => p.id === id);
            if (g) openGolden(g.id, g.title, { view: activeView, machine: activeView === "fsm" ? machineType : undefined });
          }}
          view={activeView}
          onView={switchView}
          machineType={machineType}
          onMachine={setMachine}
          resultsStale={resultsStale}
          simRunning={simRunning}
          logicStatus={timing.status}
          logicInputCount={logic.inputs.length}
          onUndo={() => undoRedo("undo")}
          onRedo={() => undoRedo("redo")}
          onValidate={runValidate}
          onMinimize={runMinimize}
          onBuildKmap={buildFromKmap}
          onSimulate={runSimulate}
        />

        {activeView === "logic" ? (
          <LogicView
            logic={logic}
            commit={commitLogic}
            timing={timing}
            message={logicMsg}
            onMessage={setLogicMsg}
            caption={summary}
          />
        ) : (
          <>
            <aside className="studio-palette-pane ds-palette" aria-label="Palette">
              <div className="studio-palette-sections">
                <section className="studio-palette-section" aria-label="States">
                  <h4 className="studio-palette-section-label">States</h4>
                  <ul className="studio-palette-rows">
                    <li>
                      <button type="button" className="studio-palette-row" aria-label="Add state" onClick={() => addState()}>
                        <CircleDot size={16} strokeWidth={1.6} aria-hidden />
                        <span>State</span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="studio-palette-row"
                        aria-label="Add initial state"
                        onClick={() => addState({ initial: true })}
                      >
                        <ArrowRightToLine size={16} strokeWidth={1.6} aria-hidden />
                        <span>Initial state</span>
                      </button>
                    </li>
                  </ul>
                </section>
                <section className="studio-palette-section" aria-label="Transitions">
                  <h4 className="studio-palette-section-label">Transitions</h4>
                  <ul className="studio-palette-rows">
                    <li>
                      <button
                        type="button"
                        className="studio-palette-row"
                        title="Drag from a dot on one state onto another state"
                        onClick={() => setHintReopen((n) => n + 1)}
                      >
                        <ArrowRight size={16} strokeWidth={1.6} aria-hidden />
                        <span>Transition</span>
                      </button>
                    </li>
                  </ul>
                </section>
                {capMessage ? (
                  <p className="hint ds-error-hint" role="status">
                    {capMessage}
                  </p>
                ) : null}

                {selState ? (
                  <section className="studio-palette-section ds-inspector" aria-label="State inspector">
                    <h4 className="studio-palette-section-label">State {selState.id}</h4>
                    <label className="ds-inspector-field">
                      Label
                      <input type="text" value={selState.label || ""} onChange={(e) => updateSelectedState({ label: e.target.value })} />
                    </label>
                    {machineType === "moore" ? (
                      <label className="ds-inspector-field">
                        Output {outputNames.join("")}
                        <input type="text" value={selState.output ?? ""} onChange={(e) => updateSelectedState({ output: e.target.value })} />
                      </label>
                    ) : null}
                    <label className="ds-inspector-check">
                      <input
                        type="checkbox"
                        checked={!!selState.initial}
                        onChange={(e) => updateSelectedState({ initial: e.target.checked })}
                      />
                      Initial state
                    </label>
                    <button type="button" className="cs-btn cs-btn-secondary" onClick={deleteSelectedState}>
                      Delete state
                    </button>
                  </section>
                ) : null}

                {selEdge ? (
                  <section className="studio-palette-section ds-inspector" aria-label="Transition inspector">
                    <h4 className="studio-palette-section-label">Transition</h4>
                    <p className="hint">
                      {selEdge.from} → {selEdge.to} on{" "}
                      <span className="ds-sop">{machineType === "mealy" && selEdge.output != null ? `${selEdge.input}/${selEdge.output}` : selEdge.input}</span>
                    </p>
                    <button type="button" className="cs-btn cs-btn-secondary" onClick={() => cycleEdgeInput(selectedEdgeId)}>
                      Flip input / label
                    </button>
                    <button type="button" className="cs-btn cs-btn-secondary" onClick={deleteSelectedEdge}>
                      Delete transition
                    </button>
                  </section>
                ) : null}
              </div>
            </aside>

            <div className={`ds-canvas${connecting ? " is-connecting" : ""}`}>
              {summary ? (
                <p className="ds-caption" data-testid="example-summary" title={summary}>
                  {summary}
                </p>
              ) : null}
              <CanvasHint storageKey="arc.digital.fsmHintDismissed" reopenKey={hintReopen}>
                Drag from a state's dot onto another state. Click a transition, then Delete, to remove it.
              </CanvasHint>
              {statesEmpty ? (
                <div className="ds-empty-canvas">
                  <p className="hint">Add a state to begin</p>
                  <button type="button" className="cs-btn cs-btn-primary" onClick={() => addState()}>
                    Add state
                  </button>
                </div>
              ) : null}
              <div className="ds-canvas-flow">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={studioNodeTypes}
                edgeTypes={studioEdgeTypes}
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
                connectionLineType={ConnectionLineType.Straight}
                defaultEdgeOptions={{ type: "fsm" }}
                minZoom={0.2}
                maxZoom={1.5}
                fitView
                fitViewOptions={{ padding: 0.3, maxZoom: 1.1 }}
                proOptions={{ hideAttribution: true }}
                onInit={(inst) => {
                  fitRef.current = () => inst.fitView({ padding: 0.3, maxZoom: 1.1 });
                }}
              >
                <Background gap={8} color="var(--cs-border)" size={1} />
                <Background gap={32} color="var(--cs-border-strong)" size={1} offset={0} />
              </ReactFlow>
              </div>
            </div>

            <div className="ds-dock">
              <div className="ds-dock-head">
                <h3 className="ds-dock-title">Results</h3>
                <div className="ds-dock-tabs" role="tablist">
                  {dockTabs.map(([id, label]) => (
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
                <span className="ds-dock-spacer" />
                {resultsStale ? <span className="ds-badge-stale">Results stale</span> : null}
                <StatusChip status={simStatus} testId="sim-status" />
              </div>
              <div className="ds-dock-body">
                {dockTab === "table" ? (
                  <table className="ds-table ds-table-compact">
                    <thead>
                      <tr>
                        <th>State</th>
                        <th>Input</th>
                        <th>Next</th>
                        <th>Output</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(diagram?.transition_table?.rows || []).map((row, i) => {
                        const hit = taken && String(taken.state) === String(row.state) && String(taken.input) === String(row.input);
                        return (
                          <tr key={`${row.state}-${row.input}-${i}`} className={hit ? "is-current" : ""} aria-current={hit ? "step" : undefined}>
                            <td>{row.state}</td>
                            <td>{row.input}</td>
                            <td>
                              <input
                                className="ds-table-input"
                                aria-label={`Next state for ${row.state} / ${row.input}`}
                                value={row.next || ""}
                                onChange={(e) => updateTableCell(i, "next", e.target.value)}
                              />
                            </td>
                            <td>{row.output ?? "\u2014"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : null}

                {dockTab === "truth" ? (
                  <table className="ds-table ds-table-compact">
                    <thead>
                      <tr>
                        <th>m</th>
                        <th>F</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: 2 ** (diagram?.combinational?.n_vars || 3) }, (_, i) => {
                        const mt = new Set(diagram?.combinational?.minterms || []);
                        const dc = new Set(diagram?.combinational?.dont_cares || []);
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
                            const mt = new Set(diagram?.combinational?.minterms || []);
                            const dc = new Set(diagram?.combinational?.dont_cares || []);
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
                      <p className="ds-results ds-results-inline">
                        SOP: <span className="ds-sop">{minimizeResult.sop}</span> · literals {minimizeResult.literal_count}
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
                        Input sequence{nBits > 1 ? ` (${inputNames.join("")}, one ${nBits}-bit group per cycle)` : ""}
                        <input
                          type="text"
                          value={inputString}
                          onChange={(e) => setInputString(cleanInput(e.target.value))}
                          aria-label="Simulation input string"
                          placeholder={nBits > 1 ? "e.g. 10 01 11" : "e.g. 1011"}
                        />
                      </label>
                      <div className="ds-sim-bitpad" role="group" aria-label="Append bit">
                        {allTokens(nBits).map((tk) => (
                          <button key={tk} type="button" className="cs-btn cs-btn-secondary" onClick={() => appendToken(tk)}>
                            +{tk}
                          </button>
                        ))}
                        <button type="button" className="cs-btn cs-btn-secondary" onClick={dropToken} aria-label="Backspace">
                          {"\u232B"}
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
                          disabled={!trace.length}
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
                          disabled={!trace.length}
                        >
                          Prev
                        </button>
                        <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setPlaying((p) => !p)} disabled={!trace.length}>
                          {playing ? "Pause" : "Play"}
                        </button>
                        <button
                          type="button"
                          className="cs-btn cs-btn-secondary"
                          onClick={() => {
                            setPlaying(false);
                            setPlayIdx((i) => Math.min((trace.length || 1) - 1, i + 1));
                          }}
                          disabled={!trace.length}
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
                        <div className="ds-sim-summary">
                          <div>
                            <span className="hint">Output</span>
                            <strong className="ds-sop">
                              {trace.length ? trace.map((t) => t.output).join(outWidth > 1 ? " " : "") : "\u2014"}
                            </strong>
                          </div>
                          <div>
                            <span className="hint">Final state</span>
                            <strong>{simResult.final_state || "\u2014"}</strong>
                          </div>
                          <div>
                            <span className="hint">Step</span>
                            <strong>
                              {playIdx < 0 ? "\u2014" : playIdx + 1}/{trace.length}
                            </strong>
                          </div>
                        </div>
                        <div
                          className={`ds-timing${resultsStale ? " is-stale" : ""}`}
                          style={{ "--ds-steps": Math.max(1, trace.length || 1) }}
                        >
                          {playIdx >= 0 ? (
                            <div className="ds-playhead" style={{ left: `${72 + playIdx * 44 + 20}px` }} />
                          ) : null}
                          {inputNames.map((nm, k) => (
                            <div className="ds-timing-row" key={`in-${nm}`}>
                              <span>{nBits > 1 ? nm : "in"}</span>
                              {trace.map((t, i) => cellButton(`in-${k}-${t.t}`, String(t.input)[k] ?? t.input, i, String(t.input)[k] === "1"))}
                            </div>
                          ))}
                          {splitOut ? (
                            outputNames.map((nm, k) => (
                              <div className="ds-timing-row" key={`out-${nm}`}>
                                <span>{nm}</span>
                                {trace.map((t, i) => cellButton(`out-${k}-${t.t}`, String(t.output)[k], i, String(t.output)[k] === "1"))}
                              </div>
                            ))
                          ) : (
                            <div className="ds-timing-row">
                              <span>out</span>
                              {trace.map((t, i) => cellButton(`out-${t.t}`, t.output, i, outWidth === 1 && t.output === "1"))}
                            </div>
                          )}
                          <div className="ds-timing-row">
                            <span>state</span>
                            {trace.map((t, i) => cellButton(`st-${t.t}`, t.next, i, false))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="hint">Enter an input sequence, then Run. The active state highlights on the canvas.</p>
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
