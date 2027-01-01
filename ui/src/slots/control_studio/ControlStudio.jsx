import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  MiniMap,
  ConnectionLineType,
  MarkerType,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { X } from "lucide-react";
import { StudioPalette } from "./Palette.jsx";
import { StudioInspector } from "./Inspector.jsx";
import { ResultsDock } from "./ResultsDock.jsx";
import { studioNodeTypes } from "./nodes.jsx";
import { studioEdgeTypes } from "./edges.jsx";
import { FitViewOnChange } from "./FitViewOnChange.jsx";
import {
  diagramToFlow,
  flowSignature,
  flowToDiagram,
  freshId,
  humanBlockLabel,
  issuesByBlock,
  semanticSignature,
} from "./utils.js";
import { StudioToolbar } from "./StudioToolbar.jsx";
import { PRESETS, runVerified, uncheckedReasons } from "./presets.js";
import { MascotState } from "../../components/MascotState.jsx";
import { LabProvenanceBar } from "../../components/LabProvenanceBar.jsx";
import { LabVerifyPanel } from "../../components/LabVerifyPanel.jsx";
import "../../control-studio/studio.css";
import { useResizable } from "../../shell/useResizable.js";
import { Splitter } from "../../shell/Splitter.jsx";

function runIdFromSession(sessionId) {
  const sid = String(sessionId || "");
  const prefix = "cs-run-";
  return sid.startsWith(prefix) ? sid.slice(prefix.length) : "";
}

const GRID = 16;

function useNarrowViewport() {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 1199px)").matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1199px)");
    const fn = () => setNarrow(mq.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return narrow;
}

function formatOpTime(tsMs) {
  if (!tsMs) return "";
  try {
    return new Date(tsMs).toLocaleTimeString();
  } catch {
    return "";
  }
}

function formatOpSummary(op) {
  const bits = [op.op || "edit"];
  if (op.target) bits.push(op.target);
  if (op.detail && typeof op.detail === "object") {
    const params = Object.entries(op.detail)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
    if (params) bits.push(params);
  }
  return bits.join(" · ");
}

function minimapColor(node) {
  switch (node.type) {
    case "sum":
      return "var(--cs-accent)";
    case "pid":
      return "var(--cs-pid)";
    case "plant":
      return "var(--cs-copper)";
    case "scope":
      return "var(--cs-text)";
    case "source":
      return "var(--cs-source)";
    default:
      return "var(--cs-text-muted)";
  }
}

function targetsFromLastOp(payload, presenceNow) {
  const ids = new Set();
  const now = Date.now();
  if (!presenceNow?.highlight_until_ms || presenceNow.highlight_until_ms <= now) {
    return ids;
  }
  const last = (payload.op_log || []).slice(-1)[0];
  if (last?.target) ids.add(String(last.target));
  return ids;
}

function applySimAndAnalyze(sid, sim, setResults, setMargins, setStepData, setMsg, onSuccess, activeSidRef) {
  if (activeSidRef?.current && activeSidRef.current !== sid) return false;
  if (!sim?.ok) {
    setMsg(sim?.error || "simulate failed");
    return;
  }
  const an = sim.analyze?.ok ? sim.analyze : sim.analyze || sim;
  if (sim.analyze && !sim.analyze.ok) {
    setMsg(sim.analyze.error || "analyze failed");
  }
  const ts = Date.now();
  setResults({
    ts,
    step: `/api/control-studio/sessions/${sid}/plot/step`,
    bode: `/api/control-studio/sessions/${sid}/plot/bode`,
    rlocus: `/api/control-studio/sessions/${sid}/plot/root_locus`,
    nyquist: `/api/control-studio/sessions/${sid}/plot/nyquist`,
    verified: runVerified(sim),
    reasons: uncheckedReasons(sim),
  });
  setMargins({ ...(an && typeof an === "object" ? an : {}), routh: sim.routh, error_constants: sim.error_constants });
  if (sim.step_series) setStepData?.(sim.step_series);
  setMsg("");
  onSuccess?.();
  return true;
}

function FlowZoomHelpers({ zoomApi, setZoomPct }) {
  const { zoomIn, zoomOut } = useReactFlow();
  useEffect(() => {
    zoomApi.current = {
      in: () => zoomIn({ duration: 120 }),
      out: () => zoomOut({ duration: 120 }),
    };
    setZoomPct((z) => z || 1);
  }, [setZoomPct, zoomApi, zoomIn, zoomOut]);
  return null;
}

function CanvasDrop({ children, onDropBlock }) {
  const { screenToFlowPosition } = useReactFlow();
  return (
    <div
      className="studio-canvas-inner"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        e.preventDefault();
        const raw = e.dataTransfer.getData("application/control-studio-block");
        if (!raw) return;
        const item = JSON.parse(raw);
        const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        onDropBlock(item, pos);
      }}
    >
      {children}
    </div>
  );
}

function ControlStudioInner({ sessionId, onSession, autoBoot = false }) {
  const [session, setSession] = useState(null);
  const [groups, setGroups] = useState([]);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [msg, setMsg] = useState("");
  const [booting, setBooting] = useState(!sessionId);
  const [bootError, setBootError] = useState("");
  const [bootKey, setBootKey] = useState(0);
  const sseDebounce = useRef(null);
  const [results, setResults] = useState(null);
  const [stepData, setStepData] = useState(null);
  const [margins, setMargins] = useState(null);
  const [revision, setRevisionState] = useState(0);
  // Latest revision this tab has applied, readable from event handlers without waiting for a render.
  const revisionRef = useRef(0);
  const setRevision = useCallback((n) => {
    revisionRef.current = n;
    setRevisionState(n);
  }, []);
  // This tab's own writes in flight, and the highest SSE revision seen meanwhile (see beginWrite).
  const writesInFlight = useRef(0);
  const pendingEventRev = useRef(0);
  const pendingEventAuthor = useRef(null);
  // Signature of the diagram the shown results were computed from (see semanticSignature).
  const [lastSimSig, setLastSimSig] = useState(null);
  // Session whose results are shown or being computed on open: stops a second simulate for the same open.
  const resultsSidRef = useRef(null);
  // Session the studio is showing now; a simulate that returns for another session is dropped.
  const activeSidRef = useRef(null);
  const [connecting, setConnecting] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  // Live: every change is simulated as it is made. Off unless chosen, and remembered.
  const [live, setLive] = useState(() => readLive());
  const [liveBusy, setLiveBusy] = useState(false);
  const liveTried = useRef(null);
  const slideSave = useRef(null);
  const [presetPick, setPresetPick] = useState(null);
  const [bootPreset, setBootPreset] = useState(PRESETS[0]);
  const [wireHintOpen, setWireHintOpen] = useState(() => {
    try {
      return localStorage.getItem("arc.control.wireHintDismissed") !== "1";
    } catch {
      return true;
    }
  });
  const dismissWireHint = () => {
    setWireHintOpen(false);
    try {
      localStorage.setItem("arc.control.wireHintDismissed", "1");
    } catch {
      /* private mode: the chip simply returns next visit */
    }
  };
  const [fitBump, setFitBump] = useState(0);
  // Bumped whenever the node objects are replaced from the diagram; see FitViewOnChange.
  const [nodesEpoch, setNodesEpoch] = useState(0);
  const [zoomPct, setZoomPct] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const selectedIdRef = useRef(null);
  selectedIdRef.current = selectedId;
  const fitRef = useRef(() => {});
  const layoutRef = useRef(null);
  // Wide layout: palette | canvas | results. The canvas always keeps at least 360px.
  const paletteSplit = useResizable({
    key: "control.palette", cssVar: "--ctl-palette-w", axis: "x", defaultPx: 168, minPx: 140, maxPx: 320,
    side: "start", containerRef: layoutRef, minOtherPx: () => 360 + (resultsSplitRef.current?.sizeRef.current ?? 440),
  });
  const resultsSplit = useResizable({
    key: "control.results", cssVar: "--ctl-results-w", axis: "x", defaultPx: 440, minPx: 360, maxPx: 1100,
    side: "end", containerRef: layoutRef, minOtherPx: () => 360 + (paletteSplit.sizeRef.current ?? 168),
  });
  const resultsSplitRef = useRef(null);
  resultsSplitRef.current = resultsSplit;
  // Narrow layout (<1200px): results sit under the canvas; resize their height instead.
  const resultsRowSplit = useResizable({
    key: "control.results-h", cssVar: "--ctl-results-h", axis: "y", defaultPx: 400, minPx: 200, maxPx: 900,
    side: "end", containerRef: layoutRef, minOtherPx: 44 + 240,
  });
  const zoomApi = useRef({ in: () => {}, out: () => {} });
  const withSelection = useCallback(
    (list) => list.map((n) => ({ ...n, selected: n.id === selectedIdRef.current })),
    [],
  );
  const [validation, setValidation] = useState({ ok: true, issues: [], warnings: [] });
  const [highlight, setHighlight] = useState({ ids: new Set(), author: null });
  const linkedRunId = useMemo(() => runIdFromSession(sessionId), [sessionId]);
  const [linkedRun, setLinkedRun] = useState(null);
  const diagramBase = useRef({});
  const blockIssues = useMemo(() => issuesByBlock(validation), [validation]);
  // paint() must keep a stable identity: it feeds loadSession, which feeds the effect that
  // fetches the session. If paint changed whenever validation changed, each validate response
  // would trigger another session fetch and another validate, in an endless loop that
  // re-creates every node and wire (the cause of wires disappearing).
  const blockIssuesRef = useRef(blockIssues);
  blockIssuesRef.current = blockIssues;

  const paint = useCallback(
    (payload, { author = null } = {}) => {
      diagramBase.current = payload.diagram || {};
      const presence = payload.presence || {};
      const ids = targetsFromLastOp(payload, presence);
      const flow = diagramToFlow(payload.diagram, {
        issuesByBlock: blockIssuesRef.current,
        notes: payload.diagram?.notes,
        highlightSet: ids,
        flashAuthor: ids.size ? presence.last_author || author : null,
      });
      setNodes(withSelection(flow.nodes));
      setNodesEpoch((n) => n + 1);
      setEdges(flow.edges);
      setRevision(payload.revision || 0);
      setSession(payload);
      setHighlight({ ids, author: presence.last_author });
      if (presence.agent_editing) setMsg("Agent editing…");
    },
    [setNodes, setEdges, withSelection],
  );

  const refreshValidation = useCallback(
    (sid) => {
      fetch(`/api/control-studio/sessions/${sid}/validate`, { method: "POST" })
        .then((r) => r.json())
        .then(setValidation)
        .catch(() => {});
    },
    [],
  );

  const loadSession = useCallback(
    (sid, { simulate = true } = {}) => {
      fetch(`/api/control-studio/sessions/${sid}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((payload) => {
          paint(payload);
          refreshValidation(sid);
          // An edit made elsewhere: show it and mark the results out of date; the user re-simulates.
          if (!simulate) return;
          const sig = semanticSignature(payload.diagram);
          setSimRunning(true);
          fetch(`/api/control-studio/sessions/${sid}/simulate`, { method: "POST" })
            .then((r) => r.json())
            .then((sim) =>
              applySimAndAnalyze(sid, sim, setResults, setMargins, setStepData, setMsg, () => setLastSimSig(sig), activeSidRef),
            )
            .catch(() => {})
            .finally(() => setSimRunning(false));
        })
        .catch(() => setMsg("Session load failed"));
    },
    [paint, refreshValidation],
  );

  useEffect(() => {
    if (!linkedRunId) {
      setLinkedRun(null);
      return undefined;
    }
    let cancelled = false;
    fetch(`/api/runs/${linkedRunId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!cancelled && body) setLinkedRun(body);
      })
      .catch(() => {
        if (!cancelled) setLinkedRun(null);
      });
    return () => {
      cancelled = true;
    };
  }, [linkedRunId, lastSimSig, revision]);

  async function refreshLinkedLab() {
    if (!linkedRunId) return;
    await fetch(`/api/runs/${linkedRunId}/lab/verify`, { method: "POST" }).catch(() => {});
    const body = await fetch(`/api/runs/${linkedRunId}`).then((r) => (r.ok ? r.json() : null));
    if (body) setLinkedRun(body);
  }

  useEffect(() => {
    fetch("/api/control-studio/palette")
      .then((r) => r.json())
      .then((d) => setGroups(d.groups || []))
      .catch(() => setGroups([]));
  }, []);

  useEffect(() => {
    if (sessionId) {
      setBooting(false);
      setBootError("");
      // Open with results: simulate once per opened session (an edit made elsewhere later is handled by SSE).
      activeSidRef.current = sessionId;
      const first = resultsSidRef.current !== sessionId;
      resultsSidRef.current = sessionId;
      loadSession(sessionId, { simulate: first });
      return undefined;
    }
    if (!autoBoot && bootKey === 0) {
      setBooting(false);
      setBootError("");
      return undefined;
    }
    let cancelled = false;
    setBooting(true);
    setBootError("");
    const timeout = setTimeout(() => {
      if (!cancelled) {
        setBootError("Studio took too long to start.");
        setBooting(false);
      }
    }, 20_000);
    fetch("/api/control-studio/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: bootPreset.title, golden: bootPreset.id }),
    })
      .then((r) => r.json())
      .then((p) => {
        if (cancelled) return null;
        const url = new URL(window.location.href);
        url.searchParams.set("session", p.session_id);
        window.history.replaceState({}, "", url);
        setPresetPick(bootPreset.id);
        // The sessionId effect loads this session and runs the first simulate.
        onSession?.(p.session_id);
        return null;
      })
      .catch(() => {
        if (!cancelled) {
          setBootError("Could not create session");
          setBooting(false);
          setMsg("Could not create session");
        }
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [sessionId, loadSession, onSession, paint, refreshValidation, bootKey, autoBoot, bootPreset]);

  function startTemplate(preset = PRESETS[0]) {
    setBootPreset(preset);
    setBootError("");
    setBootKey((k) => k + 1);
  }

  // Preset picker: start that golden through the same session-start path, then let the
  // sessionId effect load it and run the first simulate.
  function choosePreset(id) {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetPick(id);
    setSelectedId(null);
    setResults(null);
    setStepData(null);
    setMargins(null);
    setLastSimSig(null);
    resultsSidRef.current = null;
    activeSidRef.current = "__switching__";
    setSimRunning(true);
    fetch("/api/control-studio/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: preset.title, golden: preset.id }),
    })
      .then((r) => r.json())
      .then((p) => {
        if (!p?.session_id) throw new Error("no session");
        const url = new URL(window.location.href);
        url.searchParams.set("session", p.session_id);
        window.history.replaceState({}, "", url);
        onSession?.(p.session_id);
      })
      .catch(() => setMsg("Could not start preset"));
  }

  const resyncFlowFromDiagram = useCallback(
    (diagram) => {
      if (!diagram) return;
      const flow = diagramToFlow(diagram, {
        issuesByBlock: blockIssues,
        notes: diagram?.notes,
        highlightSet: highlight.ids,
        flashAuthor: highlight.author,
      });
      setNodes(withSelection(flow.nodes));
      setNodesEpoch((n) => n + 1);
      setEdges(flow.edges);
    },
    [blockIssues, highlight.author, highlight.ids, setEdges, setNodes, withSelection],
  );

  useEffect(() => {
    if (!session?.diagram) return;
    resyncFlowFromDiagram(session.diagram);
  }, [validation, session?.diagram, session?.presence, highlight.ids.size, resyncFlowFromDiagram]);


  useEffect(() => {
    if (!selectedId) return undefined;
    const t1 = setTimeout(() => fitRef.current?.(0), 60);
    const t2 = setTimeout(() => fitRef.current?.(0), 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [selectedId]);

  const reloadFromEvent = useCallback(
    (sid, author = null) => {
      setFitBump((n) => n + 1);
      if (sseDebounce.current) clearTimeout(sseDebounce.current);
      // Another tab's edit: show it and mark results out of date. Agent edits re-simulate as before.
      sseDebounce.current = setTimeout(() => loadSession(sid, { simulate: author !== "human" }), 250);
    },
    [loadSession],
  );

  // Bracket a local write: beginWrite() before the request, the returned end(rev) when it settles.
  // rev is the revision from the response (or null). { reloaded: true } means the caller reloads the
  // whole session itself, so a held event is moot.
  const beginWrite = useCallback(() => {
    writesInFlight.current += 1;
    return (rev = null, { reloaded = false } = {}) => {
      writesInFlight.current = Math.max(0, writesInFlight.current - 1);
      if (writesInFlight.current > 0) return;
      const seen = pendingEventRev.current;
      pendingEventRev.current = 0;
      if (!reloaded && seen > Math.max(revisionRef.current, rev || 0) && session?.session_id) {
        reloadFromEvent(session.session_id, pendingEventAuthor.current);
      }
    };
  }, [reloadFromEvent, session?.session_id]);

  useEffect(() => {
    if (!session?.session_id) return undefined;
    const sid = session.session_id;
    const es = new EventSource(`/api/control-studio/sessions/${sid}/events`);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === "hello") return;
        const evRev = data.revision || 0;
        const evAuthor = data.last_op?.[0]?.author || null;
        // While this tab has a write in flight, its own echo can arrive before the HTTP response.
        // Hold the event; endWrite decides whether it was an echo or a real external edit.
        if (writesInFlight.current > 0) {
          pendingEventRev.current = Math.max(pendingEventRev.current, evRev);
          pendingEventAuthor.current = evAuthor;
          return;
        }
        if (evRev > revisionRef.current) reloadFromEvent(sid, evAuthor);
      } catch {
        /* ignore */
      }
    };
    return () => {
      es.close();
      if (sseDebounce.current) clearTimeout(sseDebounce.current);
    };
  }, [session?.session_id, reloadFromEvent]);

  const persist = useCallback(
    (diagram, meta = {}) => {
      const { op = "edit", target = null, detail = null } = typeof meta === "string" ? { op: meta } : meta;
      const sid = session?.session_id;
      if (!sid) return;
      const end = beginWrite();
      fetch(`/api/control-studio/sessions/${sid}/diagram`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diagram, author: "human", op, target, detail }),
      })
        .then((r) => r.json())
        .then((out) => {
          diagramBase.current = out.diagram;
          const nextRev = out.revision || revisionRef.current + 1;
          setRevision(nextRev);
          end(nextRev);
          // Keep session.diagram current: the resync effect rebuilds nodes from it whenever
          // validation changes, so a stale copy would revert the edit that was just saved.
          setSession((prev) => (prev ? { ...prev, diagram: out.diagram, revision: nextRev } : prev));
          refreshValidation(sid);
        })
        .catch(() => {
          end();
          setMsg("Save failed");
        });
    },
    [session?.session_id, refreshValidation, beginWrite, setRevision],
  );

  const onConnect = useCallback(
    (conn) => {
      setEdges((eds) => {
        const next = addEdge({ ...conn, id: freshId("w-", eds), type: "signal" }, eds);
        persist(flowToDiagram(nodes, next, diagramBase.current), {
          op: "connect",
          target: `${conn.source}→${conn.target}`,
        });
        return next;
      });
    },
    [nodes, persist, setEdges],
  );

  const onNodeDragStop = useCallback(() => {
    // A plain click also ends a "drag"; only save when a block really moved.
    const before = Object.fromEntries((diagramBase.current?.blocks || []).map((b) => [b.id, b]));
    const moved = nodes.some((n) => {
      const b = before[n.id];
      return !b || Math.abs((b.x || 0) - n.position.x) > 0.5 || Math.abs((b.y || 0) - n.position.y) > 0.5;
    });
    if (!moved) return;
    persist(flowToDiagram(nodes, edges, diagramBase.current), { op: "move" });
  }, [nodes, edges, persist]);

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  // One save for the whole delete: a block goes together with the wires attached to it.
  const onDelete = useCallback(
    ({ nodes: goneNodes, edges: goneEdges }) => {
      const blocks = new Set(goneNodes.map((n) => n.id));
      const wires = new Set(goneEdges.map((e) => e.id));
      if (!blocks.size && !wires.size) return;
      persist(
        flowToDiagram(
          nodesRef.current.filter((n) => !blocks.has(n.id)),
          edgesRef.current.filter((e) => !wires.has(e.id)),
          diagramBase.current,
        ),
        blocks.size ? { op: "delete_block", target: [...blocks].join(", ") } : { op: "disconnect" },
      );
      if (blocks.size) setSelectedId((cur) => (blocks.has(cur) ? null : cur));
    },
    [persist],
  );

  function placeBlock(item, position) {
    const id = freshId(item.type, nodes);
    // Clicked in the palette rather than dropped: put it below the diagram, where nothing is in the way.
    const below = nodes.length
      ? { x: Math.min(...nodes.map((n) => n.position.x)), y: Math.max(...nodes.map((n) => n.position.y)) + 144 }
      : { x: 120, y: 120 };
    const nx = {
      id,
      type: item.type === "sum" ? "sum" : item.type === "gain" ? "gain" : item.type === "transfer_function" ? "tf" : item.type === "pid" ? "pid" : item.type === "scope" ? "scope" : item.type.startsWith("plant_") ? "plant" : ["step", "ramp", "sine"].includes(item.type) ? "source" : "generic",
      position: position || below,
      data: {
        blockId: id,
        blockType: item.type,
        label: humanBlockLabel(item.type, item.label),
        params: { ...(item.default_params || {}) },
      },
    };
    const nextNodes = [...nodes, nx];
    setNodes(nextNodes);
    persist(flowToDiagram(nextNodes, edges, diagramBase.current), { op: "add_block", target: id });
    if (!position) setFitBump((n) => n + 1);
  }

  function runSim() {
    const sid = session?.session_id;
    if (!sid) return;
    const diagram = flowToDiagram(nodes, edges, diagramBase.current);
    const sig = flowSignature(nodes, edges);
    resultsSidRef.current = sid;
    setSimRunning(true);
    const end = beginWrite();
    let ended = false;
    const endOnce = (rev) => {
      if (!ended) {
        ended = true;
        end(rev);
      }
    };
    fetch(`/api/control-studio/sessions/${sid}/diagram`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diagram, author: "human", op: "edit" }),
    })
      .then((r) => r.json())
        .then((out) => {
        diagramBase.current = out.diagram;
        const simRev = out.revision || revisionRef.current;
        setRevision(simRev);
        endOnce(simRev);
        setSession((prev) => (prev ? { ...prev, diagram: out.diagram, revision: simRev } : prev));
        return fetch(`/api/control-studio/sessions/${sid}/simulate`, { method: "POST" })
          .then((r) => r.json())
          .then((sim) => {
            applySimAndAnalyze(sid, sim, setResults, setMargins, setStepData, setMsg, () => setLastSimSig(sig), activeSidRef);
          });
      })
      .catch(() => setMsg("Save failed"))
      .finally(() => {
        endOnce();
        setSimRunning(false);
      });
  }

  function undo() {
    if (!session?.session_id) return;
    const end = beginWrite();
    fetch(`/api/control-studio/sessions/${session.session_id}/undo`, { method: "POST", body: "{}" })
      .then((r) => r.json())
      .then(() => {
        end(null, { reloaded: true });
        // History changes mark the results out of date; the user decides when to simulate.
        loadSession(session.session_id, { simulate: false });
      })
      .catch(() => end());
  }

  const selected = useMemo(() => nodes.find((n) => n.id === selectedId) ?? null, [nodes, selectedId]);
  function patchSelected(params) {
    if (!selected) return;
    const next = nodes.map((n) =>
      n.id === selected.id ? { ...n, data: { ...n.data, params: { ...n.data.params, ...params } } } : n,
    );
    setNodes(next);
    persist(flowToDiagram(next, edges, diagramBase.current), {
      op: "set_param",
      target: selected.id,
      detail: params,
    });
  }

  const agentActive =
    session?.presence?.agent_editing ||
    (session?.presence?.agent_editing_until_ms && session.presence.agent_editing_until_ms > Date.now());
  const currentSig = useMemo(() => flowSignature(nodes, edges), [nodes, edges]);
  const changed = !simRunning && lastSimSig != null && currentSig !== lastSimSig;
  const livePending = live && changed && (liveBusy || liveTried.current !== currentSig);
  const resultsStale = changed && !livePending;
  const sid = session?.session_id;
  useEffect(() => {
    if (!livePending || liveBusy || !sid) return undefined;
    const timer = setTimeout(() => {
      liveTried.current = currentSig;
      setLiveBusy(true);
      fetch(`/api/control-studio/sessions/${sid}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diagram: flowToDiagram(nodes, edges, diagramBase.current) }),
      })
        .then((r) => r.json())
        .then((sim) => applySimAndAnalyze(sid, sim, setResults, setMargins, setStepData, setMsg, () => setLastSimSig(currentSig), activeSidRef))
        .catch(() => setMsg("Arc is not answering."))
        .finally(() => setLiveBusy(false));
    }, 60);
    return () => clearTimeout(timer);
  }, [livePending, liveBusy, sid, currentSig, nodes, edges]);

  /** A slider moves many times a second: the page follows at once, and the value is saved when it rests. */
  function slideSelected(params) {
    if (!selected) return;
    const next = nodes.map((n) => (n.id === selected.id ? { ...n, data: { ...n.data, params: { ...n.data.params, ...params } } } : n));
    setNodes(next);
    clearTimeout(slideSave.current);
    slideSave.current = setTimeout(() => persist(flowToDiagram(next, edges, diagramBase.current), { op: "set_param", target: selected.id, detail: params }), 400);
  }
  function toggleLive() {
    liveTried.current = null;
    writeLive(!live);
    setLive(!live);
  }
  const presetFromLog = (session?.op_log || []).find((o) => o.op === "create" && PRESETS.some((p) => p.id === o.target))?.target;
  const presetId = presetFromLog || presetPick || "";
  const runStatus = simRunning || livePending ? "Checking" : results?.verified && !resultsStale ? "Verified" : "Unchecked";
  const narrowViewport = useNarrowViewport();
  const inspectorFloating = Boolean(selected) && narrowViewport;

  function redo() {
    if (!session?.session_id) return;
    const end = beginWrite();
    fetch(`/api/control-studio/sessions/${session.session_id}/redo`, { method: "POST", body: "{}" })
      .then((r) => r.json())
      .then(() => {
        end(null, { reloaded: true });
        loadSession(session.session_id, { simulate: false });
      })
      .catch(() => end());
  }

  // Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo; left alone while typing in a field.
  const historyRef = useRef({ undo: () => {}, redo: () => {} });
  historyRef.current = { undo, redo };
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const tag = String(e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        historyRef.current.undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        historyRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!sessionId && !session && !booting && bootKey === 0) {
    return (
      <section className="cs-app control-studio studio-idle">
        <h2>Control block diagrams</h2>
        <p className="hint">Start a session, wire blocks, then simulate step response and margins.</p>
        <div className="studio-pick-list">
          {PRESETS.map((t) => (
            <button key={t.id} type="button" className="studio-pick-row" onClick={() => startTemplate(t)}>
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
      <section className="cs-app control-studio studio studio-booting">
        <MascotState kind="loading" title="Building PID · DC motor loop…" message="Creating the golden session and first simulate." />
      </section>
    );
  }
  if (bootError && !session) {
    return (
      <section className="cs-app control-studio studio studio-booting">
        <MascotState
          kind="error"
          title="Studio did not start"
          message={/failed to fetch|networkerror|load failed|http 50/i.test(bootError) ? "Arc is not answering. It opens by itself once Arc is running again." : bootError}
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

  const humanEdits = (linkedRun?.lab?.op_log || []).filter(
    (e) => e.author === "human" && e.op !== "restore" && e.electrical !== false,
  ).length;

  return (
    <>
      {linkedRunId ? (
        <LabProvenanceBar
          runTitle={linkedRun?.title}
          problemId={linkedRunId}
          revision={linkedRun?.lab?.revision}
          humanEdits={humanEdits}
          viewMode="yours"
          onViewMode={() => {}}
          onBackToProblem={() => {
            window.location.href = `/?problem=${linkedRunId}`;
          }}
          onRestore={() => {}}
          restoreDisabled
        />
      ) : null}
      {linkedRunId && linkedRun?.lab_verify ? (
        <div className="control-studio-lab-verify">
          <LabVerifyPanel
            labVerify={linkedRun.lab_verify}
            labMeta={linkedRun.lab}
            compact
            onReRun={() => {
              runSim();
              void refreshLinkedLab();
            }}
            onAskAgent={() => void fetch(`/api/runs/${linkedRunId}/lab/re-derive`, { method: "POST" }).then(() => refreshLinkedLab())}
            onAcceptSimulated={() => void fetch(`/api/runs/${linkedRunId}/lab/accept-simulated`, { method: "POST" }).then(() => refreshLinkedLab())}
          />
        </div>
      ) : null}
    <section
      ref={layoutRef}
      className={`cs-app control-studio cs-ctl studio${selected ? " has-selection" : ""}`}
    >
      <ReactFlowProvider>
        <StudioToolbar
          presetId={presetId}
          onPreset={choosePreset}
          resultsStale={resultsStale}
          simRunning={simRunning}
          zoomPct={zoomPct}
          onUndo={undo}
          onRedo={redo}
          onSimulate={runSim}
          live={live}
          onLive={toggleLive}
          onFit={() => fitRef.current?.()}
          onZoomIn={() => zoomApi.current.in?.()}
          onZoomOut={() => zoomApi.current.out?.()}
        />
        <StudioPalette groups={groups} onAdd={(item) => placeBlock(item)} />
        <div className="cs-canvas-col">
        <div className={`studio-canvas${connecting ? " is-connecting" : ""}`}>
          {wireHintOpen ? (
            <p className="studio-wire-hint">
              <span>Drag a port onto another port. Click a block or wire, then press Delete, to remove it.</span>
              <button type="button" className="studio-wire-hint-close" onClick={dismissWireHint} aria-label="Dismiss hint">
                <X size={13} strokeWidth={2} aria-hidden />
              </button>
            </p>
          ) : null}
          <CanvasDrop onDropBlock={placeBlock}>
            <FlowZoomHelpers zoomApi={zoomApi} setZoomPct={setZoomPct} />
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={studioNodeTypes}
              edgeTypes={studioEdgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onDelete={onDelete}
              onConnectStart={() => setConnecting(true)}
              onConnectEnd={() => setConnecting(false)}
              deleteKeyCode={["Backspace", "Delete"]}
              edgesFocusable
              elementsSelectable
              connectionRadius={32}
              onNodeDragStop={onNodeDragStop}
              onNodeClick={(_, node) => {
                setSelectedId(node.id);
                setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
              }}
              onPaneClick={() => {
                setSelectedId(null);
                setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
              }}
              onMove={(_, vp) => setZoomPct(vp.zoom)}
              snapToGrid
              snapGrid={[GRID, GRID]}
              connectionLineType={ConnectionLineType.Straight}
              elevateEdgesOnSelect={false}
              elevateNodesOnSelect
              defaultEdgeOptions={{
                type: "signal",
                zIndex: 0,
                markerEnd: { type: MarkerType.ArrowClosed, color: "currentColor", width: 11, height: 11 },
              }}
              minZoom={0.2}
              maxZoom={1.25}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={8} color="var(--cs-border)" size={1} />
              <Background gap={32} color="var(--cs-border-strong)" size={1} offset={0} />
              <FitViewOnChange
                revision={revision}
                nodeCount={nodes.length}
                agentBump={fitBump}
                nodesEpoch={nodesEpoch}
                fitRef={fitRef}
              />
            </ReactFlow>
          </CanvasDrop>
        </div>
        <StudioInspector
          selected={selected}
          blockIssues={blockIssues}
          onPatch={patchSelected} onSlide={live ? slideSelected : null}
          floating={inspectorFloating}
        />
        </div>
        <ResultsDock
          results={results}
          stepData={stepData}
          margins={margins}
          stale={resultsStale}
          status={runStatus}
          onSimulate={runSim}
          sessionId={session?.session_id}
          onResimulate={(sim) => {
            if (!sim?.ok) {
              setMsg(sim?.error || "simulate failed");
              return;
            }
            const an = sim.analyze?.ok ? sim.analyze : sim.analyze || sim;
            setMargins(an);
            if (sim.step_series) setStepData(sim.step_series);
            setResults((prev) => ({ ...prev, ts: Date.now(), verified: runVerified(sim), reasons: uncheckedReasons(sim) }));
            setMsg("");
          }}
        />
        <Splitter resizable={paletteSplit} label="Resize block palette" area="palette" media="(min-width: 1200px)" />
        <Splitter resizable={resultsSplit} label="Resize results panel" area="results" media="(min-width: 1200px)" />
        <Splitter resizable={resultsRowSplit} label="Resize results height" area="results" media="(min-width: 600px) and (max-width: 1199.98px)" />
        {msg ? <p className="studio-toast cs-status-msg">{msg}</p> : null}
      </ReactFlowProvider>
    </section>
    </>
  );
}

const LIVE_KEY = "arc.control.live";
function readLive() {
  try {
    return localStorage.getItem(LIVE_KEY) === "1";
  } catch {
    return false;
  }
}
function writeLive(on) {
  try {
    localStorage.setItem(LIVE_KEY, on ? "1" : "0");
  } catch {
    /* lasts until the page closes */
  }
}

export function ControlStudio({ autoBoot = false }) {
  const [sessionId, setSessionId] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return q.get("session") || "";
  });
  useEffect(() => {
    const sync = () => setSessionId(new URLSearchParams(window.location.search).get("session") || "");
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("arc-url", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("arc-url", sync);
    };
  }, []);
  return <ControlStudioInner sessionId={sessionId} onSession={setSessionId} autoBoot={autoBoot} />;
}
