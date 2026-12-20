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
  for (const g of logic.gates || []) {
    (g.inputs || []).forEach((src, k) => {
      const hot = critEdges.has(`${src}>${g.id}`);
      edges.push({
        id: `${src}>${g.id}:${k}`,
        source: src,
        sourceHandle: "out",
        target: g.id,
        targetHandle: `in-${k}`,
        type: "smoothstep",
        className: hot ? "is-critical" : "",
        style: hot ? { stroke: "var(--ee-color-accent)", strokeWidth: 2.5 } : undefined,
        data: { kind: "gate", target: g.id, k },
      });
    });
  }
  for (const o of logic.outputs || []) {
    if (!o.from) continue;
    const hot = critEdges.has(`${o.from}>${o.id}`);
    edges.push({
      id: `${o.from}>${o.id}:out`,
      source: o.from,
      sourceHandle: "out",
      target: o.id,
      targetHandle: "in",
      type: "smoothstep",
      className: hot ? "is-critical" : "",
      style: hot ? { stroke: "var(--ee-color-accent)", strokeWidth: 2.5 } : undefined,
      data: { kind: "output", target: o.id },
    });
  }
  return { nodes, edges };
}
