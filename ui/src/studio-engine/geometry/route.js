/**
 * Wires for a drawing. Pure JS, no DOM.
 *
 * A wire is a path on a half-unit lattice that never enters a symbol, never touches a terminal of
 * another net, and never runs along or ends on another net's wire. It may cross one, straight over,
 * and that costs extra. So a drawing cannot show a connection the circuit does not have.
 */
import { GRID, pinOut, pinPosition, shapeOf, rotate } from "./shapes.js";

const HALF = GRID / 2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const COST = { step: 2, shared: 1, bend: 3, cross: 8, near: 3, turned: 1 };
const key = (i, j) => `${i},${j}`;

export function endpoint(ep) {
  const dot = ep.lastIndexOf(".");
  return { id: ep.slice(0, dot), pin: ep.slice(dot + 1) };
}

/** Net name for every "part.pin" the wires join. */
export function netsOf(components, wires) {
  const parent = {};
  const find = (a) => {
    parent[a] ??= a;
    return parent[a] === a ? a : (parent[a] = find(parent[a]));
  };
  const join = (a, b) => (parent[find(a)] = find(b));
  for (const c of components) {
    const names = Object.keys(shapeOf(c).pins).map((p) => `${c.id}.${p}`);
    names.forEach(find);
    if (shapeOf(c).common) names.forEach((n) => join(n, names[0]));
  }
  for (const w of wires) join(w.from, w.to);
  return Object.fromEntries(Object.keys(parent).map((k) => [k, find(k)]));
}

export function bodyRect(part) {
  const [x0, y0, x1, y1] = shapeOf(part).body;
  const [a, b] = [rotate([x0, y0], part.rot), rotate([x1, y1], part.rot)];
  const [cx, cy] = part.at;
  return [cx + Math.min(a[0], b[0]), cy + Math.min(a[1], b[1]), cx + Math.max(a[0], b[0]), cy + Math.max(a[1], b[1])];
}

function lattice(components, nets) {
  const blocked = new Set();
  const near = new Set();
  const pins = new Map();
  const seen = [];
  for (const c of components) {
    const [x0, y0, x1, y1] = bodyRect(c).map((v) => v * 2);
    for (let i = Math.floor(x0) - 1; i <= Math.ceil(x1) + 1; i += 1) {
      for (let j = Math.floor(y0) - 1; j <= Math.ceil(y1) + 1; j += 1) {
        const inside = i >= x0 && i <= x1 && j >= y0 && j <= y1;
        if (inside) blocked.add(key(i, j));
        else if (i > x0 - 1 && i < x1 + 1 && j > y0 - 1 && j < y1 + 1) near.add(key(i, j));
      }
    }
    for (const pin of Object.keys(shapeOf(c).pins)) {
      const { x, y } = pinPosition(c, pin);
      const at = [Math.round(x / HALF), Math.round(y / HALF)];
      seen.push(at);
      pins.set(key(...at), nets[`${c.id}.${pin}`]);
    }
  }
  pins.forEach((_, k) => blocked.delete(k));
  const xs = seen.map((p) => p[0]);
  const ys = seen.map((p) => p[1]);
  return { blocked, near, pins, box: [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4] };
}

/** Cheapest path (Dijkstra; costs are small whole numbers, so a list per cost serves as the queue). */
function search(from, to, net, grid, used) {
  const best = new Map();
  const queue = [];
  const push = (cost, i, j, d, back) => {
    const k = `${i},${j},${d}`;
    if (cost >= (best.get(k)?.cost ?? Infinity)) return;
    const state = { cost, i, j, d, back };
    best.set(k, state);
    (queue[cost] ??= []).push(state);
  };
  push(0, from.i, from.j, -1, null);
  for (let cost = 0; cost < queue.length; cost += 1) {
    for (const at of queue[cost] || []) {
      if (best.get(`${at.i},${at.j},${at.d}`) !== at) continue;
      if (at.i === to.i && at.j === to.j && at.d >= 0) {
        const path = [];
        for (let s = at; s; s = s.back) path.unshift([s.i, s.j]);
        return path;
      }
      const other = used.get(key(at.i, at.j));
      const crossing = other && other.net !== net;
      for (let d = 0; d < 4; d += 1) {
        if (at.d >= 0 && (d === (at.d + 2) % 4 || (crossing && d !== at.d))) continue;
        const [i, j] = [at.i + DIRS[d][0], at.j + DIRS[d][1]];
        const k = key(i, j);
        const goal = i === to.i && j === to.j;
        if (i < grid.box[0] || j < grid.box[1] || i > grid.box[2] || j > grid.box[3]) continue;
        if (grid.blocked.has(k) || (grid.pins.has(k) && grid.pins.get(k) !== net)) continue;
        const there = used.get(k);
        const again = used.has(`${net}|${key(at.i, at.j)}|${k}`);
        let add = again ? COST.shared : COST.step;
        if (there && there.net !== net && !again) {
          if (there.node || (d % 2 ? there.v : there.h)) continue;
          add += COST.cross;
        }
        if (grid.near.has(k) && !goal) add += COST.near;
        if (at.d < 0) add += DIRS[d][0] === from.out[0] && DIRS[d][1] === from.out[1] ? 0 : COST.turned;
        else if (d !== at.d) add += COST.bend;
        if (goal && (DIRS[d][0] !== -to.out[0] || DIRS[d][1] !== -to.out[1])) add += COST.turned;
        push(at.cost + add, i, j, d, at);
      }
    }
  }
  return null;
}

function claim(path, net, used) {
  path.forEach(([i, j], n) => {
    const k = key(i, j);
    const mark = used.get(k)?.net === net ? used.get(k) : { net, h: false, v: false, node: false };
    if (n === 0 || n === path.length - 1) mark.node = true;
    for (const near of [path[n - 1], path[n + 1]]) {
      if (!near) continue;
      mark[near[1] === j ? "h" : "v"] = true;
      used.set(`${net}|${k}|${key(...near)}`, true);
    }
    if (mark.h && mark.v) mark.node = true;
    // A straight crossing keeps the first wire's claim; the second is recorded as a node so nothing joins there.
    const other = used.get(k);
    if (other && other.net !== net) other.node = true;
    else used.set(k, mark);
  });
}

const corners = (path) =>
  path.filter((p, n) => {
    const [a, b] = [path[n - 1], path[n + 1]];
    return !a || !b || (a[0] !== b[0] && a[1] !== b[1]);
  });

/** Points in pixels for every wire, in the order given. A wire that cannot be drawn is null. */
export function routeWires(components, wires) {
  const nets = netsOf(components, wires);
  const byId = Object.fromEntries(components.map((c) => [c.id, c]));
  const grid = lattice(components, nets);
  const used = new Map();
  const end = (ep) => {
    const { id, pin } = endpoint(ep);
    const at = byId[id] && pinPosition(byId[id], pin);
    return at && { i: Math.round(at.x / HALF), j: Math.round(at.y / HALF), out: pinOut(byId[id], pin) };
  };
  const routes = wires.map((w) => {
    const [a, b] = [end(w.from), end(w.to)];
    if (!a || !b) return null;
    if (a.i === b.i && a.j === b.j) return [[a.i, a.j]];
    const path = search(a, b, nets[w.from], grid, used);
    if (path) claim(path, nets[w.from], used);
    return path && corners(path);
  });
  return { nets, routes: routes.map((r) => r && r.map(([i, j]) => ({ x: i * HALF, y: j * HALF }))), dots: dots(components, nets, used) };
}

/** A dot where three or more lines of one net meet. */
function dots(components, nets, used) {
  const ways = new Map();
  const add = (at, net, way) => {
    const k = `${net}|${at}`;
    ways.set(k, (ways.get(k) || new Set()).add(way));
  };
  for (const k of used.keys()) {
    const [net, at, to] = k.split("|");
    if (to) add(at, net, to);
  }
  for (const c of components) {
    if (["bus", "junction", "terminal", "signal"].includes(c.type)) continue;
    for (const pin of Object.keys(shapeOf(c).pins)) {
      const { x, y } = pinPosition(c, pin);
      add(key(Math.round(x / HALF), Math.round(y / HALF)), nets[`${c.id}.${pin}`], `${c.id}.${pin}`);
    }
  }
  const bars = new Set(components.filter((c) => c.type === "bus").flatMap((c) => [0, -0.5, 0.5].map((dy) => key(c.at[0] * 2, (c.at[1] + dy) * 2))));
  return [...ways]
    .filter(([k, set]) => set.size > 2 && !bars.has(k.split("|")[1]))
    .map(([k]) => {
      const [i, j] = k.split("|")[1].split(",").map(Number);
      return { x: i * HALF, y: j * HALF };
    });
}
