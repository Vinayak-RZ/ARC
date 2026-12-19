// Pure logic for the revision map: indexing, trace, rescue path, weak spots, layout.
// No React here, so everything is unit-testable (graph.test.js).

export const LAYOUT = {
  nodeW: 120,
  label: 34,
  colW: 150,
  laneH: 150,
  pad: 40,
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
  const up = key === "ArrowUp";
  let best = null;
  for (const [cid, p] of layout.nodes) {
    if (cid === id || Math.abs(p.cx - here.cx) > LAYOUT.colW * 0.6) continue;
    const dy = p.cy - here.cy;
    if (up ? dy >= 0 : dy <= 0) continue;
    if (!best || Math.abs(dy) < best.d) best = { id: cid, d: Math.abs(dy) };
  }
  return best ? best.id : null;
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
 * Organic layout: a small deterministic force simulation. Links pull related concepts together,
 * everything repels, areas drift into their own band and prerequisites lean left. No random numbers,
 * so the same data always gives the same picture. Hubs (many links) are drawn bigger.
 */
export function layout(index) {
  const L = LAYOUT;
  const depth = depths(index);
  const ids = [...index.byId.keys()];
  const laneIdx = new Map();
  [...index.lanes.values()].sort((a, b) => a.order - b.order).forEach((l, i) => laneIdx.set(l.id, i));
  const deg = new Map(ids.map((id) => [id, (index.inn.get(id) || []).length + (index.out.get(id) || []).length]));
  const rad = new Map(ids.map((id) => [id, Math.round(15 + Math.min(14, deg.get(id) * 2.4))]));
  const P = new Map(
    ids.map((id) => {
      const hs = hashOf(id);
      const c = index.byId.get(id);
      return [
        id,
        { x: depth.get(id) * L.colW + ((hs % 61) - 30), y: laneIdx.get(c.lane) * L.laneH + (((hs >> 6) % 61) - 30), vx: 0, vy: 0 },
      ];
    }),
  );
  const steps = 420;
  for (let it = 0; it < steps; it += 1) {
    const alpha = 1 - it / steps;
    for (let i = 0; i < ids.length; i += 1) {
      const a = P.get(ids[i]);
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < ids.length; j += 1) {
        if (i === j) continue;
        const b = P.get(ids[j]);
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = Math.max(dx * dx + dy * dy, 1);
        const d = Math.sqrt(d2);
        const f = 14000 / d2;
        fx += (dx / d) * f;
        fy += (dy / d) * f;
        const m = rad.get(ids[i]) + rad.get(ids[j]) + 70;
        if (d < m) {
          fx += (dx / d) * (m - d) * 0.5;
          fy += (dy / d) * (m - d) * 0.5;
        }
      }
      const c = index.byId.get(ids[i]);
      fx += (depth.get(ids[i]) * L.colW - a.x) * 0.05;
      fy += (laneIdx.get(c.lane) * L.laneH - a.y) * 0.03;
      a.fx = fx;
      a.fy = fy;
    }
    for (const e of index.edges) {
      const a = P.get(e.from);
      const b = P.get(e.to);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(Math.hypot(dx, dy), 1);
      const want = 135 + rad.get(e.from) + rad.get(e.to);
      const f = (d - want) * 0.035;
      a.fx += (dx / d) * f;
      a.fy += (dy / d) * f;
      b.fx -= (dx / d) * f;
      b.fy -= (dy / d) * f;
    }
    for (const id of ids) {
      const p = P.get(id);
      p.vx = (p.vx + p.fx * alpha) * 0.6;
      p.vy = (p.vy + p.fy * alpha) * 0.6;
      p.x += p.vx;
      p.y += p.vy;
    }
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const id of ids) {
    const p = P.get(id);
    const r = rad.get(id);
    minX = Math.min(minX, p.x - L.nodeW / 2);
    minY = Math.min(minY, p.y - r);
    maxX = Math.max(maxX, p.x + L.nodeW / 2);
    maxY = Math.max(maxY, p.y + r + L.label);
  }
  const nodes = new Map();
  for (const id of ids) {
    const p = P.get(id);
    const r = rad.get(id);
    const cx = Math.round(p.x - minX + L.pad);
    const cy = Math.round(p.y - minY + L.pad);
    nodes.set(id, {
      x: cx - L.nodeW / 2,
      y: cy - r,
      w: L.nodeW,
      h: 2 * r + L.label,
      r,
      cx,
      cy,
      depth: depth.get(id),
      lane: index.byId.get(id).lane,
      degree: deg.get(id),
    });
  }
  return { nodes, bands: [], width: Math.round(maxX - minX + L.pad * 2), height: Math.round(maxY - minY + L.pad * 2), maxDepth: Math.max(0, ...depth.values()) };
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
