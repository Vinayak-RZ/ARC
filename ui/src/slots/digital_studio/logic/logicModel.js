// Pure helpers for the Logic & timing view: the `diagram.logic` model <-> React Flow.

export const GATE_TYPES = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR", "BUF"];
export const EMPTY_LOGIC = { inputs: [], gates: [], outputs: [], default_tpd_ns: 2 };
export const MAX_INPUTS = 6;
export const MAX_GATES = 32;
export const MAX_OUTPUTS = 4;

export const isUnary = (type) => type === "NOT" || type === "BUF";
export const maxFanin = (type) => (isUnary(type) ? 1 : 4);

/** Handles drawn on a gate: one per wired input plus a spare, within the type's limits. */
export function gateFanin(gate) {
  if (isUnary(gate.type)) return 1;
  return Math.min(4, Math.max(2, (gate.inputs || []).length + 1));
}

export function fmtNs(v) {
  if (v == null || Number.isNaN(Number(v))) return "";
  return `${+Number(v).toFixed(2)}`;
}

export function allIds(logic) {
  return new Set([
    ...(logic.inputs || []).map((n) => n.id),
    ...(logic.gates || []).map((n) => n.id),
    ...(logic.outputs || []).map((n) => n.id),
  ]);
}

export function nextId(logic, kind) {
  const used = allIds(logic);
  if (kind === "gate") {
    let i = 1;
    while (used.has(`g${i}`)) i += 1;
    return `g${i}`;
  }
  const letters = kind === "input" ? "ABCDEF" : "FGHJ";
  for (const ch of letters) if (!used.has(ch)) return ch;
  let i = 1;
  while (used.has(`${kind[0].toUpperCase()}${i}`)) i += 1;
  return `${kind[0].toUpperCase()}${i}`;
}

/** Returns a message when the logic is not ready to analyse, else "". */
export function localIssue(logic) {
  if (!logic || !(logic.inputs || []).length) return "Add an input to begin.";
  if (!(logic.outputs || []).length) return "Add an output to see timing.";
  for (const g of logic.gates || []) {
    const n = (g.inputs || []).length;
    if (isUnary(g.type) ? n !== 1 : n < 2) {
      return `Wire ${g.id}: ${g.type} needs ${isUnary(g.type) ? "exactly 1 input" : "2 to 4 inputs"}.`;
    }
  }
  for (const o of logic.outputs || []) {
    if (!o.from) return `Wire output ${o.id} to a gate or input.`;
  }
  return "";
}

/** Would wiring `source` into `target` close a combinational loop? */
export function wouldLoop(logic, source, target) {
  if (source === target) return true;
  // loop if `source` already depends on `target`
  const gates = new Map((logic.gates || []).map((g) => [g.id, g]));
  const seen = new Set();
  const stack = [source];
  while (stack.length) {
    const id = stack.pop();
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const g = gates.get(id);
    if (g) stack.push(...(g.inputs || []));
  }
  return false;
}

export function removeNodes(logic, ids) {
  const gone = new Set(ids);
  return {
    ...logic,
    inputs: logic.inputs.filter((n) => !gone.has(n.id)),
    gates: logic.gates
      .filter((g) => !gone.has(g.id))
      .map((g) => ({ ...g, inputs: (g.inputs || []).filter((s) => !gone.has(s)) })),
    outputs: logic.outputs
      .filter((o) => !gone.has(o.id))
      .map((o) => (gone.has(o.from) ? { ...o, from: null } : o)),
  };
}

export function changeGateType(gate, type) {
  const inputs = (gate.inputs || []).slice(0, maxFanin(type));
  return { ...gate, type, inputs };
}

export function logicToFlow(logic, analysis, selectedId) {
  const crit = analysis?.static?.critical_path?.nodes || [];
  const critNodes = new Set(crit);
  const critEdges = new Set();
  for (let i = 0; i + 1 < crit.length; i += 1) critEdges.add(`${crit[i]}>${crit[i + 1]}`);
  const arrival = analysis?.static?.arrival_ns || {};

  const nodes = [];
  for (const n of logic.inputs || []) {
    nodes.push({
      id: n.id,
      type: "portIn",
      position: { x: n.x ?? 0, y: n.y ?? 0 },
      selected: selectedId === n.id,
      data: { id: n.id, critical: critNodes.has(n.id) },
    });
  }
  for (const g of logic.gates || []) {
    nodes.push({
      id: g.id,
      type: "gate",
      position: { x: g.x ?? 0, y: g.y ?? 0 },
      selected: selectedId === g.id,
      data: {
        id: g.id,
        gtype: g.type,
        fanin: gateFanin(g),
        arrival: arrival[g.id],
        critical: critNodes.has(g.id),
      },
    });
  }
  for (const o of logic.outputs || []) {
    nodes.push({
      id: o.id,
      type: "portOut",
      position: { x: o.x ?? 0, y: o.y ?? 0 },
      selected: selectedId === o.id,
      data: { id: o.id, arrival: arrival[o.id], critical: critNodes.has(o.id) },
    });
  }

  const edges = [];
  const pos = new Map();
  for (const n of [...(logic.inputs || []), ...(logic.gates || []), ...(logic.outputs || [])]) pos.set(n.id, { x: n.x ?? 0, y: n.y ?? 0 });
  const wires = [];
  (logic.gates || []).forEach((g) => {
    (g.inputs || []).forEach((src, k) => {
      wires.push({ id: `${src}>${g.id}:${k}`, src, target: g.id, targetHandle: `in-${k}`, data: { kind: "gate", target: g.id, k } });
    });
  });
  for (const o of logic.outputs || []) {
    if (o.from) wires.push({ id: `${o.from}>${o.id}:out`, src: o.from, target: o.id, targetHandle: "in", data: { kind: "output", target: o.id } });
  }
  // Channels: sources feeding one column get one vertical lane each, nearest-the-column first, so wires
  // from different sources never run on top of each other.
  const columns = new Map();
  for (const w of wires) {
    const tx = pos.get(w.target)?.x ?? 0;
    const col = Math.round(tx / 16);
    if (!columns.has(col)) columns.set(col, new Set());
    columns.get(col).add(w.src);
  }
  const laneOf = new Map();
  for (const [col, srcs] of columns) {
    [...srcs]
      .sort((a, b) => (pos.get(a)?.y ?? 0) - (pos.get(b)?.y ?? 0) || String(a).localeCompare(String(b)))
      .forEach((s, i) => laneOf.set(`${col}|${s}`, i));
  }
  const bySource = new Map();
  for (const w of wires) {
    const t = pos.get(w.target) || { x: 0, y: 0 };
    const col = Math.round(t.x / 16);
    w.bendX = t.x - 20 - (laneOf.get(`${col}|${w.src}`) || 0) * 12;
    if (!bySource.has(w.src)) bySource.set(w.src, []);
    bySource.get(w.src).push(w);
  }
  for (const list of bySource.values()) {
    if (list.length < 2) continue;
    const first = list.reduce((a, b) => (b.bendX < a.bendX ? b : a));
    first.dot = true;
    for (const w of list) w.dotX = first.bendX;
  }
  for (const w of wires) {
    const hot = critEdges.has(`${w.src}>${w.target}`);
    edges.push({
      id: w.id,
      source: w.src,
      sourceHandle: "out",
      target: w.target,
      targetHandle: w.targetHandle,
      type: "wire",
      className: hot ? "is-critical" : "",
      style: hot ? { stroke: "var(--ee-color-accent)", strokeWidth: 2.5 } : undefined,
      data: { ...w.data, bendX: w.bendX, dot: !!w.dot, dotX: w.dotX },
    });
  }
  return { nodes, edges };
}

/** Gate ids in topological order (inputs first), for ordering waveform rows. */
export function topoOrder(logic) {
  const gates = logic?.gates || [];
  const ids = new Set(gates.map((g) => g.id));
  const done = new Set();
  const order = [];
  let guard = gates.length + 1;
  while (order.length < gates.length && guard > 0) {
    guard -= 1;
    for (const g of gates) {
      if (done.has(g.id)) continue;
      if ((g.inputs || []).every((s) => !ids.has(s) || done.has(s))) {
        done.add(g.id);
        order.push(g.id);
      }
    }
  }
  return order;
}

/** Parse a product term such as "AB'C" into {var: 0|1} using the known variable names. */
function parseTerm(term, vars) {
  const names = [...vars].sort((a, b) => b.length - a.length);
  const lits = {};
  let i = 0;
  const t = String(term).replace(/[\s*&.]/g, "");
  while (i < t.length) {
    const v = names.find((n) => t.startsWith(n, i));
    if (!v) return null;
    i += v.length;
    let val = 1;
    while (t[i] === "'" || t[i] === "\u2019") {
      val = 1 - val;
      i += 1;
    }
    lits[v] = val;
  }
  return lits;
}

function termCovers(term, vars, minterm) {
  const lits = parseTerm(term, vars);
  if (!lits) return false;
  return Object.entries(lits).every(([v, val]) => {
    const bit = (minterm >> (vars.length - 1 - vars.indexOf(v))) & 1;
    return bit === val;
  });
}

/** One-line K-map style explanation for a static-1 hazard, derived from the hazard data. */
export function explainHazard(h, truth) {
  const [m1, m2] = h?.minterms || [];
  if (m1 == null || m2 == null) return "";
  let line = `Minterms ${m1} and ${m2} are adjacent`;
  const vars = truth?.vars || [];
  const terms = String(truth?.expr?.[h.output] || "")
    .split("+")
    .map((t) => t.trim())
    .filter(Boolean);
  const t1 = terms.find((t) => termCovers(t, vars, m1));
  const t2 = terms.find((t) => termCovers(t, vars, m2));
  line += t1 && t2 && t1 !== t2 ? ` but covered by different terms (${t1}, ${t2}).` : " but no single term covers both.";
  if (h.fix_term) line += ` The consensus term ${h.fix_term} covers both.`;
  return line;
}

/** "F stays 1 when B changes (A=1, C=1)" */
export function describeHold(h) {
  const fixed = Object.entries(h?.fixed || {})
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");
  const level = h?.kind === "static-0" ? 0 : 1;
  return `${h.output} stays ${level} when ${h.changing} changes${fixed ? ` (${fixed})` : ""}`;
}
