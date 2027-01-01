import { StudioStage } from "../components/StudioStage.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useResizable } from "../shell/useResizable.js";
import { Splitter } from "../shell/Splitter.jsx";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  ConnectionLineType,
  ConnectionMode,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  fromFlow,
  MAX_EDGES,
  MAX_NODES,
  nextEdgeId,
  nextPartId,
  nextRefdes,
  partCount,
  PARTS,
  splitEdgeAt,
  seriesRlcParamsFromFlow,
  toFlow,
} from "../slots/canvas/graph.js";
import { decorateFlowNodes, diffCircuitGraphs, formatValueChip } from "../slots/canvas/graphDiff.js";
import { nodeTypes } from "../slots/canvas/nodes.jsx";
import { LabActivity } from "../components/LabActivity.jsx";
import { LabProvenanceBar } from "../components/LabProvenanceBar.jsx";
import { LabVerifyPanel } from "../components/LabVerifyPanel.jsx";
import {
  SELECTS,
  LABELS,
  PE_RAIL_FIELDS,
  PE_READOUT_KEYS,
  OUT_LABELS,
  defaultsFor,
  PART_FIELDS,
  studyBody,
  formatReadout,
} from "./syllabusFields.js";
import { parseValue } from "../units/paramFields.js";
import { StudyFigures } from "./studyFigures.jsx";
import { CircuitToolbar } from "./circuit/CircuitToolbar.jsx";
import { CircuitInspector } from "./circuit/CircuitInspector.jsx";
import { CircuitDock } from "./circuit/CircuitDock.jsx";
import { CircuitHeaderControls, defaultTitleForPreset } from "./circuit/CircuitHeaderControls.jsx";
import { CircuitImport } from "./circuit/CircuitImport.jsx";
import { codeInHash, decodeCircuit, encodeCircuit, shareLink } from "./circuit/share.js";
import { electricalSignature, engineOf, simulateFailure } from "./circuit/dockState.js";
import { CircuitZoomCluster } from "./circuit/CircuitZoomCluster.jsx";
import { EXAMPLES, SERIES_RLC } from "./circuit/presets.js";
import { WIRE_KEYS, WIRE_MOUSE } from "./circuit/liveStore.js";
import { GameStage, LiveBench, WireTag } from "./circuit/LiveBench.jsx";
import { useGames, useVerdict } from "./circuit/useGames.js";
import { namedWires, useLiveCircuit, useLivePicture, watched } from "./circuit/useLiveCircuit.js";
import { LIVE_EDGES } from "./circuit/LiveWire.jsx";
import { isLamp } from "./circuit/LivePart.jsx";
import "../control-studio/studio.css";
import "./circuit/circuit-studio.css";
import "./circuit/circuit-live.css";
import "../studio-align.css";

const EDGE_STYLE = { stroke: "var(--ee-color-ink)", strokeWidth: 1.85 };
/** offset:0 — RF defaults to 20px which leaves a visible stub/gap at every terminal. */
const EDGE_PATH = { offset: 0, borderRadius: 0 };
const EDGE_DEFAULTS = { type: "step", style: EDGE_STYLE, interactionWidth: 22, pathOptions: EDGE_PATH };
const GRID = 16;
const COARSE = Boolean(window.matchMedia?.("(pointer: coarse)").matches); // a finger on the empty drawing scrolls the page
/** Labels hang to the right of upright parts, so the drawing keeps more room there. */
const NARROW = window.innerWidth < 600;
const FIT = { padding: { top: "14%", right: NARROW ? "23%" : "15%", bottom: NARROW ? "17%" : "8%", left: "8%" }, maxZoom: 2.6, duration: 0 };
const STORAGE_KEY = "arc-circuit-sandbox-v1";

function readStoredGraph(key = STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readStoredMeta(key = STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(`${key}:meta`);
    if (!raw) return { displayMeta: {} };
    const parsed = JSON.parse(raw);
    return { docTitle: parsed.docTitle, displayMeta: parsed.displayMeta || {} };
  } catch {
    return { displayMeta: {} };
  }
}

function writeStoredMeta(key, meta) {
  try {
    localStorage.setItem(`${key}:meta`, JSON.stringify(meta));
  } catch {
    /* ignore */
  }
}

function FitViewOnChange({ signal, options = { padding: 0.26, duration: 0 } }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const id = requestAnimationFrame(() => fitView(options));
    return () => cancelAnimationFrame(id);
  }, [signal, fitView, options]);
  return null;
}

function CircuitSandboxInner({ linkedRunId = "", initialGraph = null, presets = null, storageKey = STORAGE_KEY, studyKind = "", title = "", stageExtra = null }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [msg, setMsg] = useState("");
  const [fitKey, setFitKey] = useState(0);
  const [sim, setSim] = useState(null);
  const [simError, setSimError] = useState(null);
  const [study, setStudy] = useState(null);
  const [simBusy, setSimBusy] = useState(false);
  const [railDraft, setRailDraft] = useState(null); // { key, text } while a converter value is being typed
  const [labMeta, setLabMeta] = useState(null);
  const [labVerify, setLabVerify] = useState(null);
  const [linkedRunData, setLinkedRunData] = useState(null);
  const [runTitle, setRunTitle] = useState("");
  const [viewMode, setViewMode] = useState("yours");
  const [showAuthorship, setShowAuthorship] = useState(false);
  const past = useRef([]);
  const future = useRef([]);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const presetIdRef = useRef(null);
  const hydrated = useRef(false);
  const graphReady = useRef(false);
  const revision = useRef(0);
  const autoSimForRun = useRef("");
  const simToken = useRef(0);
  const userTouched = useRef(false);
  // A circuit opened from a link is only looked at until something changes it; until then the
  // reader's own saved circuit is left alone and a reload still shows the shared one. The first
  // change copies their circuit aside, and the copy stays until they choose one of the two.
  const viewingShared = useRef(false);
  const ownKey = `${storageKey}:own`;
  const [hasOwnCopy, setHasOwnCopy] = useState(() => localStorage.getItem(ownKey) !== null);
  const [shareNote, setShareNote] = useState("");
  const shownRef = useRef({}); // the title and labels on screen, for callbacks made earlier
  const [presetId, setPresetId] = useState(() => {
    if (studyKind === "rectifier") return "full1";
    if (studyKind === "inverter") return "six-step";
    if (studyKind === "dcdc") return "buck";
    return presets?.[0]?.[0] || "rlc";
  });
  const [studyParams, setStudyParams] = useState(() => (studyKind ? defaultsFor(studyKind) : {}));
  const [studyErr, setStudyErr] = useState("");
  const [toolMode, setToolMode] = useState("select");
  // Collapsed until the first result: before that the panel is one sentence and the canvas is the job.
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [dockTab, setDockTab] = useState("waveforms");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [displayMeta, setDisplayMeta] = useState(() => readStoredMeta(storageKey).displayMeta || {});
  const [docTitle, setDocTitle] = useState(
    () => readStoredMeta(storageKey).docTitle || defaultTitleForPreset(presets?.[0]?.[0] || "rlc"),
  );
  const [saveState, setSaveState] = useState("saved");
  const titleTouched = useRef(Boolean(readStoredMeta(storageKey).docTitle));
  const wrapRef = useRef(null);
  const importRef = useRef(null);
  const studioRef = useRef(null);
  const inspectorSplit = useResizable({
    key: "circuit.inspector", cssVar: "--cs-inspector-w", axis: "x", defaultPx: 296, minPx: 240, maxPx: 560,
    side: "end", containerRef: studioRef, minOtherPx: 360,
  });
  const shellRef = useRef(null);
  const drawerSplit = useResizable({
    key: "circuit.activity", cssVar: "--lab-drawer-w", axis: "x", defaultPx: 320, minPx: 300, maxPx: 560,
    side: "end", containerRef: shellRef, minOtherPx: 480, enabled: Boolean(linkedRunId),
  });
  const dockSplit = useResizable({
    key: "circuit.dock", cssVar: "--cs-dock-h", axis: "y", defaultPx: 420, minPx: 240, maxPx: 760,
    side: "end", containerRef: studioRef, minOtherPx: 280, enabled: !dockCollapsed,
  });
  const { screenToFlowPosition, fitView } = useReactFlow();
  const peMode = Boolean(studyKind);
  const games = useGames({ now: studioNow, show: showStudio });

  nodesRef.current = nodes;
  edgesRef.current = edges;
  presetIdRef.current = presetId;
  shownRef.current = { title: docTitle, labels: displayMeta };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const fit = () => {
      if (el.clientWidth < 40 || el.clientHeight < 40) return;
      fitView(peMode ? { padding: 0.26, duration: 0 } : FIT);
    };
    const id = requestAnimationFrame(fit);
    const obs = new ResizeObserver(fit);
    obs.observe(el);
    return () => {
      cancelAnimationFrame(id);
      obs.disconnect();
    };
  }, [fitKey, fitView]);

  function rlcResultHeadline(result, problem) {
    const peakV = Number(result?.Vc_peak_V);
    // Only a run that settled can say there was no overshoot.
    const noOvershoot = Number(result?.overshoot_pct ?? 99) < 0.5;
    if (noOvershoot) {
      const tSetMs =
        1000 *
        Number(result?.settling_2pct_entry_s ?? result?.settling_time_2pct_s ?? 0);
      return `No overshoot · Final value ${peakV.toFixed(2)} V · Settling (2%) ${tSetMs.toFixed(2)} ms`;
    }
    const tPkMs = 1000 * Number(result?.t_Vc_peak_s ?? problem?.t_s ?? 0);
    const tFmt = tPkMs.toFixed(3);
    return `Vc,peak = ${peakV.toFixed(3)} V at ${tFmt} ms`;
  }

  /** `graph` is the circuit this result belongs to; null when it belongs to an earlier revision. */
  function applyLabSimulate(labSimulate, labVerify, graph, keep = null) {
    if (!labSimulate?.ok && !labSimulate?.simulated) return;
    const trace = labSimulate.trace || labSimulate.spice || labSimulate;
    const peakV = Number(labSimulate.simulated ?? trace?.Vc_peak_V ?? labVerify?.simulated);
    const tPeak = Number(trace?.t_Vc_peak_s ?? labSimulate.t_peak_s ?? 0);
    const vcMs = trace?.vc_trace_ms;
    const finalV = trace?.final_V ?? null;
    const overshoot = finalV ? Math.max(0, ((peakV - finalV) / finalV) * 100) : null;
    const result = {
      Vc_peak_V: peakV,
      t_Vc_peak_s: tPeak,
      vc_trace_ms: vcMs,
      zeta: trace?.zeta,
      omega_n_rad_s: trace?.omega_n_rad_s,
      overshoot_pct: overshoot,
      settling_2pct_entry_s: trace?.settling_2pct_entry_s ?? trace?.settling_time_2pct_s,
      settling_time_2pct_s: trace?.settling_time_2pct_s,
    };
    const problem = labSimulate.problem || labVerify?.derive || {};
    // Keep sandbox traces when lab verify overwrites; else synthesize V(c) from vc_trace_ms.
    const traces =
      (Array.isArray(keep?.traces) && keep.traces.length && keep.traces) ||
      (vcMs?.length
        ? [
            {
              id: "vc",
              label: "V(c)",
              kind: "voltage",
              unit: "V",
              defaultVisible: true,
              points: vcMs,
            },
          ]
        : []);
    setSimError(null);
    setSim({
      ok: true,
      graphSig: graph ? electricalSignature(graph) : "",
      engine: engineOf(labSimulate) || keep?.engine || "",
      result,
      problem,
      headline: labSimulate.headline || rlcResultHeadline(result, problem),
      traces,
      measurements: keep?.measurements || {
        vc_peak_v: peakV,
        t_peak_ms: tPeak * 1000,
        final_v: finalV,
        overshoot_pct: overshoot,
        settling_2pct_ms: Number(result.settling_2pct_entry_s || result.settling_time_2pct_s || 0) * 1000,
        zeta: result.zeta,
        omega_n_rad_s: result.omega_n_rad_s,
      },
      cir: keep?.cir || labSimulate.cir || "",
      sim: keep?.sim || (labSimulate.vectors ? { vectors: labSimulate.vectors } : undefined),
      t_end_ms: keep?.t_end_ms || 20,
    });
  }

  const loadLinkedRun = useCallback(
    (force = false) => {
      if (!linkedRunId) return;
      graphReady.current = false;
      Promise.all([
        fetch(`/api/runs/${linkedRunId}/lab`).then((r) => (r.ok ? r.json() : Promise.reject())),
        fetch(`/api/runs/${linkedRunId}`).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([body, detail]) => {
          const rev = body?.lab_meta?.revision ?? 0;
          if (!force && rev <= revision.current && hydrated.current) return;
          revision.current = rev;
          const baseline = body?.lab_meta?.agent_seed_graph?.nodes?.length
            ? body.lab_meta.agent_seed_graph
            : body?.lab_meta?.agent_baseline_graph;
          const currentGraph = body?.graph || {};
          const graph =
            viewMode === "agent" && baseline
              ? baseline
              : currentGraph;
          graphReady.current = Boolean(graph?.nodes?.length);
          const { nodes: n, edges: e } = toFlow(graph);
          let flowNodes = n;
          if (viewMode === "changes" && baseline?.nodes?.length) {
            const diff = diffCircuitGraphs(baseline, currentGraph);
            flowNodes = decorateFlowNodes(n, diff, baseline);
          } else if (showAuthorship) {
            flowNodes = n.map((node) => ({ ...node, className: "has-author-dot is-agent-authored" }));
          }
          setNodes(flowNodes);
          setEdges(e);
          setLabMeta(body?.lab_meta || null);
          setLabVerify(body?.lab_verify || null);
          setLinkedRunData(
            detail
              ? {
                  ...detail,
                  lab: detail.lab || body?.lab_meta,
                  lab_simulate: detail.lab_simulate || body?.lab_simulate,
                }
              : null,
          );
          setRunTitle(detail?.title || "");
          hydrated.current = true;
          userTouched.current = false;
          setFitKey((k) => k + 1);
          const tracePts = body?.lab_simulate?.trace?.vc_trace_ms || body?.lab_simulate?.vc_trace_ms;
          if (tracePts?.length) {
            const shown = toFlow(currentGraph);
            const outdated = body.lab_simulate.stale ?? body.lab_verify?.stale;
            applyLabSimulate(body.lab_simulate, body.lab_verify, outdated ? null : fromFlow(shown.nodes, shown.edges));
            setDockCollapsed(false); // it already has a result, so show it
          } else if (graph?.nodes?.length && autoSimForRun.current !== linkedRunId) {
            autoSimForRun.current = linkedRunId;
            void runSimulate(graph, { silent: true });
          }
        })
        .catch(() => setMsg("Could not load shared circuit for this run."));
    },
    [linkedRunId, setEdges, setNodes, showAuthorship, viewMode],
  );

  useEffect(() => {
    if (linkedRunId) loadLinkedRun(true);
  }, [viewMode, linkedRunId, loadLinkedRun]);

  useEffect(() => {
    if (linkedRunId) {
      loadLinkedRun(true);
      const es = new EventSource(`/api/runs/${linkedRunId}/events`);
      es.onmessage = (ev) => {
        let data = {};
        try {
          data = JSON.parse(ev.data || "{}");
        } catch {
          data = {};
        }
        if (data.type === "hello" || data.type === "heartbeat") return;
        // Disk events come from an agent in another process (MCP); verify and simulate
        // results can change without a new revision, so always reload those.
        loadLinkedRun(data.source === "disk");
      };
      return () => es.close();
    }
    if (hydrated.current) return;
    const own = readStoredGraph(storageKey) || initialGraph || SERIES_RLC;
    const code = codeInHash(window.location.hash);
    const shared = code ? decodeCircuit(code) : null;
    const { nodes: n, edges: e } = toFlow(shared ? shared.graph : own);
    if (shared) {
      openShared(shared, own);
    } else {
      setNodes(decorateCircuitNodes(n, "r1", displayMeta, e));
      setEdges(e);
      if (code) setMsg("That link does not hold a circuit Arc can read. Ask for it to be sent again.");
      if (!presetId) setPresetId("rlc");
    }
    hydrated.current = true;
    graphReady.current = Boolean(n.length);
    setFitKey((k) => k + 1);
    return undefined;
  }, [linkedRunId, loadLinkedRun, setEdges, setNodes]);

  const cloneGraph = useCallback((ns, es, pid) => {
    // Deep-ish clone so RF mutations / later edits cannot rewrite history entries.
    return {
      nodes: (ns || []).map((n) => ({
        ...n,
        position: n.position ? { ...n.position } : { x: 0, y: 0 },
        data: n.data ? { ...n.data } : {},
        selected: false,
      })),
      edges: (es || []).map((e) => ({
        ...e,
        style: e.style ? { ...e.style } : undefined,
      })),
      presetId: pid,
      // Set while a shared circuit is only being looked at, so Redo can go back to just looking.
      shared: viewingShared.current ? { ...shownRef.current } : null,
    };
  }, []);

  const dropShareHash = useCallback(() => {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, []);

  /** The shared circuit is about to change: copy the reader's own aside, then make this one the saved one. */
  const adoptShared = useCallback(() => {
    if (!viewingShared.current) return;
    viewingShared.current = false;
    dropShareHash();
    try {
      // A second link must not replace the copy: by then the saved circuit is the first friend's.
      if (localStorage.getItem(ownKey) === null) {
        const own = { graph: localStorage.getItem(storageKey), meta: localStorage.getItem(`${storageKey}:meta`) };
        localStorage.setItem(ownKey, JSON.stringify(own));
      }
      setHasOwnCopy(true);
    } catch {
      return; // no room for the copy, so keep looking without saving over their circuit
    }
    const { title, labels } = shownRef.current;
    writeStoredMeta(storageKey, { docTitle: title, displayMeta: labels });
    // A new name or label moves no part, so save the circuit here too.
    localStorage.setItem(storageKey, JSON.stringify(fromFlow(nodesRef.current, edgesRef.current)));
  }, [dropShareHash, ownKey, storageKey]);

  const snapshot = useCallback(() => {
    adoptShared();
    past.current = [...past.current, cloneGraph(nodesRef.current, edgesRef.current, presetIdRef.current)].slice(-40);
    future.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }, [adoptShared, cloneGraph]);

  const restoreHistory = useCallback(
    (entry) => {
      if (entry.shared) {
        viewingShared.current = true;
        setDocTitle(entry.shared.title);
        setDisplayMeta(entry.shared.labels);
      } else if (entry.own && viewingShared.current) {
        // Undo straight back to their own circuit: nothing was changed, so there is nothing to keep aside.
        viewingShared.current = false;
        dropShareHash();
        const meta = readStoredMeta(storageKey);
        titleTouched.current = Boolean(meta.docTitle);
        setDocTitle(meta.docTitle || defaultTitleForPreset(presets?.[0]?.[0] || "rlc"));
        setDisplayMeta(meta.displayMeta);
        setShareNote("");
      } else {
        adoptShared();
      }
      const chosen = peMode ? "" : nodesRef.current.find((n) => n.selected)?.id; // its slider stays under the hand
      const restored = cloneGraph(entry.nodes, entry.edges, entry.presetId);
      if (chosen) restored.nodes.forEach((n) => { n.selected = n.id === chosen; });
      setNodes(restored.nodes);
      setEdges(restored.edges);
      nodesRef.current = restored.nodes;
      edgesRef.current = restored.edges;
      if (entry.presetId != null) {
        setPresetId(entry.presetId);
        presetIdRef.current = entry.presetId;
        if (studyKind === "dcdc" || studyKind === "rectifier") {
          setStudyParams((p) => ({ ...p, topology: entry.presetId }));
        } else if (studyKind === "inverter") {
          setStudyParams((p) => ({ ...p, kind: entry.presetId }));
        }
      }
      setFitKey((k) => k + 1);
    },
    [adoptShared, cloneGraph, dropShareHash, peMode, presets, setEdges, setNodes, storageKey, studyKind],
  );

  const undo = useCallback(() => {
    const prev = past.current.at(-1);
    if (!prev) return;
    future.current = [cloneGraph(nodesRef.current, edgesRef.current, presetIdRef.current), ...future.current];
    past.current = past.current.slice(0, -1);
    restoreHistory(prev);
    setCanUndo(past.current.length > 0);
    setCanRedo(true);
  }, [cloneGraph, restoreHistory]);

  const redo = useCallback(() => {
    const next = future.current[0];
    if (!next) return;
    past.current = [...past.current, cloneGraph(nodesRef.current, edgesRef.current, presetIdRef.current)];
    future.current = future.current.slice(1);
    restoreHistory(next);
    setCanUndo(true);
    setCanRedo(future.current.length > 0);
  }, [cloneGraph, restoreHistory]);

  useEffect(() => {
    function onKey(ev) {
      const tag = ev.target && ev.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mod = ev.ctrlKey || ev.metaKey;
      if (!mod) {
        if (!peMode && (ev.key === "v" || ev.key === "V")) {
          setToolMode("select");
          return;
        }
        if (!peMode && (ev.key === "w" || ev.key === "W")) {
          setToolMode("wire");
          return;
        }
        return;
      }
      const key = ev.key.toLowerCase();
      if (key === "z") {
        ev.preventDefault();
        if (ev.shiftKey) redo();
        else undo();
      } else if (key === "y") {
        ev.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peMode, redo, undo]);

  const persist = useCallback(
    (ns, es) => {
      if (linkedRunId && !userTouched.current) return;
      if (games.away.current) return setSaveState("saved"); // a game never touches the reader's own circuit
      const graph = fromFlow(ns, es);
      if (linkedRunId) {
        setSaveState("saving");
        fetch(`/api/runs/${linkedRunId}/graph`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(graph),
        })
          .then((r) => {
            if (!r.ok) throw new Error("save failed");
            setSaveState("saved");
          })
          .catch(() => {
            setSaveState("failed");
            setMsg("Could not save shared circuit.");
          });
        return;
      }
      if (viewingShared.current) {
        setSaveState("saved");
        return;
      }
      setSaveState("saving");
      try {
        localStorage.setItem(storageKey, JSON.stringify(graph));
        setSaveState("saved");
      } catch {
        setSaveState("failed");
      }
    },
    [linkedRunId, storageKey],
  );

  const persistDocTitle = useCallback(
    (next) => {
      adoptShared();
      setDocTitle(next);
      titleTouched.current = true;
      if (games.away.current) return;
      const prev = readStoredMeta(storageKey);
      writeStoredMeta(storageKey, { ...prev, docTitle: next, displayMeta: prev.displayMeta || displayMeta });
      setSaveState("saved");
    },
    [adoptShared, displayMeta, storageKey],
  );

  const dragSnap = useRef(false);
  const onNodesChangeWrapped = useCallback(
    (changes) => {
      if (hydrated.current && changes.some((c) => c.type === "position" || c.type === "remove" || c.type === "add")) {
        userTouched.current = true;
      }
      const dragStart = changes.some((c) => c.type === "position" && c.dragging === true);
      if (dragStart && !dragSnap.current) {
        snapshot();
        dragSnap.current = true;
      }
      if (changes.some((c) => c.type === "position" && c.dragging === false)) dragSnap.current = false;
      if (changes.some((c) => c.type === "remove")) snapshot();
      onNodesChange(changes);
    },
    [onNodesChange, snapshot],
  );

  const onEdgesChangeWrapped = useCallback(
    (changes) => {
      if (changes.some((c) => c.type === "remove")) {
        userTouched.current = true;
        snapshot();
      }
      onEdgesChange(changes);
    },
    [onEdgesChange, snapshot],
  );

  useEffect(() => {
    if (!hydrated.current) return;
    if (linkedRunId && (!graphReady.current || nodes.length === 0)) return;
    if (linkedRunId && !userTouched.current) return;
    setSaveState("saving");
    const t = window.setTimeout(() => persist(nodes, edges), 400);
    return () => window.clearTimeout(t);
  }, [nodes, edges, persist, linkedRunId]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setFitKey((k) => k + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onConnect = useCallback(
    (conn) => {
      if (edges.length >= MAX_EDGES) {
        setMsg("16 parts or 24 wires is the cap for this lab.");
        return;
      }
      userTouched.current = true;
      snapshot();
      setEdges((eds) =>
        addEdge({ ...conn, id: nextEdgeId(eds), ...EDGE_DEFAULTS }, eds),
      );
      setMsg("");
    },
    [edges.length, setEdges, snapshot],
  );

  const onEdgeDoubleClick = useCallback(
    (event, edge) => {
      const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const next = splitEdgeAt(nodes, edges, edge.id, point);
      if (!next) return;
      if (next.edges.length > MAX_EDGES) {
        setMsg("16 parts or 24 wires is the cap for this lab.");
        return;
      }
      snapshot();
      setNodes(next.nodes);
      setEdges(next.edges.map((e) => ({ ...e, ...EDGE_DEFAULTS })));
      setMsg("");
    },
    [edges, nodes, screenToFlowPosition, setEdges, setNodes, snapshot],
  );

  function addPart(type) {
    const live = nodesRef.current;
    if (partCount(live) >= MAX_NODES) {
      setMsg("16 parts or 24 wires is the cap for this lab.");
      return;
    }
    const lamp = type === "lamp"; // a resistor by another name
    if (lamp) type = "resistor";
    const spec = PARTS.find((p) => p.type === type);
    if (!spec && type !== "ground") {
      setMsg(`Unknown part type: ${type}`);
      return;
    }
    snapshot();
    userTouched.current = true;
    const id = nextPartId(live, type);
    const node = {
      id,
      type: "part",
      // Under the drawing, where nothing is in the way.
      position: {
        x: Math.round(Math.min(...live.map((n) => n.position.x), 600) / GRID) * GRID + 64,
        y: Math.ceil((Math.max(...live.map((n) => n.position.y + (n.measured?.height || 40)), 0) + 24) / GRID) * GRID,
      },
      data: {
        kind: type,
        refdes: lamp ? `Lamp${live.filter((n) => isLamp(n.data)).length + 1}` : nextRefdes(live, type),
        value: lamp
          ? 100
          : type === "ground"
            ? 0
            : type === "source_v"
              ? 10
              : type === "source_i"
                ? 0.001
                : type === "switch" || type === "diode"
                  ? 1
                  : type === "capacitor"
                    ? 0.000001
                    : type === "inductor"
                      ? 0.001
                      : 1000,
        unit: spec?.unit || "",
        rot: 0,
      },
    };
    setNodes((ns) => {
      const next = decorateCircuitNodes([...ns, node], id, displayMeta, edgesRef.current);
      nodesRef.current = next;
      return next;
    });
    setMsg("");
    setFitKey((k) => k + 1);
  }

  function decorateCircuitNodes(flowNodes, selectId = "", meta = displayMeta, flowEdges = edges) {
    const transient = Boolean(seriesRlcParamsFromFlow(flowNodes, flowEdges));
    return flowNodes.map((node) => {
      const m = meta?.[node.id] || {};
      return {
        ...node,
        selected: selectId ? node.id === selectId : false,
        data: {
          ...node.data,
          stepSource: node.data?.kind === "source_v" && transient,
          displayLabel: m.label,
          // In a converter the devices switch all the time, so "open" or "closed" beside them means nothing.
          showValue: m.showValue !== false && !(studyKind && node.data?.kind === "switch"),
          showUnits: m.showUnits !== false,
        },
      };
    });
  }

  const persistDisplayMeta = useCallback(
    (next) => {
      setDisplayMeta(next);
      if (games.away.current) return;
      const prev = readStoredMeta(storageKey);
      writeStoredMeta(storageKey, { ...prev, displayMeta: next });
    },
    [storageKey],
  );

  const patchPart = useCallback(
    // `kind` patches every part of that kind: a three-phase supply is three equal sources.
    (nodeId, patch, kind) => {
      // Enter commits a value and leaving the field commits it again; the repeat must not cost an undo.
      const cur = nodesRef.current.find((n) => n.id === nodeId)?.data;
      if (cur && Object.entries(patch).every(([k, v]) => cur[k] === v)) return;
      snapshot();
      userTouched.current = true;
      setNodes((ns) => {
        const next = ns.map((n) => (n.id === nodeId || (kind && n.data?.kind === kind) ? { ...n, data: { ...n.data, ...patch } } : n));
        persist(next, edges);
        return next;
      });
      setMsg("");
    },
    [edges, persist, setNodes, snapshot],
  );

  /** A slider turns a part. One drag is one step back for Undo. */
  function turnPart(nodeId, value) {
    const now = Date.now();
    if (liveCircuit.turned.current.id !== nodeId || now - liveCircuit.turned.current.at > 900) snapshot();
    liveCircuit.turned.current = { id: nodeId, at: now };
    userTouched.current = true;
    setNodes((ns) => ns.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, value } } : n)));
  }

  const changePartType = useCallback(
    (nodeId, nextType) => {
      const spec = PARTS.find((p) => p.type === nextType);
      if (!spec) return;
      snapshot();
      userTouched.current = true;
      setNodes((ns) => {
        const next = ns.map((n) => {
          if (n.id !== nodeId) return n;
          const value =
            nextType === "ground"
              ? 0
              : nextType === "source_v"
                ? 10
                : nextType === "source_i"
                  ? 0.001
                  : nextType === "switch" || nextType === "diode"
                    ? 1
                    : Number(n.data?.value) || 1000;
          return {
            ...n,
            data: {
              ...n.data,
              kind: nextType,
              unit: spec.unit || "",
              value,
              stepSource: nextType === "source_v",
            },
          };
        });
        persist(next, edges);
        return next;
      });
    },
    [edges, persist, setNodes, snapshot],
  );

  const deletePart = useCallback(
    (nodeId) => {
      snapshot();
      userTouched.current = true;
      setNodes((ns) => {
        const next = ns.filter((n) => n.id !== nodeId);
        setEdges((es) => {
          const nextEdges = es.filter((e) => e.source !== nodeId && e.target !== nodeId);
          persist(next, nextEdges);
          return nextEdges;
        });
        return next;
      });
      setDisplayMeta((m) => {
        const next = { ...m };
        delete next[nodeId];
        if (!games.away.current) writeStoredMeta(storageKey, { ...readStoredMeta(storageKey), displayMeta: next });
        return next;
      });
    },
    [persist, setEdges, setNodes, snapshot, storageKey],
  );

  const onDisplayMeta = useCallback(
    (nodeId, patch) => {
      adoptShared();
      const next = { ...displayMeta, [nodeId]: { ...(displayMeta[nodeId] || {}), ...patch } };
      persistDisplayMeta(next);
      setNodes((ns) =>
        ns.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                data: {
                  ...n.data,
                  displayLabel: next[nodeId].label,
                  showValue: next[nodeId].showValue !== false,
                  showUnits: next[nodeId].showUnits !== false,
                },
              }
            : n,
        ),
      );
    },
    [adoptShared, displayMeta, persistDisplayMeta, setNodes],
  );

  /** All that a game puts aside, and puts back. */
  function studioNow() {
    persist(nodesRef.current, edgesRef.current); // the last change may not have been saved yet
    return {
      ...cloneGraph(nodesRef.current, edgesRef.current, presetIdRef.current),
      past: past.current, future: future.current, viewing: viewingShared.current,
      title: docTitle, labels: displayMeta, titled: titleTouched.current,
    };
  }

  function showStudio(next) {
    past.current = next.past;
    future.current = next.future;
    viewingShared.current = next.viewing;
    titleTouched.current = next.titled;
    setCanUndo(next.past.length > 0);
    setCanRedo(next.future.length > 0);
    nodesRef.current = decorateCircuitNodes(next.nodes, next.pick, next.labels, next.edges);
    edgesRef.current = next.edges;
    presetIdRef.current = next.presetId;
    setNodes(nodesRef.current);
    setEdges(next.edges);
    setPresetId(next.presetId);
    setDocTitle(next.title);
    setDisplayMeta(next.labels);
    setSim(null);
    setSimError(null);
    setMsg("");
    setFitKey((k) => k + 1);
  }

  function loadExample(id) {
    const labels = games.away.current?.labels || displayMeta;
    games.leave();
    const fromPreset = presets?.find((row) => row[0] === id);
    const seed = fromPreset ? fromPreset[2] : EXAMPLES.find((row) => row[0] === id)?.[2];
    if (!seed) return;
    snapshot();
    const { nodes: n, edges: e } = toFlow(seed);
    const prefer = id === "rlc" ? "r1" : n.find((x) => x.data?.kind === "resistor")?.id || "";
    setNodes(decorateCircuitNodes(n, prefer, labels, e));
    setEdges(e);
    setPresetId(id);
    setSim(null);
    setSimError(null);
    setStudy(null);
    setMsg("");
    setStudyErr("");
    if (!titleTouched.current) {
      const title = defaultTitleForPreset(id);
      setDocTitle(title);
      writeStoredMeta(storageKey, { ...readStoredMeta(storageKey), docTitle: title, displayMeta: labels });
    }
    if (studyKind === "dcdc" || studyKind === "rectifier") {
      setStudyParams((p) => ({ ...p, topology: id }));
    } else if (studyKind === "inverter") {
      setStudyParams((p) => ({ ...p, kind: id }));
    }
    setFitKey((k) => k + 1);
  }

  /** Put a circuit from a link on the canvas, with the reader's own one step back on Undo. */
  function openShared({ graph, title, labels }, own) {
    games.leave();
    const mine = toFlow(own);
    viewingShared.current = false;
    past.current = [{ ...cloneGraph(mine.nodes, mine.edges, presetIdRef.current), own: true }];
    future.current = [];
    setCanUndo(true);
    setCanRedo(false);
    viewingShared.current = true;
    const { nodes: n, edges: e } = toFlow(graph);
    setDisplayMeta(labels);
    setNodes(decorateCircuitNodes(n, "", labels, e));
    setEdges(e);
    setPresetId("");
    setSim(null);
    setSimError(null);
    setStudy(null);
    setDocTitle(title || "Shared circuit");
    titleTouched.current = true;
    setShareNote("This circuit was shared with you. Change anything: your own is kept.");
    setFitKey((k) => k + 1);
  }

  useEffect(() => {
    if (linkedRunId) return undefined;
    // A second link pasted into the same tab only changes the part after #, so the page stays.
    const onHash = () => {
      const shared = decodeCircuit(codeInHash(window.location.hash));
      if (shared) openShared(shared, readStoredGraph(storageKey) || initialGraph || SERIES_RLC);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  });

  /** Put the reader's own circuit back, in place of the one from the link. */
  function backToOwn() {
    let copy;
    try {
      copy = JSON.parse(localStorage.getItem(ownKey));
      for (const [key, value] of [[storageKey, copy.graph], [`${storageKey}:meta`, copy.meta]]) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    } catch {
      setShareNote("Your own circuit could not be read back.");
      return;
    }
    stopViewing();
    const { nodes: n, edges: e } = toFlow(readStoredGraph(storageKey) || initialGraph || SERIES_RLC);
    const meta = readStoredMeta(storageKey);
    past.current = [];
    future.current = [];
    setCanUndo(false);
    setCanRedo(false);
    setDisplayMeta(meta.displayMeta);
    titleTouched.current = Boolean(meta.docTitle);
    setDocTitle(meta.docTitle || defaultTitleForPreset(presets?.[0]?.[0] || "rlc"));
    setNodes(decorateCircuitNodes(n, "", meta.displayMeta, e));
    setEdges(e);
    setPresetId("");
    setSim(null);
    setSimError(null);
    setStudy(null);
    forgetOwnCopy();
    setFitKey((k) => k + 1);
  }

  function stopViewing() {
    if (!viewingShared.current) return;
    viewingShared.current = false;
    dropShareHash();
  }

  /** The circuit on screen is theirs now, including a second link they have only looked at. */
  function keepThisOne() {
    if (viewingShared.current) {
      stopViewing();
      writeStoredMeta(storageKey, { docTitle, displayMeta });
      localStorage.setItem(storageKey, JSON.stringify(fromFlow(nodesRef.current, edgesRef.current)));
    }
    forgetOwnCopy();
  }

  function forgetOwnCopy() {
    localStorage.removeItem(ownKey);
    setHasOwnCopy(false);
    setShareNote("");
  }

  const shareBar = shareNote || hasOwnCopy ? (
    <div className="cs-share-note" role="status">
      <span>{shareNote || "You changed a shared circuit. Your own is kept aside."}</span>
      {hasOwnCopy ? (
        <>
          <button type="button" className="chip" onClick={backToOwn}>Back to my own circuit</button>
          <button type="button" className="chip" onClick={keepThisOne}>Keep this one</button>
        </>
      ) : (
        <button type="button" className="cs-share-close" aria-label="Dismiss" onClick={() => setShareNote("")}>×</button>
      )}
    </div>
  ) : null;

  async function shareCircuit() {
    const code = encodeCircuit(fromFlow(nodesRef.current, edgesRef.current), docTitle, displayMeta);
    const link = shareLink(code, window.location.href, import.meta.env.VITE_PUBLIC_URL);
    const local = /^(localhost|127\.|\[::1\])|\.localhost$/.test(new URL(link).hostname);
    const where = local ? " It opens only on this computer, because Arc is running here." : "";
    try {
      // A phone gets its own share sheet; a computer gets the link on the clipboard.
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: docTitle || "A circuit on Arc", url: link });
        setShareNote("");
        return;
      }
      await navigator.clipboard.writeText(link);
      setShareNote(`Link copied. Whoever opens it gets this circuit.${where}`);
    } catch (err) {
      if (err?.name === "AbortError") return;
      window.prompt("Copy this link. Whoever opens it gets this circuit.", link);
    }
  }

  function openImported({ graph, name, complete, notes }) {
    games.leave();
    snapshot();
    userTouched.current = true;
    const { nodes: n, edges: e } = toFlow(graph);
    persistDisplayMeta({}); // labels belong to the old circuit's parts
    setNodes(decorateCircuitNodes(n, "", {}, e));
    setEdges(e);
    setPresetId("");
    setSim(null);
    setSimError(null);
    persistDocTitle(`${name.replace(/\.\w+$/, "")}${complete ? "" : " (incomplete drawing)"}`);
    const aside = notes.map((x) => `${x.name} (line ${x.line})`).join(", ");
    setMsg(`Opened ${name}.${aside ? ` Not used: ${aside}.` : ""}`);
    setFitKey((k) => k + 1);
  }

  function copyNetlist() {
    const text = stale ? "" : sim?.cir || "";
    if (!text) {
      setMsg("Run the simulation first to get the netlist.");
      return;
    }
    void navigator.clipboard?.writeText(text);
  }

  function downloadCir() {
    const text = stale ? "" : sim?.cir || "";
    if (!text) {
      setMsg("Run the simulation first to get the netlist.");
      return;
    }
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(docTitle || "circuit").replace(/[^\w.-]+/g, "_")}.cir`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function buildStudyBody(graph) {
    const base = studyBody(studyKind, studyParams, graph.nodes || []);
    base.theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    base.skip_svg = true;
    if (presetId) base[studyKind === "inverter" ? "kind" : "topology"] = presetId;
    return base;
  }

  async function loadStudy(graph) {
    if (!studyKind) return;
    setStudyErr("");
    try {
      const sr = await fetch(`/api/syllabus/${studyKind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildStudyBody(graph)),
      });
      const data = await sr.json();
      if (!sr.ok || data.ok === false) {
        setStudy(data.unchecked ? data : null);
        setStudyErr(data.error || "Study failed");
        return;
      }
      setStudy(data);
      setFitKey((k) => k + 1);
    } catch {
      setStudy(null);
      setStudyErr("Could not reach the study model.");
    }
  }

  async function runSimulate(graphOverride = null, options = {}) {
    const silent = Boolean(options.silent);
    const token = (simToken.current += 1);
    if (!silent) {
      setSimBusy(true);
      setDockCollapsed(false);
    }
    if (!silent) setMsg("");
    setSimError(null);
    const graph =
      graphOverride && typeof graphOverride === "object" && graphOverride.schema
        ? graphOverride
        : fromFlow(nodes, edges);

    // PE syllabus: averaged model only (do not surface ngspice PATH noise)
    if (studyKind) {
      try {
        await loadStudy(graph);
        setSim(null);
      } finally {
        if (!silent && token === simToken.current) setSimBusy(false);
      }
      return;
    }

    try {
      const r = await fetch("/api/circuit-sandbox/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph }),
      });
      const body = await r.json();
      if (token !== simToken.current) return; // the circuit has changed since
      if (!r.ok || !body.ok) {
        const failure = simulateFailure(body);
        liveCircuit.failed(graph, failure);
        if (silent) {
          autoSimForRun.current = "";
        } else {
          setSimError(failure);
        }
        setSim(null);
      } else {
        body.graphSig = electricalSignature(graph);
        liveCircuit.got(body);
        setSim(body);
        if (linkedRunId) {
          const vr = await fetch(`/api/runs/${linkedRunId}/lab/verify`, { method: "POST" });
          if (vr.ok) {
            const payload = await vr.json();
            setLabVerify(payload.lab_verify || null);
            const labSim = payload.lab_verify?.simulate;
            const labTrace = labSim?.trace || labSim;
            if (labTrace?.vc_trace_ms?.length) {
              applyLabSimulate(labSim, payload.lab_verify, graph, body);
            }
          }
        }
      }
    } catch {
      if (token !== simToken.current) return;
      const failure = { message: "Arc did not answer. Check that it is still running, then run the simulation again.", needsSimulator: false };
      liveCircuit.failed(graph, failure);
      if (!silent) setSimError(failure);
      setSim(null);
    } finally {
      if (!silent) setSimBusy(false); // even when a newer silent run has overtaken it
    }
  }

  const selectedPart = nodes.find((n) => n.selected && n.data?.kind && n.data.kind !== "ground" && n.data.kind !== "junction");

  const commitPartValue = useCallback(
    (nodeId, raw) => {
      const v = Number(String(raw).trim());
      const cur = nodes.find((n) => n.id === nodeId);
      const switchOk = cur?.data?.kind === "switch" && v === 0;
      if (!Number.isFinite(v) || v < 0 || (v === 0 && !switchOk)) {
        setMsg("Enter a positive number.");
        return;
      }
      if (!cur || Number(cur.data?.value) === v) return;
      snapshot();
      userTouched.current = true;
      const next = nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, value: v } } : n));
      setNodes(next);
      setMsg("");
      persist(next, edges);
    },
    [nodes, edges, persist, setNodes, snapshot],
  );

  // The other view modes show a different drawing on purpose, so only "yours" is compared.
  const stale = useMemo(
    () =>
      Boolean(sim?.ok) &&
      (!sim.graphSig || (viewMode === "yours" && sim.graphSig !== electricalSignature(fromFlow(nodes, edges)))),
    [sim, viewMode, nodes, edges],
  );

  const liveCircuit = useLiveCircuit({
    on: !peMode, auto: !linkedRunId, nodes, edges, sim, busy: simBusy,
    run: (graph) => runSimulate(graph, { silent: true }),
    reuse(reply) {
      simToken.current += 1; // whatever is on its way is for another circuit
      setSimBusy(false);
      setSimError(null);
      setSim(reply);
    },
  });
  const verdict = useVerdict(games, liveCircuit.answer);
  useLivePicture(!peMode, liveCircuit, Boolean(games.broke));
  const wired = useMemo(() => namedWires(nodes, edges), [nodes, edges]);

  const diffChips = useMemo(() => {
    // "Agent's version" everywhere (bar pill, Changes, Agent's, Restore) is the agent's
    // original build; a re-derive on the human's edit must not erase the edit from Changes.
    const agentVersion = labMeta?.agent_seed_graph?.nodes?.length
      ? labMeta.agent_seed_graph
      : labMeta?.agent_baseline_graph;
    if (viewMode !== "changes" || !agentVersion) return [];
    const diff = diffCircuitGraphs(agentVersion, fromFlow(nodes, edges));
    return (diff.changed || []).map(formatValueChip);
  }, [viewMode, labMeta, nodes, edges]);

  const humanEdits = useMemo(() => {
    const seed = labMeta?.agent_seed_graph;
    if (seed?.nodes?.length) {
      const cur = fromFlow(nodes, edges);
      const diff = diffCircuitGraphs(seed, cur);
      if (!(diff.changed || []).length) return 0;
    }
    return (labMeta?.op_log || []).filter(
      (e) => e.author === "human" && e.op !== "restore" && e.electrical !== false,
    ).length;
  }, [labMeta, nodes, edges]);

  async function askAgentReDerive() {
    if (!linkedRunId) return;
    setMsg("");
    try {
      const r = await fetch(`/api/runs/${linkedRunId}/lab/re-derive`, { method: "POST" });
      const body = await r.json();
      if (!r.ok) {
        setMsg(body.error || "Re-derive failed");
        return;
      }
      setLabVerify(body.lab_verify || null);
      loadLinkedRun(true);
    } catch {
      setMsg("Could not reach re-derive.");
    }
  }

  async function restoreAgent() {
    if (!linkedRunId) return;
    if (!window.confirm("Replace your changes with the agent's version?")) return;
    const agentGraph = labMeta?.agent_seed_graph || labMeta?.agent_baseline_graph;
    setMsg("");
    try {
      const r = await fetch(`/api/runs/${linkedRunId}/lab/restore`, { method: "POST" });
      const body = await r.json();
      if (!r.ok) {
        setMsg(body.error || "Restore failed");
        return;
      }
      setLabVerify(body.lab_verify || null);
      setViewMode("yours");
      userTouched.current = false;
      loadLinkedRun(true);
      if (body.lab_verify?.simulate?.trace?.vc_trace_ms?.length) {
        applyLabSimulate(body.lab_verify.simulate, body.lab_verify, body.lab_verify.stale ? null : agentGraph);
      } else {
        void runSimulate(null, { silent: true });
      }
    } catch {
      setMsg("Could not restore agent version.");
    }
  }

  function clearCanvas() {
    snapshot();
    setNodes([]);
    setEdges([]);
    setSim(null);
    setSimError(null);
    setStudy(null);
    setMsg("");
    setFitKey((k) => k + 1);
  }

  const studyParamKey = peMode ? JSON.stringify(studyParams) : "";
  useEffect(() => {
    if (!peMode || !hydrated.current || nodes.length === 0) return undefined;
    const t = setTimeout(() => {
      void loadStudy(fromFlow(nodes, edges));
    }, 180);
    return () => clearTimeout(t);
    // ponytail: re-run averaged model when rail/preset changes; graph edits use Simulate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peMode, studyParamKey, presetId, nodes.length]);

  // Left out because they would do nothing: supply inductance on a plain resistor, modulation of a square wave,
  // an inductor that is not on the drawing.
  const idle = (key) => {
    if (key === "ls_h" || key === "overlap_deg") return studyParams.load === "R";
    if (key === "l_h") return !nodes.some((n) => n.data?.kind === "inductor");
    return ["ma", "mf"].includes(key) && presetId === "six-step";
  };

  const peReadouts = useMemo(() => {
    if (!study || !studyKind) return [];
    const keys = PE_READOUT_KEYS[studyKind] || [];
    return keys
      .filter((k) => study[k] != null && !idle(k))
      .map((k) => ({ key: k, label: OUT_LABELS[k] || k, value: formatReadout(k, study[k]) }));
  }, [study, studyKind, studyParams.load, presetId]);

  const railFields = (peMode ? PE_RAIL_FIELDS[studyKind] || [] : []).filter((key) => !idle(key));
  const inspectableParts = nodes.filter(
    (n) => n.data?.kind && n.data.kind !== "junction",
  );

  function selectPart(id) {
    setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })));
  }

  function onPresetChange(id) {
    if (id === "__clear__") {
      clearCanvas();
      setPresetId("");
      return;
    }
    loadExample(id);
  }

  const collabDrawer = linkedRunId ? (
    <aside className="studio-lab-drawer card-surface" aria-label="Lab collaboration">
      <LabVerifyPanel
        runId={linkedRunId}
        runData={linkedRunData}
        labVerify={labVerify}
        labMeta={labMeta}
        compact
        onAskAgent={linkedRunId ? () => void askAgentReDerive() : undefined}
        onReRun={linkedRunId ? () => void runSimulate(null, { silent: false }) : undefined}
        onAcceptSimulated={
          linkedRunId
            ? async () => {
                await fetch(`/api/runs/${linkedRunId}/lab/accept-simulated`, { method: "POST" });
                loadLinkedRun(true);
              }
            : undefined
        }
      />
      <h3>Activity</h3>
      <LabActivity labMeta={labMeta} onRestore={() => restoreAgent()} />
    </aside>
  ) : null;

  const collabChrome = (
    <>
      {linkedRunId ? (
        <LabProvenanceBar
          runTitle={runTitle}
          problemId={linkedRunId}
          revision={labMeta?.revision}
          humanEdits={humanEdits}
          viewMode={viewMode}
          onViewMode={setViewMode}
          onBackToProblem={() => {
            window.location.href = `/?problem=${linkedRunId}`;
          }}
          onRestore={restoreAgent}
          restoreDisabled={humanEdits === 0}
        />
      ) : null}
      {linkedRunId && viewMode === "agent" ? (
        <p className="lab-agent-view-strip" role="status">
          Viewing the agent&apos;s version. Switch to Yours to keep editing.
        </p>
      ) : null}
      {linkedRunId && viewMode === "changes" && diffChips.length ? (
        <div className="lab-changes-chip-row" role="status">
          {diffChips.map((chip) => (
            <span key={chip} className="lab-changes-chip">
              {chip}
            </span>
          ))}
        </div>
      ) : null}
    </>
  );

  if (peMode) {
    return (
      <div className={`lab-surface lab-surface-circuit${linkedRunId ? " has-linked-run" : ""} is-pe-study`}>
        <StudioStage subject="pe" title={title}>
          {stageExtra}
          <div className="studio-circuit-presets" role="group" aria-label="Topology">
            {(presets || EXAMPLES).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={presetId === id ? "chip is-pressed" : "chip"}
                aria-pressed={presetId === id}
                onClick={() => loadExample(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="st-note">Ideal switches</span>
          <button type="button" className="chip" onClick={shareCircuit}>Share</button>
          <button
            type="button"
            className="st-run studio-circuit-simulate-btn"
            disabled={simBusy}
            onClick={() => runSimulate(null, { silent: false })}
          >
            {simBusy ? "Simulating…" : "Simulate"}
          </button>
        </StudioStage>
        {collabChrome}
        {shareBar}
        <div className={`studio-circuit-lab-shell${linkedRunId ? " is-collab" : ""}`}>
          <div className="cs-app control-studio studio studio-circuit-app is-pe-study">
            <div className="pe-study-rail" role="group" aria-label="Study parameters">
              {railFields.map((key) => {
                const threePhase = key === "v_rms" && presetId?.endsWith("3");
                const label = threePhase ? "Supply, line to line, rms (V)" : LABELS[key] || key;
                const options = SELECTS[studyKind]?.[key];
                const part = nodes.find((n) => n.data?.kind === PART_FIELDS[studyKind]?.[key]);
                const value = railDraft?.key === key ? railDraft.text : part ? String(part.data.value) : studyParams[key] ?? "";
                return (
                  <label key={key} className="pe-study-field">
                    <span>{label}</span>
                    {options ? (
                      <select
                        aria-label={label}
                        value={value}
                        onChange={(e) => setStudyParams((p) => ({ ...p, [key]: e.target.value }))}
                      >
                        {options.map(([id, text]) => (
                          <option key={id} value={id}>
                            {text}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        aria-label={label}
                        inputMode="decimal"
                        value={value}
                        onBlur={() => setRailDraft(null)}
                        onChange={(e) => {
                          setRailDraft({ key, text: e.target.value });
                          const typed = parseValue(e.target.value);
                          if (typed === null) return; // not a number yet, so the last one stands
                          setStudyParams((p) => ({ ...p, [key]: String(typed) }));
                          if (part) patchPart(part.id, { value: typed }, part.data.kind);
                        }}
                      />
                    )}
                  </label>
                );
              })}
            </div>
            <div className="studio-circuit-canvas flow-wrap" ref={wrapRef}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChangeWrapped}
                onEdgesChange={onEdgesChangeWrapped}
                onConnect={onConnect}
                onEdgeDoubleClick={onEdgeDoubleClick}
                nodeTypes={nodeTypes}
                defaultEdgeOptions={EDGE_DEFAULTS}
                connectionLineType={ConnectionLineType.Step}
                connectionLineStyle={EDGE_STYLE}
                connectionMode={ConnectionMode.Loose}
                connectionRadius={28}
                snapToGrid
                snapGrid={[GRID, GRID]}
                deleteKeyCode={["Backspace", "Delete"]}
                edgesFocusable
                elementsSelectable
                minZoom={0.15}
                maxZoom={1.6}
                proOptions={{ hideAttribution: true }}
              >
                <FitViewOnChange signal={fitKey} />
                <Background gap={16} color="var(--ee-color-hairline)" />
              </ReactFlow>
            </div>
            <section className="studio-results studio-circuit-results" aria-live="polite">
              {studyErr ? (
                <p className="syllabus-error" role="alert">
                  {studyErr}
                </p>
              ) : null}
              {peReadouts.length ? (
                <dl className="pe-readout-strip syllabus-readout">
                  {peReadouts.map((row) => (
                    <div key={row.key}>
                      <dt>{row.label}</dt>
                      <dd className="tabular-nums">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : !studyErr ? (
                <p className="hint">Adjust parameters or press Simulate.</p>
              ) : null}
              <StudyFigures figures={study?.figures} />
            </section>
          </div>
          {collabDrawer}
        </div>
      </div>
    );
  }

  return (
    <div className={`lab-surface lab-surface-circuit is-live${linkedRunId ? " has-linked-run" : ""}${games.game ? " is-game" : ""}`}>
      <GameStage title={title || "Circuit Studio"} games={games} verdict={verdict} off={Boolean(linkedRunId)} />
      {collabChrome}
      <CircuitHeaderControls
        docTitle={docTitle}
        onTitleChange={persistDocTitle}
        saveState={saveState}
        simBusy={simBusy}
        onRun={() => {
          void runSimulate(null, { silent: false });
          // On a phone the results open below the drawing, out of sight.
          requestAnimationFrame(() => studioRef.current?.querySelector(".cs-dock")?.scrollIntoView({ block: "nearest" }));
        }}
        onShare={shareCircuit}
        onImport={() => importRef.current?.pick()}
        onCopyNetlist={copyNetlist}
        onDownloadCir={downloadCir}
        onResetPreset={() => (games.game ? games.play(games.game.id) : loadExample(presetId || "rlc"))}
        onClearCanvas={clearCanvas}
      />
      <CircuitImport ref={importRef} onOpen={openImported} />
      {games.game ? null : shareBar}
      <div ref={shellRef} className={`studio-circuit-lab-shell${linkedRunId ? " is-collab" : ""}`}>
        <div
          ref={studioRef}
          className={`cs-studio-v2 studio-circuit-app${dockCollapsed ? " is-dock-collapsed" : ""}${
            toolMode === "wire" ? " is-wire-mode" : ""
          }`}
        >
          <div className="cs-upper">
            <div className="cs-left-work">
              <CircuitToolbar
                toolMode={toolMode}
                onToolMode={setToolMode}
                onAdd={addPart}
                onUndo={undo}
                onRedo={redo}
                canUndo={canUndo}
                canRedo={canRedo}
                onFit={() => fitView({ ...FIT, duration: 150 })}
                presets={presets || EXAMPLES}
                presetId={presetId}
                onPreset={onPresetChange}
                disabled={simBusy}
              />
              <div className="cs-canvas studio-circuit-canvas flow-wrap" ref={wrapRef} {...WIRE_KEYS}>
                <ReactFlow
                  nodes={nodes}
                  edges={wired}
                  onNodesChange={onNodesChangeWrapped}
                  onEdgesChange={onEdgesChangeWrapped}
                  onConnect={onConnect}
                  onEdgeDoubleClick={onEdgeDoubleClick}
                  {...WIRE_MOUSE}
                  onNodeDoubleClick={(_, { id, data }) => data.kind === "switch" && turnPart(id, Number(data.value) >= 0.5 ? 0 : 1)}
                  panOnDrag={!COARSE}
                  nodeTypes={nodeTypes}
                  edgeTypes={LIVE_EDGES}
                  nodesDraggable={toolMode === "select"}
                  defaultEdgeOptions={EDGE_DEFAULTS}
                  connectionLineType={ConnectionLineType.Step}
                  connectionLineStyle={EDGE_STYLE}
                  connectionMode={ConnectionMode.Loose}
                  connectionRadius={toolMode === "wire" ? 40 : 32}
                  snapToGrid
                  snapGrid={[GRID, GRID]}
                  deleteKeyCode={["Backspace", "Delete"]}
                  edgesFocusable
                  elementsSelectable
                  minZoom={0.15}
                  maxZoom={3}
                  proOptions={{ hideAttribution: true }}
                >
                  <FitViewOnChange signal={fitKey} options={FIT} />
                  <CircuitZoomCluster fit={FIT} />
                </ReactFlow>
                <WireTag />
              </div>
              <LiveBench
                part={selectedPart}
                onTurn={turnPart}
                watch={watched(nodes, games.game)}
                say={games.broke ? "Nothing moves: the lamp is broken." : liveCircuit.say()}
                check={liveCircuit.check()}
                locked={Boolean(games.broke)}
              />
            </div>
            <CircuitInspector
              selectedPart={selectedPart}
              parts={inspectableParts}
              onSelect={selectPart}
              onPatch={patchPart}
              onChangeType={changePartType}
              onDelete={deletePart}
              displayMeta={displayMeta}
              onDisplayMeta={onDisplayMeta}
              nodes={nodes}
              onConnect={onConnect}
            />
            <Splitter
              resizable={inspectorSplit}
              label="Resize inspector"
              media="(min-width: 901px)"
              frameStyle={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "var(--cs-inspector-w)" }}
            />
          </div>
          <CircuitDock
            collapsed={dockCollapsed}
            onToggle={() => setDockCollapsed((v) => !v)}
            tab={dockTab}
            onTab={setDockTab}
            simBusy={simBusy}
            sim={sim}
            labVerify={labVerify}
            simError={simError}
            notice={msg}
            stale={stale}
          />
          <Splitter
            resizable={dockSplit}
            label="Resize waveform dock"
            media="(min-width: 901px)"
            frameStyle={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "var(--cs-dock-h)" }}
          />
        </div>
        {collabDrawer}
        <Splitter
          resizable={drawerSplit}
          label="Resize activity panel"
          media="(min-width: 901px)"
          frameStyle={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "var(--lab-drawer-w, 320px)" }}
        />
      </div>
    </div>
  );
}

export function CircuitSandbox({ linkedRunId = "", initialGraph = null, presets = null, storageKey = "arc-circuit-sandbox-v1", studyKind = "", title = "", stageExtra = null }) {
  return (
    <ReactFlowProvider>
      <CircuitSandboxInner
        linkedRunId={linkedRunId || ""}
        initialGraph={initialGraph}
        presets={presets}
        storageKey={storageKey}
        studyKind={studyKind}
        title={title}
        stageExtra={stageExtra}
      />
    </ReactFlowProvider>
  );
}