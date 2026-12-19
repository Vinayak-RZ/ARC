// Pure logic for the revision map: indexing, trace, rescue path, weak spots, layout.
// No React here, so everything is unit-testable (graph.test.js).

export const LAYOUT = {
  nodeW: 178,
  nodeH: 40,
  gapY: 8,
  frameHead: 34,
  framePad: 10,
  colGap: 96,
  subjGap: 22,
  top: 52,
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
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const list =
      key === "ArrowLeft"
        ? (index.inn.get(id) || []).map((e) => e.from)
        : (index.out.get(id) || []).map((e) => e.to);
    if (!list.length) return null;
    const here = layout.nodes.get(id);
    list.sort(
      (a, b) =>
        Math.abs(layout.nodes.get(a).y - here.y) - Math.abs(layout.nodes.get(b).y - here.y),
    );
    return list[0];
  }
  const here = layout.nodes.get(id);
  if (!here) return null;
  const sem = index.byId.get(id).sem;
  const col = [...index.byId.values()]
    .filter((c) => c.sem === sem)
    .map((c) => ({ id: c.id, y: layout.nodes.get(c.id).y }))
    .sort((a, b) => a.y - b.y);
  const at = col.findIndex((c) => c.id === id);
  const next = key === "ArrowUp" ? col[at - 1] : col[at + 1];
  return next ? next.id : null;
}

/**
 * Fixed layout: one column per semester, one framed card per subject inside it,
 * concepts stacked in the order they appear in the data. Same data, same picture.
 */
export function layout(index, { sems } = {}) {
  const L = LAYOUT;
  const semList = sems || [...new Set([...index.byId.values()].map((c) => c.sem))].sort((a, b) => a - b);
  const nodes = new Map();
  const frames = [];
  const cols = [];
  let x = 0;
  let height = 0;
  for (const sem of semList) {
    const subs = [...index.subjects.values()]
      .filter((s) => s.sem === sem)
      .map((s) => {
        const list = [...index.byId.values()].filter((c) => c.subject === s.id);
        return { s, list, lane: list.length ? index.lanes.get(list[0].lane)?.order ?? 99 : 99 };
      })
      .filter((r) => r.list.length)
      .sort((a, b) => a.lane - b.lane || String(a.s.code).localeCompare(String(b.s.code)));
    let y = L.top;
    const w = L.nodeW + L.framePad * 2;
    for (const { s, list } of subs) {
      const h = L.frameHead + list.length * (L.nodeH + L.gapY) - L.gapY + L.framePad * 2;
      frames.push({
        id: s.id,
        code: s.code,
        title: s.title,
        sem,
        lane: list[0].lane,
        count: list.length,
        x,
        y,
        w,
        h,
      });
      list.forEach((c, i) => {
        nodes.set(c.id, {
          x: x + L.framePad,
          y: y + L.frameHead + L.framePad + i * (L.nodeH + L.gapY),
          w: L.nodeW,
          h: L.nodeH,
        });
      });
      y += h + L.subjGap;
    }
    cols.push({ sem, x, w, label: `Sem ${sem}` });
    height = Math.max(height, y - L.subjGap);
    x += w + L.colGap;
  }
  return { nodes, frames, cols, width: x - L.colGap, height };
}
