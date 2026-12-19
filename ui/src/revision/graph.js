// Pure logic for the revision map: indexing, trace, rescue path, weak spots, layout.
// No React here, so everything is unit-testable (graph.test.js).

export const LAYOUT = {
  nodeW: 120,
  label: 34,
  rowH: 128,
  laneW: 172,
  pad: 40,
  tierSize: 3,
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
 * Arrow-key move. Up goes to a prerequisite, down to a dependant, left and right to the nearest
 * neighbour on the same level of the board. Returns an id or null.
 */
export function neighbour(index, layout, id, key) {
  const here = layout.nodes.get(id);
  if (!here) return null;
  if (key === "ArrowUp" || key === "ArrowDown") {
    const list =
      key === "ArrowUp"
        ? (index.inn.get(id) || []).map((e) => e.from)
        : (index.out.get(id) || []).map((e) => e.to);
    if (!list.length) return null;
    list.sort((a, b) => Math.abs(layout.nodes.get(a).cx - here.cx) - Math.abs(layout.nodes.get(b).cx - here.cx));
    return list[0];
  }
  const left = key === "ArrowLeft";
  let best = null;
  for (const [cid, p] of layout.nodes) {
    if (cid === id || Math.abs(p.cy - here.cy) > LAYOUT.rowH * 0.6) continue;
    const dx = p.cx - here.cx;
    if (left ? dx >= 0 : dx <= 0) continue;
    if (!best || Math.abs(dx) < best.d) best = { id: cid, d: Math.abs(dx) };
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
 * Vertical levels. Each concept belongs to a tier (earlier courses at the top), and sits lower
 * within its tier the more of that tier it builds on. Tiers are named, not numbered by semester.
 */
export function levels(index) {
  const tierNames = ["Foundations", "Core ideas", "Applied", "Systems"];
  const tierOf = new Map();
  for (const c of index.byId.values()) tierOf.set(c.id, Math.max(0, Math.min(tierNames.length - 1, (c.sem || 1) <= 2 ? 0 : c.sem - 2)));
  const local = new Map();
  const visit = (id) => {
    if (local.has(id)) return local.get(id);
    local.set(id, 0);
    let d = 0;
    for (const e of index.inn.get(id) || []) {
      if (tierOf.get(e.from) === tierOf.get(id)) d = Math.max(d, visit(e.from) + 1);
    }
    local.set(id, d);
    return d;
  };
  for (const id of index.byId.keys()) visit(id);
  for (const id of index.byId.keys()) {
    const same = (index.inn.get(id) || []).some((e) => tierOf.get(e.from) === tierOf.get(id));
    if (same) continue;
    const outs = (index.out.get(id) || []).filter((e) => tierOf.get(e.to) === tierOf.get(id)).map((e) => local.get(e.to));
    if (outs.length) local.set(id, Math.max(0, Math.min(...outs) - 1));
  }
  const used = tierNames.map((_, t) => [...index.byId.keys()].filter((id) => tierOf.get(id) === t));
  const keep = tierNames.map((_, t) => t).filter((t) => used[t].length);
  const rowsOf = (t) => Math.max(...used[t].map((id) => local.get(id))) + 1;
  const tierTops = [];
  const names = [];
  const remap = new Map(keep.map((t, i) => [t, i]));
  let top = 0;
  keep.forEach((t) => {
    tierTops.push(top);
    names.push(tierNames[t]);
    top += (rowsOf(t) + 0.6) * LAYOUT.rowH;
  });
  const yLevel = new Map();
  for (const id of index.byId.keys()) {
    const ti = remap.get(tierOf.get(id));
    yLevel.set(id, tierTops[ti] / LAYOUT.rowH + local.get(id));
  }
  const tierIdx = new Map([...tierOf].map(([id, t]) => [id, remap.get(t)]));
  // Below the shared trunk every area starts on one line and runs down by its own prerequisite chain.
  const SPLIT_T = 2;
  const lowerIds = [...index.byId.keys()].filter((id) => tierIdx.get(id) >= SPLIT_T);
  if (lowerIds.length && tierTops.length > SPLIT_T) {
    const inLower = new Set(lowerIds);
    const dep = new Map();
    const walk = (id) => {
      if (dep.has(id)) return dep.get(id);
      dep.set(id, 0);
      let d = 0;
      for (const e of index.inn.get(id) || []) {
        if (inLower.has(e.from) && index.byId.get(e.from).lane === index.byId.get(id).lane) d = Math.max(d, walk(e.from) + 1);
      }
      dep.set(id, d);
      return d;
    };
    lowerIds.forEach(walk);
    const base = tierTops[SPLIT_T] / LAYOUT.rowH + 0.7;
    for (const id of lowerIds) yLevel.set(id, base + dep.get(id));
  }
  return { yLevel, tierOf: tierIdx, tierTops: tierTops.map((v) => v), tierNames: names };
}

/**
 * Structured layout, no physics. The top of the board is a shared trunk of full-width stripes
 * (Foundations, Core ideas); inside a stripe, concepts group by area. Below it every area gets
 * its own box. Boxes start on one line and wrap into rows. Inside a group concepts sit in rows by
 * prerequisite depth, ordered to keep links short.
 */
export function layout(index) {
  const L = LAYOUT;
  const ids = [...index.byId.keys()];
  const { yLevel, tierOf, tierTops, tierNames } = levels(index);
  const SPLIT = 2;
  const COL = 132;
  const PITCH = 122;
  const HEAD = 52;
  const BOX_HEAD = 46;
  const BOX_PAD = 26;
  const GAP = 52;
  const laneList = [...index.lanes.values()].sort((a, b) => a.order - b.order);
  const deg = new Map(ids.map((id) => [id, (index.inn.get(id) || []).length + (index.out.get(id) || []).length]));
  const rad = new Map(ids.map((id) => [id, Math.round(15 + Math.min(14, deg.get(id) * 2.4))]));
  const title = (id) => index.byId.get(id).title;
  const localOf = (id) => Math.round(yLevel.get(id) - tierTops[tierOf.get(id)] / L.rowH);

  /** Rows by depth, each row ordered by where its neighbours sit. */
  function rowsFor(members, depthOf, maxCols) {
    const set = new Set(members);
    const rows = [];
    for (const id of members) {
      const d = depthOf(id);
      (rows[d] = rows[d] || []).push(id);
    }
    for (let i = 0; i < rows.length; i += 1) rows[i] = rows[i] || [];
    const ord = new Map();
    const stamp = (r) => r.forEach((id, i) => ord.set(id, i - (r.length - 1) / 2));
    for (const r of rows) {
      r.sort((x, y) => title(x).localeCompare(title(y)));
      stamp(r);
    }
    const mean = (id, edges, pick) => {
      const xs = edges.filter((e) => set.has(pick(e))).map((e) => ord.get(pick(e)));
      return xs.length ? xs.reduce((p, q) => p + q, 0) / xs.length : ord.get(id);
    };
    for (let pass = 0; pass < 4; pass += 1) {
      for (let i = 1; i < rows.length; i += 1) {
        const key = new Map(rows[i].map((id) => [id, mean(id, index.inn.get(id) || [], (e) => e.from)]));
        rows[i].sort((x, y) => key.get(x) - key.get(y) || title(x).localeCompare(title(y)));
        stamp(rows[i]);
      }
      for (let i = rows.length - 2; i >= 0; i -= 1) {
        const key = new Map(rows[i].map((id) => [id, mean(id, index.out.get(id) || [], (e) => e.to)]));
        rows[i].sort((x, y) => key.get(x) - key.get(y) || title(x).localeCompare(title(y)));
        stamp(rows[i]);
      }
    }
    // A wide row wraps onto extra rows so no group gets wider than maxCols.
    const shown = [];
    for (const row of rows) {
      if (!row.length) continue;
      const parts = Math.ceil(row.length / maxCols);
      const per = Math.ceil(row.length / parts);
      for (let i = 0; i < row.length; i += per) shown.push(row.slice(i, i + per));
    }
    return { rows: shown, w: Math.max(1, ...shown.map((r) => r.length)) * COL, h: shown.length * PITCH };
  }

  // ---- trunk groups, one list per stripe
  const trunkTiers = [...new Set(ids.map((id) => tierOf.get(id)).filter((t) => t < SPLIT))].sort((p, q) => p - q);
  const trunk = trunkTiers.map((t) => {
    const groups = laneList
      .map((l) => ({ lane: l.id, members: ids.filter((id) => tierOf.get(id) === t && index.byId.get(id).lane === l.id) }))
      .filter((g) => g.members.length);
    const cols = groups.length <= 2 ? 5 : 2;
    groups.forEach((g) => Object.assign(g, rowsFor(g.members, localOf, cols)));
    const w = groups.reduce((n, g) => n + g.w, 0) + GAP * Math.max(0, groups.length - 1);
    return { t, groups, w, h: Math.max(...groups.map((g) => g.h)) };
  });

  // ---- area boxes
  const lowerIds = ids.filter((id) => tierOf.get(id) >= SPLIT);
  const boxes = laneList
    .map((l) => ({ lane: l, members: lowerIds.filter((id) => index.byId.get(id).lane === l.id) }))
    .filter((b) => b.members.length)
    .map((b) => {
      const depthMap = new Map();
      const set = new Set(b.members);
      const walk = (id) => {
        if (depthMap.has(id)) return depthMap.get(id);
        depthMap.set(id, 0);
        let d = 0;
        for (const e of index.inn.get(id) || []) if (set.has(e.from)) d = Math.max(d, walk(e.from) + 1);
        depthMap.set(id, d);
        return d;
      };
      b.members.forEach(walk);
      const g = rowsFor(b.members, (id) => depthMap.get(id), 3);
      return { ...b, ...g, bw: Math.max(280, g.w + BOX_PAD * 2), bh: BOX_HEAD + g.h + 12 };
    });
  const trunkW = Math.max(0, ...trunk.map((x) => x.w));
  const limit = Math.max(trunkW, 1360);
  const lines = [];
  for (const b of boxes) {
    let line = lines[lines.length - 1];
    const used = line ? line.items.reduce((n, i) => n + i.bw, 0) + GAP * (line.items.length - 1) : 0;
    if (!line || used + GAP + b.bw > limit) {
      line = { items: [] };
      lines.push(line);
    }
    line.items.push(b);
  }
  for (const ln of lines) {
    ln.w = ln.items.reduce((n, i) => n + i.bw, 0) + GAP * (ln.items.length - 1);
    ln.h = Math.max(...ln.items.map((i) => i.bh));
  }
  const totalW = Math.max(trunkW, ...lines.map((l) => l.w), 600);

  // ---- place everything
  const pos = new Map();
  const tiers = [];
  const areas = [];
  const captions = [];
  let y = 0;
  trunk.forEach((tr, i) => {
    const top = y;
    let x = (totalW - tr.w) / 2;
    for (const g of tr.groups) {
      g.rows.forEach((row, ri) =>
        row.forEach((id, k) => pos.set(id, { cx: x + g.w / 2 + (k - (row.length - 1) / 2) * COL, cy: top + HEAD + 36 + ri * PITCH + 30 })),
      );
      captions.push({ lane: g.lane, label: laneList.find((l) => l.id === g.lane).label, count: g.members.length, x: x, y: top + HEAD - 6, w: g.w });
      x += g.w + GAP;
    }
    const h = HEAD + 14 + tr.h + 10 + 22;
    tiers.push({ id: i, label: tierNames[tr.t], y: Math.round(top), h: Math.round(h) });
    y += h;
  });
  if (lines.length) {
    const top = y;
    let ly = top + HEAD;
    for (const ln of lines) {
      let x = (totalW - ln.w) / 2;
      for (const b of ln.items) {
        b.rows.forEach((row, ri) =>
          row.forEach((id, k) => pos.set(id, { cx: x + b.bw / 2 + (k - (row.length - 1) / 2) * COL, cy: ly + BOX_HEAD + ri * PITCH + 30 })),
        );
        areas.push({ lane: b.lane.id, label: b.lane.label, count: b.members.length, x: Math.round(x), y: Math.round(ly), w: Math.round(b.bw), h: Math.round(ln.h) });
        x += b.bw + GAP;
      }
      ly += ln.h + 40;
    }
    tiers.push({ id: trunk.length, label: "Applied and systems, by area", y: Math.round(top), h: Math.round(ly - top) });
    y = ly;
  }
  const nodes = new Map();
  const dx = L.pad;
  for (const id of ids) {
    const p = pos.get(id);
    const r = rad.get(id);
    const cx = Math.round(p.cx + dx);
    const cy = Math.round(p.cy + L.pad);
    nodes.set(id, {
      x: cx - L.nodeW / 2,
      y: cy - r,
      w: L.nodeW,
      h: 2 * r + L.label,
      r,
      cx,
      cy,
      depth: yLevel.get(id),
      tier: tierOf.get(id),
      lane: index.byId.get(id).lane,
      degree: deg.get(id),
    });
  }
  const shift = (o) => ({ ...o, x: o.x + dx, y: o.y + L.pad });
  return {
    nodes,
    tiers: tiers.map((t) => ({ ...t, y: t.y + L.pad - (t.id === 0 ? L.pad : 0), h: t.h + (t.id === 0 ? L.pad : 0) })),
    areas: areas.map(shift),
    captions: captions.map((c) => ({ ...shift(c), x: Math.round(c.x + dx), y: Math.round(c.y + L.pad) })),
    bands: [],
    width: Math.round(totalW + L.pad * 2),
    height: Math.round(y + L.pad * 2),
    maxDepth: Math.max(0, ...yLevel.values()),
  };
}
export function openConcepts(index, solid) {
  const open = new Set();
  for (const id of index.byId.keys()) {
    if (solid.has(id)) continue;
    const needs = (index.inn.get(id) || []).filter((e) => e.kind === "needs");
    if (needs.every((e) => solid.has(e.from))) open.add(id);
  }
  return open;
}
