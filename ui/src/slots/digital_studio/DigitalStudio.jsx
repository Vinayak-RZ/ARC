import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { MascotState } from "../../components/MascotState.jsx";
import { HelpButton, HelpContent } from "../../components/HelpButton.jsx";
import { Sym } from "../../components/rich.jsx";
import { EditHistory, FLOW_IN_PAGE, NumbersTable, TextbookBody, TextbookPage, TextbookPart } from "../../components/TextbookPage.jsx";
import { CanvasHint } from "./CanvasHint.jsx";
import { DigitalHeader, ExampleField, ZoomTools } from "./DigitalToolbar.jsx";
import { HELP, OP_LABELS } from "./help.js";
import { KmapEditor } from "./KmapEditor.jsx";
import { studioEdgeTypes } from "./edges.jsx";
import { studioNodeTypes } from "./nodes.jsx";
import { allTokens, diagramToFlow, examplesFor, fitFsm, flowToDiagram, mergeMeasured, stateCodes, templateSection, withoutStates } from "./utils.js";
import { DesignSteps, EncodingField, designStatus } from "./fsm/DesignPanel.jsx";
import { FsmInspector, FsmPalette } from "./fsm/FsmPalette.jsx";
import { SimDiagram, SimInput, SimPlayer, SimTrace } from "./fsm/SimPanel.jsx";
import { StateTable } from "./fsm/StateTable.jsx";
import { useDesign } from "./fsm/useDesign.js";
import { FsmClock, FsmSlack, SlackStep, slackStatus } from "./fsm/FsmSlack.jsx";
import { FSM_TIMING_DEFAULT, useFsmTiming } from "./fsm/useFsmTiming.js";
import { holdEdit, merge3 } from "./merge3.js";
import { LogicView } from "./logic/LogicView.jsx";
import { SeqView } from "./seq/SeqView.jsx";
import { fmtN, normSeq, signed } from "./seq/seqModel.js";
import { useSeqAnalysis } from "./seq/useSeqAnalysis.js";
import { EMPTY_LOGIC } from "./logic/logicModel.js";
import { fromSop } from "./logic/timingApi.js";
import { useLogicTiming } from "./logic/useLogicTiming.js";
import { SECTION_KEYS, forget, readRemembered, remember, sectionKeyOf, sessionApi, snapshotOf, viewOf } from "./sections.js";
import "../../control-studio/studio.css";
import "../../digital-studio/studio.css";
import "../../digital-studio/logic.css";
import "../../digital-studio/results.css";
import "../../digital-studio/seq.css";
import "../../digital-studio/textbook.css";

// Used only until the server's palette lists them; each carries view: "logic".
const LOGIC_GOLDENS = [
  { id: "hazard_static1", title: "Static-1 hazard (AB' + BC)", view: "logic" },
  { id: "full_adder_carry", title: "Full adder carry and sum", view: "logic" },
  { id: "ripple_carry_2bit", title: "2-bit ripple-carry adder", view: "logic" },
];

// Used only until the server lists the sequential-timing examples; each carries view: "seq".
const SEQ_GOLDENS = [
  { id: "setup_hold_window", title: "Setup and hold: drag D against the clock", view: "seq" },
  { id: "register_path_fmax", title: "Register path and max frequency", view: "seq" },
  { id: "setup_violation_fast_clock", title: "Setup violation: clock too fast", view: "seq" },
  { id: "hold_violation_skew", title: "Hold violation from clock skew", view: "seq" },
  { id: "ripple_vs_sync_3bit", title: "3-bit ripple vs synchronous counter", view: "seq" },
  { id: "ripple_vs_sync_4bit", title: "4-bit ripple vs synchronous counter", view: "seq" },
];

const GRID = 16;
const SECTION_LABEL = {
  "fsm:moore": "State machine, Moore",
  "fsm:mealy": "State machine, Mealy",
  logic: "Logic and timing",
  seq: "Sequential timing",
};

function seqStatusTitle(status, seq) {
  if (status === "Verified") return "The analytic slacks agree with the event simulation";
  if (status === "Checking") return "Re-running the timing analysis";
  return seq?.kind === "counter"
    ? "The counter model could not be checked against the simulation"
    : "The analytic slack could not be checked against the simulation";
}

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

function keyOfTemplate(t) {
  const s = templateSection(t);
  return s.view === "logic" ? "logic" : s.view === "seq" ? "seq" : `fsm:${s.machine}`;
}

export function DigitalStudio({ autoBoot = false, initialGolden = "", urlTab = "digital" }) {
  const [activeView, setActiveView] = useState("fsm");
  const [templates, setTemplates] = useState([]);
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(() => autoBoot || !!new URLSearchParams(window.location.search).get("session"));
  const [switching, setSwitching] = useState(false);
  const [bootError, setBootError] = useState("");
  const [bootKey, setBootKey] = useState(0);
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
  const [fsmReady, setFsmReady] = useState(false);
  const [logic, setLogic] = useState(EMPTY_LOGIC);
  const [seq, setSeq] = useState(() => normSeq(null));
  const [goldenId, setGoldenId] = useState("");
  const [simRunning, setSimRunning] = useState(false);
  const [hintReopen, setHintReopen] = useState(0);
  const [logicMsg, setLogicMsg] = useState("");
  const [encoding, setEncoding] = useState("binary");
  const [fsmParams, setFsmParams] = useState(FSM_TIMING_DEFAULT);
  const logicRef = useRef(EMPTY_LOGIC);
  const seqRef = useRef(null);
  const diagramRef = useRef(null);
  const savedRef = useRef({ revision: 0, diagram: null, logic: EMPTY_LOGIC, seq: null }); // see agree()
  const putChain = useRef(Promise.resolve());
  const sessionIdRef = useRef(null);
  const playRef = useRef(null);
  const fitApi = useRef(null); // set by whichever canvas is showing: (animated) => void
  const fsmFlow = useRef(null);
  const sectionRef = useRef("");
  const cacheRef = useRef({}); // section key -> snapshot, so a section can be swapped in at once
  const inflight = useRef({});
  const liveRef = useRef({});
  const presetRef = useRef([]);
  const autoSimmed = useRef(new Set());
  const switchToken = useRef(0);
  const sessionId = session?.session_id;
  const revision = session?.revision ?? 0;
  const lastSimRev = session?.last_sim_revision;
  const resultsStale = simResult && lastSimRev != null && revision > lastSimRev;

  sessionIdRef.current = sessionId;
  liveRef.current = { session, simResult, inputString, goldenId };

  /** The server's copy `p` is what this page and the server now agree on; `sent` is what was saved to get it. */
  const agree = useCallback((p, sent = p.diagram) => {
    diagramRef.current = p.diagram || null;
    savedRef.current = {
      revision: p.revision || 0,
      diagram: p.diagram,
      logic: sent?.logic || EMPTY_LOGIC,
      seq: normSeq(sent?.seq),
    };
  }, []);

  /** Take in what an agent or another tab saved, keeping what this page has not saved yet. Gives the server's diagram. */
  const catchUp = useCallback(async (sid) => {
    const p = await sessionApi.get(sid);
    const was = savedRef.current;
    if (sid !== sessionIdRef.current || p.revision <= was.revision) return p.diagram;
    const diagram = merge3(was.diagram, diagramRef.current, p.diagram);
    agree(p);
    diagramRef.current = diagram;
    logicRef.current = merge3(was.logic, logicRef.current, savedRef.current.logic);
    setLogic(logicRef.current);
    seqRef.current = merge3(was.seq, seqRef.current, savedRef.current.seq);
    setSeq(seqRef.current);
    // The results on screen are still the ones from before this edit.
    setSession((cur) => ({ ...p, diagram, last_sim: cur?.last_sim, last_sim_revision: cur?.last_sim_revision }));
    return p.diagram;
  }, [agree]);

  /** Save what make() gives once earlier saves are done. It looks for a newer copy first, so as not to write over it. */
  const save = useCallback((make, op, target, onError) => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    const edit = holdEdit(make, savedRef.current.diagram);
    putChain.current = putChain.current
      .then(() => catchUp(sid))
      .then((stored) => {
        const diagram = edit(sid === sessionIdRef.current, stored);
        return fetch(`/api/digital-studio/sessions/${sid}/diagram`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ diagram, author: "human", op, target }),
        })
          .then((r) => r.json())
          .then((p) => {
            if (sid !== sessionIdRef.current) return;
            if (p.error) {
              onError(p.error);
              return;
            }
            agree(p, diagram);
            // A save answers with its own edit, not the whole list.
            setSession((cur) => (cur ? { ...cur, ...p, op_log: p.last_op ? [...(cur.op_log || []), p.last_op] : cur.op_log } : cur));
          });
      })
      .catch(() => onError(null));
  }, [agree, catchUp]);

  const saveFailed = useCallback(
    (error) => setLogicMsg(`Not saved yet: ${error || "the studio server did not answer."}`),
    [],
  );

  const commitLogic = useCallback((fn, op = "edit_logic", target = null) => {
    logicRef.current = fn(logicRef.current);
    setLogic(logicRef.current);
    setLogicMsg("");
    save(() => {
      const base = diagramRef.current;
      return { ...base, logic: logicRef.current, meta: { ...base.meta, active_view: "logic" } };
    }, op, target, saveFailed);
  }, [save, saveFailed]);

  /** Same undoable save path as commitLogic, for the sequential-timing model. */
  const commitSeq = useCallback((fn, op = "edit_seq", target = null) => {
    seqRef.current = fn(seqRef.current || normSeq(null));
    setSeq(seqRef.current);
    setLogicMsg("");
    save(() => {
      const base = diagramRef.current;
      return { ...base, seq: seqRef.current, meta: { ...base.meta, active_view: "seq" } };
    }, op, target, saveFailed);
  }, [save, saveFailed]);

  // An agent's edit, or another tab's, shows up by itself. It queues behind this page's own saves, so
  // the news of an edit made here is old by the time it is read.
  useEffect(() => {
    if (!sessionId) return undefined;
    const es = new EventSource(`/api/digital-studio/sessions/${sessionId}/events`);
    es.onmessage = (ev) => {
      const rev = JSON.parse(ev.data).revision || 0;
      putChain.current = putChain.current
        .then(() => (rev > savedRef.current.revision ? catchUp(sessionId) : null))
        .catch(() => {});
    };
    return () => es.close();
  }, [sessionId, catchUp]);

  const timing = useLogicTiming({
    logic,
    active: activeView === "logic" && !!sessionId,
    resetKey: sessionId,
    commit: commitLogic,
  });
  const seqTiming = useSeqAnalysis({ seq, active: activeView === "seq" && !!sessionId, resetKey: sessionId });

  const activeState =
    playIdx >= 0 && simResult?.trace?.[playIdx]
      ? simResult.trace[playIdx].next
      : playIdx === -1 && simResult?.trace?.length
        ? simResult.trace[0]?.state
        : simResult?.final_state || null;

  const paint = useCallback(
    (diagram, active) => {
      const { nodes: n, edges: e } = diagramToFlow(diagram, active);
      setNodes((prev) => mergeMeasured(prev, n));
      setEdges(e);
    },
    [setNodes, setEdges],
  );

  const presetList = useMemo(
    () => [
      ...templates,
      ...[...LOGIC_GOLDENS, ...SEQ_GOLDENS].filter((g) => !templates.some((t) => t.id === g.id)),
    ],
    [templates],
  );
  presetRef.current = presetList;

  const defaultExample = useCallback((key) => {
    const list = presetRef.current;
    if (key === "logic" || key === "seq") return examplesFor(list, key)[0];
    return examplesFor(list, "fsm", key.split(":")[1])[0];
  }, []);

  const syncUrl = useCallback(
    (sid, golden) => {
      const url = new URL(window.location.href);
      url.searchParams.set("view", "studio");
      url.searchParams.set("tab", urlTab);
      url.searchParams.set("session", sid);
      if (golden) url.searchParams.set("golden", golden);
      window.history.replaceState({}, "", url.toString());
    },
    [urlTab],
  );

  /** Swap a whole section in as one React batch: no loading screen, no intermediate empty frame. */
  const applySnapshot = useCallback(
    (key, snap) => {
      const p = snap.session;
      sectionRef.current = key;
      sessionIdRef.current = p.session_id;
      agree(p);
      const lg = p.diagram?.logic || EMPTY_LOGIC;
      logicRef.current = lg;
      setLogic(lg);
      const sq = normSeq(p.diagram?.seq);
      seqRef.current = sq;
      setSeq(sq);
      setActiveView(viewOf(key));
      if (key !== "logic" && key !== "seq") setMachineType(key === "fsm:mealy" ? "mealy" : "moore");
      setSession(p);
      setGoldenId(snap.goldenId || "");
      setInputString(snap.inputString || "");
      setSimResult(snap.simResult || null);
      setMinimizeResult(null);
      setValidateMsg(null);
      setPlayIdx(-1);
      setPlaying(false);
      setSelectedStateId(null);
      setSelectedEdgeId(null);
      setLogicMsg("");
      setCapMessage("");
      paint(p.diagram, snap.simResult?.trace?.[0]?.state || null);
      remember(key, p.session_id);
      syncUrl(p.session_id, snap.goldenId);
    },
    [agree, paint, syncUrl],
  );

  /** The section's session: cached, else the remembered one, else a fresh copy of its default example. */
  const ensureSnapshot = useCallback((key) => {
    if (cacheRef.current[key]) return Promise.resolve(cacheRef.current[key]);
    if (inflight.current[key]) return inflight.current[key];
    const job = (async () => {
      let snap = null;
      const sid = readRemembered()[key];
      if (sid) {
        try {
          const p = await sessionApi.get(sid);
          if (sectionKeyOf(p.diagram) === key) snap = snapshotOf(p);
          else forget(key);
        } catch {
          forget(key);
        }
      }
      if (!snap) {
        const ex = defaultExample(key);
        if (!ex) throw new Error("No example for this section.");
        const p = await sessionApi.create(ex.id, ex.title);
        snap = snapshotOf(p, ex.id);
        remember(key, p.session_id);
      }
      cacheRef.current[key] = snap;
      return snap;
    })().finally(() => {
      delete inflight.current[key];
    });
    inflight.current[key] = job;
    return job;
  }, [defaultExample]);

  useEffect(() => {
    fetch("/api/digital-studio/palette")
      .then((r) => r.json())
      .then((d) => setTemplates(d.templates || []))
      .catch(() => setTemplates([]));
  }, []);

  // First load: the session in the link, else the remembered/default one for this page.
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get("session");
    setBooting(true);
    (async () => {
      try {
        if (sid) {
          try {
            const p = await sessionApi.get(sid);
            if (live) applySnapshot(sectionKeyOf(p.diagram), snapshotOf(p, params.get("golden") || ""));
            return;
          } catch (e) {
            // A link to a session that is gone opens a fresh one. Any other failure is shown.
            if (!autoBoot || !/unknown session/i.test(String(e.message || e))) throw e;
          }
        }
        if (!autoBoot) return;
        const golden = initialGolden || "sequence_detector_101";
        const pal = await fetch("/api/digital-studio/palette").then((r) => r.json()).catch(() => ({ templates: [] }));
        if (!live) return;
        setTemplates(pal.templates || []);
        presetRef.current = [
          ...(pal.templates || []),
          ...[...LOGIC_GOLDENS, ...SEQ_GOLDENS].filter((g) => !(pal.templates || []).some((t) => t.id === g.id)),
        ];
        const tpl = presetRef.current.find((t) => t.id === golden) || { id: golden };
        const key = keyOfTemplate(tpl);
        let snap = null;
        const remembered = readRemembered()[key];
        if (remembered) {
          try {
            const p = await sessionApi.get(remembered);
            if (sectionKeyOf(p.diagram) === key) snap = snapshotOf(p);
          } catch {
            forget(key);
          }
        }
        if (!snap) snap = snapshotOf(await sessionApi.create(golden, "Digital Studio"), golden);
        if (live) applySnapshot(sectionKeyOf(snap.session.diagram), snap);
      } catch (e) {
        if (live) setBootError(String(e.message || e));
      } finally {
        if (live) setBooting(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [autoBoot, bootKey, initialGolden, applySnapshot]);

  // A session opened by link may not say which example it came from: fall back on its title.
  useEffect(() => {
    if (!templates.length || !session?.diagram || templates.some((t) => t.id === goldenId)) return;
    const title = String(session.diagram.title || "").toLowerCase();
    const hit = templates.find((t) => t.id === title) || templates.find((t) => t.title.toLowerCase() === title);
    if (hit) setGoldenId(hit.id);
  }, [templates, session?.diagram, goldenId]);

  // Once the first section is up, fetch the other two so the first switch is instant too.
  const booted = !!sessionId;
  useEffect(() => {
    if (!booted || !templates.length) return undefined;
    let live = true;
    (async () => {
      for (const key of SECTION_KEYS) {
        if (!live) return;
        if (key === sectionRef.current || cacheRef.current[key]) continue;
        try {
          await ensureSnapshot(key);
        } catch {
          /* a section without an example just stays unfetched */
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [booted, templates, ensureSnapshot]);

  useEffect(() => {
    if (!session?.diagram) return;
    paint(session.diagram, activeState);
  }, [activeState, session?.diagram, paint]);

  // Fit including loops and labels as soon as a different diagram is on screen, before it is painted.
  useLayoutEffect(() => {
    if (activeView !== "fsm") {
      fsmFlow.current = null;
      setFsmReady(false);
      return;
    }
    if (fsmFlow.current && diagramRef.current) fitFsm(fsmFlow.current, diagramRef.current, 0);
  }, [sessionId, activeView]);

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

  /** Save an edit made to `base` (the diagram on screen), on top of whatever has been saved since. */
  function persistDiagram(nextDiagram, op = "edit", base = session?.diagram) {
    save(() => merge3(base, nextDiagram, diagramRef.current), op, null, (error) =>
      setCapMessage(error || "The studio server did not answer."),
    );
  }

  function startTemplate(e) {
    openGolden(e.currentTarget.dataset.id, e.currentTarget.dataset.title || "Digital Studio");
  }

  /** What the leaving section looks like right now (refs are ahead of state until the next render). */
  function stash(key) {
    const live = liveRef.current;
    const base = diagramRef.current || live.session.diagram;
    const diagram = key === "logic" ? { ...base, logic: logicRef.current } : key === "seq" ? { ...base, seq: seqRef.current || base.seq } : base;
    return { ...live, session: { ...live.session, diagram } };
  }

  /** Open another example of the current section: a fresh session, swapped in without a loading screen. */
  function openGolden(id, title) {
    const token = (switchToken.current += 1);
    setSwitching(true);
    setBootError("");
    putChain.current
      .then(() => sessionApi.create(id, title))
      .then((p) => {
        if (token !== switchToken.current) return;
        const key = sectionKeyOf(p.diagram);
        if (sessionIdRef.current && key !== sectionRef.current) cacheRef.current[sectionRef.current] = stash(sectionRef.current);
        delete cacheRef.current[key];
        applySnapshot(key, snapshotOf(p, id));
      })
      .catch((err) => (session ? setCapMessage(String(err.message || err)) : setBootError(String(err.message || err))))
      .finally(() => token === switchToken.current && setSwitching(false));
  }

  /** Go to another section (State machine Moore/Mealy, Logic and timing) keeping each one's edits. */
  function switchSection(key) {
    if (!sessionIdRef.current || key === sectionRef.current) return;
    const token = (switchToken.current += 1);
    const leaving = sectionRef.current;
    const cached = cacheRef.current[key];
    if (cached) setSwitching(false);
    else setSwitching(true);
    putChain.current
      .then(() => (cached ? cached : ensureSnapshot(key)))
      .then((snap) => {
        if (token !== switchToken.current) return;
        cacheRef.current[leaving] = stash(leaving);
        applySnapshot(key, snap);
      })
      .catch((err) => setCapMessage(String(err.message || err)))
      .finally(() => token === switchToken.current && setSwitching(false));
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

  function deleteStates(ids) {
    setSelectedStateId(null);
    persistDiagram(withoutStates(session.diagram, new Set(ids)), "delete_state");
  }

  function deleteSelectedState() {
    if (session?.diagram && selectedStateId) deleteStates([selectedStateId]);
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
    const key = `fsm:${nextType}`;
    if (cacheRef.current[key] || defaultExample(key)) {
      switchSection(key);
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
    if (view === activeView || !sessionIdRef.current) return;
    if (view === "logic" || view === "seq") return switchSection(view);
    const key = cacheRef.current[`fsm:${machineType}`] || defaultExample(`fsm:${machineType}`) ? `fsm:${machineType}` : "fsm:moore";
    return switchSection(key);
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
      .then((r) => commitLogic(() => r.logic, "from_kmap"))
      .catch((e) => setLogicMsg(String(e.message || e)));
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
      .then(setMinimizeResult);
  }

  function runSimulate() {
    const sid = sessionIdRef.current;
    if (!sid) return;
    setSimRunning(true);
    fetch(`/api/digital-studio/sessions/${sid}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input_string: liveRef.current.inputString }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (sid !== sessionIdRef.current) return;
        setSimResult(d);
        setPlayIdx(-1);
        setPlaying(false);
        setSession((s) => (s ? { ...s, last_sim: d, last_sim_revision: s.revision } : s));
      })
      .finally(() => sid === sessionIdRef.current && setSimRunning(false));
  }

  // Results are there when the studio opens: run the example's own input the first time a machine is shown.
  useEffect(() => {
    if (activeView !== "fsm" || !sessionId || simResult || !inputString) return;
    if (!(session?.diagram?.fsm?.states || []).length || autoSimmed.current.has(sessionId)) return;
    autoSimmed.current.add(sessionId);
    runSimulate();
    // runSimulate reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, sessionId, simResult, inputString, session?.diagram]);

  function undoRedo(kind) {
    const sid = sessionIdRef.current;
    if (!sid) return;
    // Queue behind pending saves so an undo never races the edit it should undo.
    putChain.current = putChain.current
      .then(() =>
        fetch(`/api/digital-studio/sessions/${sid}/${kind}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
      )
      .then((r) => (r.ok ? sessionApi.get(sid) : null))
      .then((p) => {
        if (!p) return;
        if (sid !== sessionIdRef.current) return;
        agree(p);
        const lg = p.diagram?.logic || EMPTY_LOGIC;
        logicRef.current = lg;
        setLogic(lg);
        if (p.diagram?.seq) {
          const sq = normSeq(p.diagram.seq);
          seqRef.current = sq;
          setSeq(sq);
        }
        setSession(p);
        paint(p.diagram, null);
      })
      .catch(() => {});
  }

  // Ctrl/Cmd+Z undo; Ctrl/Cmd+Shift+Z or Ctrl+Y redo. Fields keep their own text undo.
  const historyRef = useRef(undoRedo);
  historyRef.current = undoRedo;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.repeat) return;
      const el = e.target;
      const tag = String(el?.tagName || "").toLowerCase();
      const textual = tag === "input" && !["range", "checkbox", "radio", "button"].includes(String(el.type || "").toLowerCase());
      if (textual || tag === "textarea" || tag === "select" || el?.isContentEditable) return;
      const k = String(e.key || "").toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        historyRef.current("undo");
      } else if ((k === "z" && e.shiftKey) || (k === "y" && !e.shiftKey)) {
        e.preventDefault();
        historyRef.current("redo");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleMinterm(idx) {
    const base = diagramRef.current || session?.diagram;
    if (!base) return;
    const mt = new Set(base.combinational?.minterms || []);
    const dc = new Set(base.combinational?.dont_cares || []);
    if (mt.has(idx)) {
      mt.delete(idx);
      dc.add(idx);
    } else if (dc.has(idx)) {
      dc.delete(idx);
    } else {
      mt.add(idx);
    }
    const next = {
      ...base,
      ...(activeView === "logic" ? { logic: logicRef.current } : {}),
      combinational: {
        ...base.combinational,
        minterms: [...mt].sort((a, b) => a - b),
        dont_cares: [...dc].sort((a, b) => a - b),
      },
      meta: { ...base.meta, active_panel: "kmap", sync: "from_fsm" },
    };
    diagramRef.current = next;
    setSession((s) => (s ? { ...s, diagram: next } : s));
    persistDiagram(next, "set_minterms", base);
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

  const design = useDesign({ sessionId, revision, encoding, enabled: activeView === "fsm" && !!sessionId });

  const fsmTiming = useFsmTiming({ sessionId, revision, encoding, params: fsmParams, enabled: activeView === "fsm" && !!sessionId });
  const failingTargets = new Set((fsmTiming.data?.paths || []).filter((p) => p.slack_ns < 0).map((p) => p.target));

  if (!session && !booting && !switching && !bootError && !autoBoot) {
    return (
      <section className="ds-app digital-studio studio-idle">
        <h2>Digital: FSM and logic</h2>
        <p className="hint">Build state machines, transition tables, and K-maps. Simulate input sequences.</p>
        <div className="studio-pick-list">
          {templates.map((t) => (
            <button key={t.id} type="button" className="studio-pick-row" data-id={t.id} data-title={t.title} onClick={startTemplate}>
              <strong>{t.title}</strong>
              <span className="hint">{t.blurb}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const page = { subject: "electronics", title: "Digital Studio", className: "ds-app digital-studio cs-ctl" };
  if (!session && (booting || switching)) {
    return (
      <TextbookPage {...page}>
        <MascotState kind="loading" title="Opening Digital Studio…" message="Loading session." />
      </TextbookPage>
    );
  }
  if (bootError && !session) {
    return (
      <TextbookPage {...page}>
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
      </TextbookPage>
    );
  }
  if (!session) return null;

  const sectionOptions = examplesFor(presetList, activeView, machineType);
  const currentExample = presetList.find((p) => p.id === goldenId);
  const summary = currentExample ? currentExample.summary || currentExample.blurb || "" : "";
  const statesEmpty = !(session?.diagram?.fsm?.states || []).length;
  const diagram = session?.diagram;
  const inputNames = diagram?.inputs?.length ? diagram.inputs : ["x"];
  const outputNames = diagram?.outputs?.length ? diagram.outputs : ["z"];
  const trace = simResult?.trace || [];
  const taken = playIdx >= 0 ? trace[playIdx] : null;
  const selState = (diagram?.fsm?.states || []).find((s) => s.id === selectedStateId);
  const selEdge = (diagram?.fsm?.transitions || []).find((t) => t.id === selectedEdgeId);
  const simStatus = simResult?.ok ? (!simResult.unchecked && !resultsStale ? "Verified" : "Unchecked") : "Idle";
  const codes =
    design.data && !design.loading
      ? design.data.encoding?.codes
      : stateCodes((diagram?.fsm?.states || []).map((s) => s.id), encoding);

  // People read the label on a state; its id only shows when it has none.
  const nameOf = (id) => (diagram?.fsm?.states || []).find((x) => x.id === id)?.label || id;
  const shownSim = simResult?.ok
    ? { ...simResult, final_state: nameOf(simResult.final_state), trace: trace.map((t) => ({ ...t, state: nameOf(t.state), next: nameOf(t.next) })) }
    : simResult;
  const ft = fsmTiming.data;
  const worst = ft?.worst;
  const timeCheck = slackStatus(fsmTiming);
  const cost = design.data?.cost;
  const gateCheck = designStatus(design);
  const ran = simResult?.ok && trace.length > 0;
  const outputText = ran ? trace.map((t) => t.output).join(String(trace[0].output ?? "").length > 1 ? " " : "") : "";
  const simCheck = ran ? simStatus : "";
  const fsmRows = [
    { name: "State now", value: activeState ? nameOf(activeState) : "-", means: taken ? `After clock ${playIdx + 1}. It was in ${nameOf(taken.state)} and read ${taken.input}.` : "Where the machine is. Press Play under the picture to move it." },
    { name: "Output", value: outputText || "-", means: "What comes out, one value for each clock.", check: simCheck },
    { name: "Final state", value: ran ? shownSim.final_state || "-" : "-", means: "Where it stops when the input ends.", check: simCheck },
    { name: "Flip-flops", value: cost ? cost.flip_flops : "-", means: "How many bits it needs to remember its state.", check: gateCheck, testId: "design-cost" },
    { name: "Literals", value: cost ? cost.literals : "-", means: "Inputs to gates, counted over all equations. Fewer is smaller.", check: gateCheck },
    { name: "Gates, about", value: cost ? cost.gates_estimate : "-", means: "AND, OR and NOT gates, if every equation is built on its own.", check: gateCheck },
    { name: "Worst slack", value: worst ? `${signed(worst.slack_ns, 1)} ns` : "-", tone: worst ? (worst.slack_ns < 0 ? "bad" : "ok") : null, means: worst ? `Time to spare on the slowest equation, ${worst.target}. Below zero, the clock is too fast.` : "Time to spare on the slowest equation.", check: timeCheck, testId: "fsm-worst" },
    { name: <>Fastest clock <Sym k="fmax" /></>, value: ft ? `${fmtN(ft.fmax_mhz, 1)} MHz` : "-", means: "Above this, the slowest equation is not ready in time.", check: timeCheck, testId: "fsm-fmax" },
    { name: "Shortest period", value: ft ? `${fmtN(ft.min_period_ns, 2)} ns` : "-", means: "The same limit as a time: 1000 / MHz.", check: timeCheck },
    { name: "Hold slack", value: ft?.hold ? `${signed(ft.hold.slack_ns, 1)} ns` : "-", tone: ft?.hold ? (ft.hold.ok ? "ok" : "bad") : null, means: "How long data stays after the clock edge beyond what the flip-flop needs. A slower clock does not change it.", check: timeCheck },
  ];
  const fsmSay = statesEmpty
    ? "This machine has no states yet. Add one to begin."
    : simResult && !simResult.ok
      ? `It could not run: ${(simResult.errors || []).join("; ") || simResult.error}`
      : resultsStale
        ? "You changed the machine. Press Simulate again to see what it does now."
        : taken
          ? `Clock ${playIdx + 1} of ${trace.length}: in ${nameOf(taken.state)}, input ${taken.input} leads to ${nameOf(taken.next)}. The output is ${taken.output}.`
          : ran
            ? `In goes ${trace.map((t) => t.input).join(inputNames.length > 1 ? " " : "")}, out comes ${outputText}. It stops in ${shownSim.final_state}.`
            : "Press Simulate to run the input through the machine.";
  const view = {
    example: (
      <ExampleField
        value={goldenId}
        options={sectionOptions}
        summary={summary}
        onPick={(id) => {
          const g = presetList.find((x) => x.id === id);
          if (g) openGolden(g.id, g.title);
        }}
      />
    ),
    history: (
      <TextbookPart title="What changed">
        <EditHistory log={session.op_log} labels={OP_LABELS} />
      </TextbookPart>
    ),
    fitApi,
  };

  return (
    <ReactFlowProvider>
      <TextbookPage
        {...page}
        className={`${page.className}${switching ? " is-switching" : ""}`}
        resetKey={sectionRef.current}
        data-section={sectionRef.current}
        aria-busy={switching || undefined}
        aria-label={SECTION_LABEL[sectionRef.current] || "Digital Studio"}
        header={
          <DigitalHeader
            view={activeView}
            onView={switchView}
            machineType={machineType}
            onMachine={setMachine}
            resultsStale={resultsStale}
            simRunning={simRunning}
            logicStatus={activeView === "seq" ? seqTiming.status : timing.status}
            logicInputCount={logic.inputs.length}
            statusText={activeView === "seq" ? seqStatusTitle(seqTiming.status, seq) : undefined}
            onUndo={() => undoRedo("undo")}
            onRedo={() => undoRedo("redo")}
            canUndo={session?.can_undo ?? true}
            canRedo={session?.can_redo ?? false}
            onValidate={runValidate}
            onBuildKmap={buildFromKmap}
            onSimulate={runSimulate}
          />
        }
      >
        {activeView === "seq" ? (
          <SeqView key={sessionId} seq={seq} commit={commitSeq} timing={seqTiming} resetKey={sessionId} {...view} />
        ) : activeView === "logic" ? (
          <LogicView
            key={sessionId}
            logic={logic}
            commit={commitLogic}
            timing={timing}
            message={logicMsg}
            onMessage={setLogicMsg}
            kmap={<KmapEditor diagram={diagram} onToggle={toggleMinterm} onMinimize={runMinimize} onBuild={buildFromKmap} result={minimizeResult} />}
            {...view}
          />
        ) : (
          <TextbookBody
            say={fsmSay}
            keys={[
              { name: "State now", value: activeState ? nameOf(activeState) : "-" },
              { name: "Output", value: outputText || "-" },
              { name: "Fastest clock", value: ft ? `${fmtN(ft.fmax_mhz, 1)} MHz` : "-" },
              { name: "Worst slack", value: worst ? `${signed(worst.slack_ns, 1)} ns` : "-", tone: worst?.slack_ns < 0 ? "bad" : null },
            ]}
            tools={{ picture: <ZoomTools onFit={() => fitApi.current?.(true)} /> }}
            picture={
              <>
                {validateMsg ? (
                  <p className={`ds-validate${validateMsg.ok ? " is-ok" : " is-bad"}`} role="status">
                    {validateMsg.ok ? "Valid: every state has one way out for each input." : `Invalid: ${(validateMsg.errors || []).join("; ") || "the machine could not be checked"}`}
                    {(validateMsg.warnings || []).length ? ` ${validateMsg.warnings.join("; ")}` : ""}
                  </p>
                ) : null}
                <div className={`ds-canvas tb-canvas${connecting ? " is-connecting" : ""}`}>
                  {statesEmpty ? (
                    <div className="ds-empty-canvas">
                      <p>Add a state to begin</p>
                      <button type="button" className="cs-btn cs-btn-primary" onClick={() => addState()}>
                        Add state
                      </button>
                    </div>
                  ) : null}
                  <div className={`ds-canvas-flow${fsmReady ? " is-ready" : ""}`}>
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
                        if (session?.diagram && deleted?.length) deleteStates(deleted.map((n) => n.id));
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
                      {...FLOW_IN_PAGE}
                      minZoom={0.2}
                      maxZoom={1.5}
                      proOptions={{ hideAttribution: true }}
                      onInit={(inst) => {
                        fsmFlow.current = inst;
                        fitApi.current = (animated) => fitFsm(inst, diagramRef.current, animated ? 160 : 0);
                        fitFsm(inst, diagramRef.current, 0);
                        setFsmReady(true);
                      }}
                    >
                      <Background gap={8} color="var(--cs-border)" size={1} />
                      <Background gap={32} color="var(--cs-border-strong)" size={1} offset={0} />
                    </ReactFlow>
                  </div>
                </div>
                <FsmInspector
                  selState={selState}
                  selEdge={selEdge}
                  machineType={machineType}
                  outputNames={outputNames}
                  onUpdateState={updateSelectedState}
                  onDeleteState={deleteSelectedState}
                  onCycleEdge={() => cycleEdgeInput(selectedEdgeId)}
                  onDeleteEdge={deleteSelectedEdge}
                />
                <CanvasHint storageKey="arc.digital.fsmHintDismissed" reopenKey={hintReopen}>
                  Drag a state's dot onto another state to connect
                </CanvasHint>
                <SimPlayer
                  simResult={shownSim}
                  simStatus={simStatus}
                  stale={!!resultsStale}
                  playIdx={playIdx}
                  playing={playing}
                  onPlay={() => {
                    if (!playing && playIdx >= trace.length - 1) setPlayIdx(-1);
                    setPlaying((p) => !p);
                  }}
                  onStep={(d) => {
                    setPlaying(false);
                    setPlayIdx((i) => Math.max(-1, Math.min(trace.length - 1, i + d)));
                  }}
                  onReset={() => {
                    setPlaying(false);
                    setPlayIdx(-1);
                  }}
                />
              </>
            }
            numbers={
              <>
                <NumbersTable data-testid="fsm-numbers" rows={fsmRows} />
                <TextbookPart title="State table">
                  <StateTable
                    diagram={diagram}
                    codes={codes}
                    activeState={activeState}
                    taken={taken}
                    outputNames={outputNames}
                    onSelectState={(id) => {
                      setSelectedStateId(id);
                      setSelectedEdgeId(null);
                    }}
                    onEditCell={updateTableCell}
                  />
                </TextbookPart>
              </>
            }
            setup={
              <>
                {view.example}
                <TextbookPart title="Input">
                  <SimInput inputNames={inputNames} inputString={inputString} onInput={setInputString} simResult={simResult} running={simRunning} onRun={runSimulate} />
                </TextbookPart>
                <TextbookPart title="Build the machine">
                  <FsmPalette
                    capMessage={capMessage}
                    onAddState={addState}
                    onHintReopen={() => setHintReopen((n) => n + 1)}
                  />
                </TextbookPart>
                <TextbookPart title="State codes" tools={<HelpButton topic={HELP["fsm.design"]} label="How the design is derived" />}>
                  <EncodingField encoding={encoding} onEncoding={setEncoding} />
                </TextbookPart>
                <TextbookPart title="Clock and delays" tools={<HelpButton topic={HELP["fsm.timing"]} label="How to read the timing" extra={ft?.assumptions} />}>
                  <FsmClock params={fsmParams} onParams={setFsmParams} />
                </TextbookPart>
              </>
            }
            graphs={
              <>
                <TextbookPart title="Simulation">
                  <SimDiagram
                    diagram={diagram}
                    inputNames={inputNames}
                    outputNames={outputNames}
                    simResult={shownSim}
                    stale={!!resultsStale}
                    playIdx={playIdx}
                    onPick={(i) => {
                      setPlaying(false);
                      setPlayIdx(Math.min(i, trace.length - 1));
                    }}
                  />
                </TextbookPart>
                <TextbookPart title="Timing">
                  <FsmSlack timing={fsmTiming} params={fsmParams} />
                </TextbookPart>
              </>
            }
            working={
              <ol className="tb-steps">
                {trace.length && simResult?.ok ? (
                  <li>
                    <h3>Follow the input through the state table</h3>
                    <SimTrace trace={shownSim.trace} outputNames={outputNames} playIdx={playIdx} />
                  </li>
                ) : null}
                <DesignSteps design={design} failing={failingTargets} />
                <SlackStep timing={fsmTiming} />
              </ol>
            }
            notes={
              <div className="tb-two">
                <TextbookPart title="From diagram to gates">
                  <HelpContent topic={HELP["fsm.design"]} />
                </TextbookPart>
                <TextbookPart title="Is it fast enough?">
                  <HelpContent topic={HELP["fsm.timing"]} extra={ft?.assumptions} />
                </TextbookPart>
                {view.history}
              </div>
            }
          />
        )}
      </TextbookPage>
    </ReactFlowProvider>
  );
}
