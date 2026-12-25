import { MarkerType } from "@xyflow/react";
import { nodeForType } from "./nodes.jsx";
import { wireLabel } from "./edges.jsx";

const EDGE_MARKER = { type: MarkerType.ArrowClosed, color: "currentColor", width: 14, height: 14 };
const BOX_W = 96;
const PID_W = 168;

const HUMAN_BLOCK_LABELS = {
  step: "Step",
  ramp: "Ramp",
  sine: "Sine",
  gain: "Gain",
  sum: "Sum",
  pid: "PID",
  plant_dc_motor: "DC motor",
  plant_first_order: "First-order plant",
  scope: "Scope",
};

export function humanBlockLabel(type, label) {
  const id = String(type || "");
  if (label && label !== id && !label.includes("_")) return label;
  if (HUMAN_BLOCK_LABELS[id]) return HUMAN_BLOCK_LABELS[id];
  return id
    .replace(/^plant_/, "")
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
const BOX_H = 56;
const SUM_W = 56;

export function paramLine(params) {
  if (!params || typeof params !== "object") return "";
  for (const k of ["tf", "kp", "ki", "k", "tau"]) {
    if (params[k] != null) return `${k}=${params[k]}`;
  }
  return "";
}

export function diagramToFlow(diagram, { issuesByBlock = {}, notes = [], highlightSet = new Set(), flashAuthor = null } = {}) {
  const blocksById = Object.fromEntries((diagram?.blocks || []).map((b) => [b.id, b]));
  const nodes = (diagram?.blocks || []).map((b) => ({
    id: b.id,
    type: nodeForType(b.type),
    position: { x: b.x || 0, y: b.y || 0 },
    width: b.type === "sum" ? SUM_W : b.type === "pid" ? PID_W : BOX_W,
    height: BOX_H,
    zIndex: 2,
    data: {
      blockId: b.id,
      blockType: b.type,
      label: humanBlockLabel(b.type, b.label),
      rawLabel: b.label || "",
      params: b.params || {},
      paramLine: paramLine(b.params),
      issues: issuesByBlock[b.id] || [],
      notes,
      highlight: highlightSet.has(b.id),
      flashAuthor: flashAuthor && highlightSet.has(b.id) ? flashAuthor : null,
    },
  }));
  const edges = (diagram?.wires || []).map((w) => {
    const [fb, fp] = w.from.split(":");
    const [tb, tp] = w.to.split(":");
    const below = tp === "feedback" || w.route === "below";
    return {
      id: w.id,
      type: "signal",
      source: fb,
      target: tb,
      sourceHandle: fp,
      targetHandle: tp,
      markerEnd: EDGE_MARKER,
      zIndex: 0,
      data: { label: wireLabel(w.from, w.to, blocksById), route: below ? "below" : "forward" },
    };
  });
  return { nodes, edges };
}

/** First free id for a new block or wire. Counting items would reuse an id after a delete. */
export function freshId(prefix, items) {
  const taken = new Set(items.map((i) => i.id));
  let n = items.length + 1;
  while (taken.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

export function flowToDiagram(nodes, edges, base) {
  const blocks = nodes.map((n) => ({
    id: n.id,
    type: n.data?.blockType || "gain",
    label: n.data?.label,
    x: n.position.x,
    y: n.position.y,
    params: n.data?.params || {},
  }));
  const wires = edges.map((e) => ({
    id: e.id,
    from: `${e.source}:${e.sourceHandle || "out"}`,
    to: `${e.target}:${e.targetHandle || "in"}`,
  }));
  return {
    schema: "arc.control_studio.v1",
    id: base?.id || "diagram",
    title: base?.title || "Control Studio",
    blocks,
    wires,
    notes: base?.notes || [],
    meta: base?.meta || {},
  };
}

export function issuesByBlock(validation) {
  const map = {};
  for (const item of validation?.issues || []) {
    const bid = item.block_id;
    if (!bid) continue;
    map[bid] = map[bid] || [];
    map[bid].push(item);
  }
  for (const item of validation?.warnings || []) {
    const bid = item.block_id;
    if (!bid) continue;
    map[bid] = map[bid] || [];
    map[bid].push(item);
  }
  return map;
}

function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

function withPort(ref, fallback) {
  const s = String(ref ?? "");
  return s.includes(":") ? s : `${s}:${fallback}`;
}

// What a simulation depends on: block id, type and parameters, and which port feeds which.
// Positions, labels, notes, wire ids and selection are left out on purpose.
export function semanticSignature(diagram) {
  const blocks = (diagram?.blocks || [])
    .map((b) => ({ id: String(b.id), type: String(b.type), params: b.params || {} }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const wires = (diagram?.wires || [])
    .map((w) => `${withPort(w.from, "out")}>${withPort(w.to, "in")}`)
    .sort();
  return stableStringify({ blocks, wires });
}

export function flowSignature(nodes, edges) {
  return semanticSignature({
    blocks: nodes.map((n) => ({ id: n.id, type: n.data?.blockType || "gain", params: n.data?.params || {} })),
    wires: edges.map((e) => ({
      from: `${e.source}:${e.sourceHandle || "out"}`,
      to: `${e.target}:${e.targetHandle || "in"}`,
    })),
  });
}
