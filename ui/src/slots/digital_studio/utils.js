/** Convert Digital Studio diagram ↔ React Flow nodes/edges. */

export function diagramToFlow(diagram, activeStateId) {
  const states = diagram?.fsm?.states || [];
  const transitions = diagram?.fsm?.transitions || [];
  const nodes = states.map((s) => ({
    id: s.id,
    type: "state",
    position: { x: s.x || 0, y: s.y || 0 },
    data: {
      label: s.label || s.id,
      output: s.output,
      initial: !!s.initial,
      active: activeStateId === s.id,
    },
  }));
  const edges = transitions.map((t) => {
    const mealy = t.output != null && t.output !== "";
    const self = t.from === t.to;
    return {
      id: t.id,
      source: t.from,
      target: t.to,
      // Prefer side handles; self-loops use top→right so the curve is visible
      sourceHandle: self ? "t-out" : t.sourceHandle || "r-out",
      targetHandle: self ? "r-in" : t.targetHandle || "l-in",
      label: mealy ? `${t.input}/${t.output}` : String(t.input ?? "0"),
      type: self ? "default" : "smoothstep",
      markerEnd: { type: "arrowclosed" },
      style: { stroke: "var(--ee-color-ink, #202020)", strokeWidth: 1.75 },
      labelStyle: { fontFamily: "ui-monospace, monospace", fontSize: 12, fontWeight: 600 },
      labelBgStyle: { fill: "var(--ee-color-surface, #fff)", fillOpacity: 0.92 },
      labelBgPadding: [4, 6],
      labelBgBorderRadius: 4,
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
