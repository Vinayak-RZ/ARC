/** Convert Digital Studio diagram ↔ React Flow nodes/edges. */

const LOGIC_FALLBACK_IDS = new Set(["hazard_static1", "full_adder_carry", "ripple_carry_2bit", "kmap_three_var"]);

/** Which section an example belongs to. Templates without `view` fall back on known logic ids. */
export function templateSection(t) {
  const view = t.view === "logic" || t.view === "fsm" ? t.view : LOGIC_FALLBACK_IDS.has(t.id) ? "logic" : "fsm";
  return { view, machine: view === "fsm" ? (t.machine_type === "mealy" ? "mealy" : "moore") : null };
}

/** Examples for one section: logic, or fsm of one machine type. */
export function examplesFor(templates, view, machine) {
  return templates.filter((t) => {
    const s = templateSection(t);
    return s.view === view && (view === "logic" || s.machine === machine);
  });
}

const LOOP_STEP = 44;

function angleGap(a, b) {
  const d = Math.abs(((a - b + 540) % 360) - 180);
  return d;
}

/** Pick the direction (degrees, screen space) around the initial state with the most free room. */
function entryAngleFor(states, transitions, initial) {
  const dirs = [];
  for (const t of transitions) {
    if (t.from !== initial.id && t.to !== initial.id) continue;
    if (t.from === t.to) {
      dirs.push(-90);
      continue;
    }
    const other = states.find((s) => s.id === (t.from === initial.id ? t.to : t.from));
    if (!other) continue;
    dirs.push((Math.atan2((other.y || 0) - (initial.y || 0), (other.x || 0) - (initial.x || 0)) * 180) / Math.PI);
  }
  let best = 180;
  let bestScore = -1;
  for (const cand of [180, 225, 135, 270, 90, 315, 45, 0]) {
    const score = (dirs.length ? Math.min(...dirs.map((d) => angleGap(cand, d))) : 180) + (cand === 180 ? 45 : 0);
    if (score > bestScore + 1e-6) {
      best = cand;
      bestScore = score;
    }
  }
  return best;
}

const NODE_R = 42;

/** Extra bend so a straight transition does not run through a state that sits between its ends. */
function detour(states, t) {
  const a = states.find((s) => s.id === t.from);
  const b = states.find((s) => s.id === t.to);
  if (!a || !b) return 0;
  const dx = (b.x || 0) - (a.x || 0);
  const dy = (b.y || 0) - (a.y || 0);
  const len = Math.hypot(dx, dy);
  if (len < 1) return 0;
  const nx = -dy / len;
  const ny = dx / len;
  let worst = null;
  for (const o of states) {
    if (o.id === a.id || o.id === b.id) continue;
    const ox = (o.x || 0) - (a.x || 0);
    const oy = (o.y || 0) - (a.y || 0);
    const along = (ox * dx + oy * dy) / len;
    if (along < 0 || along > len) continue;
    const d = ox * nx + oy * ny;
    if (Math.abs(d) < NODE_R + 18 && (!worst || Math.abs(d) < Math.abs(worst))) worst = d;
  }
  if (worst == null) return 0;
  // Bow away from the obstacle; when it is dead centre, bow downwards.
  const away = Math.abs(worst) < 2 ? (ny >= 0 ? 1 : -1) : worst > 0 ? -1 : 1;
  return away * (Math.abs(worst) + NODE_R + 20);
}

export function diagramToFlow(diagram, activeStateId) {
  const states = diagram?.fsm?.states || [];
  const transitions = diagram?.fsm?.transitions || [];
  const mealy = diagram?.meta?.machine_type === "mealy";
  const nodes = states.map((s) => ({
    id: s.id,
    type: "state",
    position: { x: s.x || 0, y: s.y || 0 },
    data: {
      label: s.label || s.id,
      output: s.output,
      initial: !!s.initial,
      moore: !mealy,
      accepting: !mealy && String(s.output) === "1",
      entryAngle: s.initial ? entryAngleFor(states, transitions, s) : undefined,
      active: activeStateId === s.id,
    },
  }));
  // Group edges that share a pair of states so parallel and opposite transitions fan out.
  const groups = new Map();
  for (const t of transitions) {
    const key = t.from === t.to ? `self|${t.from}` : [t.from, t.to].sort().join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t.id);
  }
  const edges = transitions.map((t) => {
    const isMealy = t.output != null && t.output !== "";
    const self = t.from === t.to;
    const key = self ? `self|${t.from}` : [t.from, t.to].sort().join("|");
    const list = groups.get(key);
    const i = list.indexOf(t.id);
    const sign = t.from < t.to ? 1 : -1;
    const pair = self || list.length === 1 ? 0 : (i - (list.length - 1) / 2) * LOOP_STEP * sign;
    const bend = self ? 0 : pair + detour(states, t);
    const label = isMealy ? `${t.input}/${t.output}` : String(t.input ?? "0");
    return {
      id: t.id,
      source: t.from,
      target: t.to,
      // Handles only anchor the connection; the edge itself is drawn centre to centre.
      sourceHandle: t.sourceHandle || "r-out",
      targetHandle: t.targetHandle || "l-in",
      label,
      type: "fsm",
      markerEnd: { type: "arrowclosed", color: "currentColor", width: 12, height: 12 },
      data: { label, bend, loopIdx: self ? i : 0 },
      interactionWidth: 24,
    };
  });
  return { nodes, edges };
}

export function flowToDiagram(diagram, nodes, edges) {
  const byId = Object.fromEntries((diagram?.fsm?.states || []).map((s) => [s.id, s]));
  const states = nodes.map((n) => {
    const prev = byId[n.id] || {};
    return {
      id: n.id,
      x: n.position?.x ?? 0,
      y: n.position?.y ?? 0,
      label: n.data?.label || n.id,
      output: n.data?.output ?? prev.output ?? "0",
      initial: !!(n.data?.initial ?? prev.initial),
    };
  });
  const prevT = Object.fromEntries((diagram?.fsm?.transitions || []).map((t) => [t.id, t]));
  const transitions = edges.map((e) => {
    const prev = prevT[e.id] || {};
    let input = prev.input || "0";
    let output = prev.output ?? null;
    if (typeof e.label === "string" && e.label.includes("/")) {
      const [a, b] = e.label.split("/");
      input = a;
      output = b;
    } else if (typeof e.label === "string" && e.label.length) {
      input = e.label;
    }
    return {
      id: e.id,
      from: e.source,
      to: e.target,
      input,
      output,
      sourceHandle: e.sourceHandle || prev.sourceHandle || null,
      targetHandle: e.targetHandle || prev.targetHandle || null,
    };
  });
  return {
    ...diagram,
    fsm: { states, transitions },
    meta: { ...(diagram.meta || {}), sync: "from_fsm" },
  };
}

/** Gray code for K-map column/row headers */
export function grayCodes(n) {
  if (n <= 0) return [""];
  const out = [];
  const count = 1 << n;
  for (let i = 0; i < count; i++) {
    const g = i ^ (i >> 1);
    out.push(g.toString(2).padStart(n, "0"));
  }
  return out;
}

export function kmapAxes(nVars) {
  if (nVars === 2) return { rowBits: 1, colBits: 1 };
  if (nVars === 3) return { rowBits: 1, colBits: 2 };
  if (nVars === 4) return { rowBits: 2, colBits: 2 };
  if (nVars === 5) return { rowBits: 2, colBits: 3 };
  return { rowBits: 3, colBits: 3 };
}

export function cellIndex(rowGray, colGray) {
  return parseInt(rowGray + colGray, 2);
}

/** Every input token for an n-bit input ("0","1" or "00".."11" ...). */
export function allTokens(nBits) {
  const n = Math.max(1, nBits || 1);
  return Array.from({ length: 2 ** n }, (_, i) => i.toString(2).padStart(n, "0"));
}
