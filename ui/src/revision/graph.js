// Pure logic for the revision map: indexing, trace, rescue path, weak spots, layout.
// No React here, so everything is unit-testable (graph.test.js).

export const LAYOUT = {
  orb: 50,
  nodeW: 116,
  nodeH: 92,
  colW: 130,
  rowH: 98,
  gutter: 118,
  bandPad: 12,
  bandGap: 10,
  top: 6,
};

export function buildIndex(payload) {
  const byId = new Map();
  const order = new Map();
  (payload.concepts || []).forEach((c, i) => {
    byId.set(c.id, c);
    order.set(c.id, i);
  });
  const subjects = new Map((payload.subjects || []).map((s) => [s.id, s]));
  const lanes = new Map((payload.lanes || []).map((l, i) => [l.id, { ...l, order: i }]));
  const out = new Map();
  const inn = new Map();
  for (const id of byId.keys()) {
    out.set(id, []);
    inn.set(id, []);
  }
  const edges = (payload.edges || []).filter((e) => byId.has(e.from) && byId.has(e.to));
  for (const e of edges) {
    out.get(e.from).push(e);
    inn.get(e.to).push(e);
  }
  return { byId, order, subjects, lanes, out, inn, edges };
}

export const edgeKey = (e) => `${e.from}>${e.to}`;

/**
 * Walk from `id`. dir "needs" follows edges backwards (prerequisites),
 * dir "unlocks" follows them forwards. Returns the nodes reached with their
 * hop count and the set of edge keys used.
 */
export function traverse(index, id, dir, { depth = Infinity, kinds = ["needs", "helps"] } = {}) {
  const nodes = new Map();
  const edgeKeys = new Set();
  if (!index.byId.has(id)) return { nodes, edges: edgeKeys };
  const adj = dir === "needs" ? index.inn : index.out;
  let frontier = [id];
  const seen = new Set([id]);
  for (let hop = 1; hop <= depth && frontier.length; hop += 1) {
    const next = [];
    for (const cur of frontier) {
      for (const e of adj.get(cur) || []) {
        if (!kinds.includes(e.kind)) continue;
        edgeKeys.add(edgeKey(e));
        const other = dir === "needs" ? e.from : e.to;
        if (!seen.has(other)) {
          seen.add(other);
          nodes.set(other, hop);
          next.push(other);
        }
      }
    }
    frontier = next;
  }
  return { nodes, edges: edgeKeys };
}

/** Trace in one or both directions, merged. */
export function trace(index, id, mode = "both", opts = {}) {
  const nodes = new Map([[id, 0]]);
  const edges = new Set();
  const up = new Set();
  const down = new Set();
  if (mode === "needs" || mode === "both") {
    const r = traverse(index, id, "needs", opts);
    r.nodes.forEach((h, k) => {
      nodes.set(k, h);
      up.add(k);
    });
    r.edges.forEach((k) => edges.add(k));
  }
  if (mode === "unlocks" || mode === "both") {
    const r = traverse(index, id, "unlocks", opts);
    r.nodes.forEach((h, k) => {
      if (!nodes.has(k)) nodes.set(k, h);
      down.add(k);
    });
    r.edges.forEach((k) => edges.add(k));
  }
  return { nodes, edges, up, down };
}

/**
 * Everything `id` needs, earliest first. Only hard prerequisites by default.
 * Ties break by semester, then by the order concepts appear in the data.
 */
export function rescuePath(index, id, { kinds = ["needs"] } = {}) {
  const { nodes } = traverse(index, id, "needs", { kinds });
  const set = new Set(nodes.keys());
  const indeg = new Map();
  for (const n of set) {
    indeg.set(
      n,
      (index.inn.get(n) || []).filter((e) => set.has(e.from) && kinds.includes(e.kind)).length,
    );
  }
  const cmp = (a, b) =>
    index.byId.get(a).sem - index.byId.get(b).sem || index.order.get(a) - index.order.get(b);
  const ready = [...set].filter((n) => indeg.get(n) === 0).sort(cmp);
  const out = [];
  while (ready.length) {
    const n = ready.shift();
    out.push(n);
    for (const e of index.out.get(n) || []) {
      if (!set.has(e.to) || !kinds.includes(e.kind)) continue;
      indeg.set(e.to, indeg.get(e.to) - 1);
      if (indeg.get(e.to) === 0) {
        ready.push(e.to);
        ready.sort(cmp);
      }
    }
  }
  return out;
}

export function estimateMinutes(index, ids) {
  const words = ids.reduce((n, id) => n + (index.byId.get(id)?.words || 60), 0);
  return Math.max(ids.length ? 1 : 0, Math.round(words / 60));
}

/** Shaky concepts ranked by how many later concepts (hard dependencies) rely on them. */
export function weakSpots(index, shaky) {
  const rows = [];
  for (const id of shaky) {
    if (!index.byId.has(id)) continue;
    const { nodes } = traverse(index, id, "unlocks", { kinds: ["needs"] });
    rows.push({ id, dependants: nodes.size });
  }
  rows.sort((a, b) => b.dependants - a.dependants || index.order.get(a.id) - index.order.get(b.id));
  return rows;
}

/** Concepts not yet solid whose direct hard prerequisites are all solid. */
export function readyConcepts(index, solid) {
  const ready = new Set();
  for (const id of index.byId.keys()) {
    if (solid.has(id)) continue;
    const needs = (index.inn.get(id) || []).filter((e) => e.kind === "needs");
    if (needs.length && needs.every((e) => solid.has(e.from))) ready.add(id);
  }
  return ready;
}

/** For a subject: every concept outside it that its concepts need, within `depth` hops. */
export function subjectLens(index, subjectId, depth = 3) {
  const own = [...index.byId.values()].filter((c) => c.subject === subjectId).map((c) => c.id);
  const nodes = new Map(own.map((id) => [id, 0]));
  const edges = new Set();
  for (const id of own) {
    const r = traverse(index, id, "needs", { depth });
    r.nodes.forEach((h, k) => {
      if (!nodes.has(k) || nodes.get(k) > h) nodes.set(k, h);
    });
    r.edges.forEach((k) => edges.add(k));
  }
  return { nodes, edges, own };
}

/** Aggregate concept edges into subject-to-subject edges. */
export function subjectEdges(index) {
  const map = new Map();
  for (const e of index.edges) {
    const a = index.byId.get(e.from).subject;
    const b = index.byId.get(e.to).subject;
    if (a === b) continue;
    const key = `${a}>${b}`;
    const cur = map.get(key) || { from: a, to: b, count: 0, needs: 0 };
    cur.count += 1;
    if (e.kind === "needs") cur.needs += 1;
    map.set(key, cur);
  }
  return [...map.values()];
}

export function searchConcepts(index, q, limit = 8) {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const rows = [];
  for (const c of index.byId.values()) {
    const t = c.title.toLowerCase();
    const at = t.indexOf(s);
    if (at >= 0) rows.push({ id: c.id, score: at === 0 ? 0 : 1 });
    else if (c.id.includes(s) || (index.subjects.get(c.subject)?.code || "").toLowerCase().includes(s))
      rows.push({ id: c.id, score: 2 });
  }
  rows.sort((a, b) => a.score - b.score || index.order.get(a.id) - index.order.get(b.id));
  return rows.slice(0, limit).map((r) => r.id);
}

/**
 * Arrow-key move along edges. "left" goes to a prerequisite, "right" to a dependant,
 * "up" and "down" move within the same column. Returns an id or null.
 */
export function neighbour(index, layout, id, key) {
  const here = layout.nodes.get(id);
  if (!here) return null;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const list =
      key === "ArrowLeft"
        ? (index.inn.get(id) || []).map((e) => e.from)
        : (index.out.get(id) || []).map((e) => e.to);
    if (!list.length) return null;
    list.sort((a, b) => Math.abs(layout.nodes.get(a).y - here.y) - Math.abs(layout.nodes.get(b).y - here.y));
    return list[0];
  }
  const col = [...layout.nodes.entries()]
    .filter(([, p]) => p.depth === here.depth)
    .map(([cid, p]) => ({ id: cid, y: p.y }))
    .sort((a, b) => a.y - b.y);
  const at = col.findIndex((c) => c.id === id);
  const next = key === "ArrowUp" ? col[at - 1] : col[at + 1];
  return next ? next.id : null;
}

function hashOf(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

/** Longest chain of prerequisites below each concept: roots are 0. */
export function depths(index) {
  const memo = new Map();
  const visit = (id) => {
    if (memo.has(id)) return memo.get(id);
    memo.set(id, 0);
    let d = 0;
    for (const e of index.inn.get(id) || []) d = Math.max(d, visit(e.from) + 1);
    memo.set(id, d);
    return d;
  };
  for (const id of index.byId.keys()) visit(id);
  // Starting points sit just before the first thing that uses them, so the first column is not a tall stack.
  for (const id of index.byId.keys()) {
    if ((index.inn.get(id) || []).length) continue;
    const outs = (index.out.get(id) || []).map((e) => memo.get(e.to));
    if (outs.length) memo.set(id, Math.max(0, Math.min(...outs) - 1));
  }
  return memo;
}

/**
 * Skill-tree layout: columns are how deep a concept sits in the prerequisite chain,
 * rows are bands by area (the lane). No semesters. Same data, same picture.
 */
export function layout(index) {
  const L = LAYOUT;
  const depth = depths(index);
  const maxDepth = Math.max(0, ...depth.values());
  const nodes = new Map();
  const bands = [];
  let y = L.top;
  const laneList = [...index.lanes.values()].sort((a, b) => a.order - b.order);
  for (const lane of laneList) {
    const list = [...index.byId.values()].filter((c) => c.lane === lane.id);
    if (!list.length) continue;
    const cells = new Map();
    for (const c of list) {
      const d = depth.get(c.id);
      if (!cells.has(d)) cells.set(d, []);
      cells.get(d).push(c);
    }
    const rows = Math.max(...[...cells.values()].map((v) => v.length));
    const h = rows * L.rowH + L.bandPad * 2 - (L.rowH - L.nodeH);
    for (const [d, cell] of cells) {
      const off = ((rows - cell.length) * L.rowH) / 2;
      cell.forEach((c, i) => {
        const hs = hashOf(c.id);
        const x = L.gutter + d * L.colW + (L.colW - L.nodeW) / 2 + ((hs % 21) - 10);
        const ny = y + L.bandPad + off + i * L.rowH + (((hs >> 5) % 17) - 8);
        nodes.set(c.id, { x, y: ny, w: L.nodeW, h: L.nodeH, cx: x + L.nodeW / 2, cy: ny + L.orb / 2, depth: d, lane: lane.id });
      });
    }
    bands.push({ lane: lane.id, label: lane.label, y, h, count: list.length });
    y += h + L.bandGap;
  }
  return { nodes, bands, width: L.gutter + (maxDepth + 1) * L.colW, height: y - L.bandGap, maxDepth };
}

/** Concepts not yet solid whose hard prerequisites are all solid. Roots count: they are where you start. */
export function openConcepts(index, solid) {
  const open = new Set();
  for (const id of index.byId.keys()) {
    if (solid.has(id)) continue;
    const needs = (index.inn.get(id) || []).filter((e) => e.kind === "needs");
    if (needs.every((e) => solid.has(e.from))) open.add(id);
  }
  return open;
}
