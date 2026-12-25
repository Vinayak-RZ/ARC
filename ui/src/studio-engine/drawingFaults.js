/** Test helper: reads the lines of a rendered drawing and says where they are not the circuit. */

const NEAR = 0.6;
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < NEAR;

/** Lines of an SVG path as [[x, y], [x, y]] pieces. Half-circle arcs are followed, other curves are cut short. */
function pieces(d) {
  const out = [];
  let at = [0, 0];
  let start = at;
  const go = (to) => {
    out.push([at, to]);
    at = to;
  };
  for (const [, c, rest] of d.matchAll(/([MLHVACZ])([^MLHVACZ]*)/g)) {
    const n = (rest.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
    if (c === "M") {
      at = [n[0], n[1]];
      start = at;
      for (let i = 2; i < n.length; i += 2) go([n[i], n[i + 1]]);
    } else if (c === "L") for (let i = 0; i < n.length; i += 2) go([n[i], n[i + 1]]);
    else if (c === "H") n.forEach((x) => go([x, at[1]]));
    else if (c === "V") n.forEach((y) => go([at[0], y]));
    else if (c === "Z") go(start);
    else if (c === "C") for (let i = 0; i < n.length; i += 6) go([n[i + 4], n[i + 5]]);
    else {
      for (let i = 0; i < n.length; i += 7) {
        const [from, to, turn] = [at, [n[i + 5], n[i + 6]], n[i + 4] ? 1 : -1];
        const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        const [ax, ay] = [from[0] - mx, from[1] - my];
        for (let k = 1; k <= 8; k += 1) {
          const t = (turn * Math.PI * k) / 8;
          go([mx + ax * Math.cos(t) - ay * Math.sin(t), my + ax * Math.sin(t) + ay * Math.cos(t)]);
        }
      }
    }
  }
  return out;
}

function read(markup) {
  const wires = [];
  const parts = [];
  const dots = [];
  const stack = [];
  for (const [, close, tag, attrs] of markup.matchAll(/<(\/?)(\w+)([^>]*?)(\/?)>/g)) {
    if (tag === "defs" || tag === "marker") {
      stack.hidden = !close && tag === "defs" ? true : close && tag === "defs" ? false : stack.hidden;
      continue;
    }
    if (stack.hidden) continue;
    const attr = (k) => attrs.match(new RegExp(` ${k}="([^"]*)"`))?.[1];
    if (tag === "g") {
      if (close) stack.pop();
      else {
        const t = attr("transform") || "";
        const move = t.match(/translate\(([-\d.]+) ([-\d.]+)\)/);
        const turn = t.match(/rotate\(([-\d.]+)\)/);
        if (move && !stack.length) parts.push({ lines: [], rings: [] });
        stack.push({ wires: attr("class") === "se-wires", move: move ? [Number(move[1]), Number(move[2])] : [0, 0], turn: turn ? (Number(turn[1]) * Math.PI) / 180 : 0 });
      }
      continue;
    }
    const place = ([x, y]) =>
      stack.reduceRight(([px, py], g) => [px * Math.cos(g.turn) - py * Math.sin(g.turn) + g.move[0], px * Math.sin(g.turn) + py * Math.cos(g.turn) + g.move[1]], [x, y]);
    const inWires = stack[0]?.wires;
    if (tag === "path" && attr("d")) {
      const lines = pieces(attr("d")).map((p) => p.map(place));
      if (inWires) wires.push(lines);
      else if (parts.length) parts[parts.length - 1].lines.push(...lines);
    } else if (tag === "circle" && !close) {
      const at = place([Number(attr("cx") || 0), Number(attr("cy") || 0)]);
      if (inWires) dots.push(at);
      else if (stack.length && parts.length) parts[parts.length - 1].rings.push({ at, r: Number(attr("r")) });
    }
  }
  return { wires, parts, dots };
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function onLine(p, [a, b]) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (long < NEAR) return same(p, a);
  const along = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long;
  return Math.abs(cross(a, b, p)) / long < NEAR && along > -NEAR && along < long + NEAR;
}

/** "over" for a plain crossing, a point for a touch, "along" for a shared stretch, or null. */
function meet(s, t) {
  const touch = [...s.filter((p) => onLine(p, t)), ...t.filter((p) => onLine(p, s))];
  if (touch.some((p) => !same(p, touch[0]))) return "along";
  if (touch.length) return touch[0];
  return cross(s[0], s[1], t[0]) * cross(s[0], s[1], t[1]) < 0 && cross(t[0], t[1], s[0]) * cross(t[0], t[1], s[1]) < 0 ? "over" : null;
}

export function pictureFaults(panel, markup, { pinPosition, terminals, spare = {} }) {
  const faults = new Set();
  const { wires, parts, dots } = read(markup);
  const byId = Object.fromEntries(panel.components.map((c, i) => [c.id, { ...c, drawn: parts[i] }]));
  const parent = {};
  const find = (a) => (parent[a] === undefined || parent[a] === a ? a : find(parent[a]));
  const join = (a, b) => (parent[find(a)] = find(b));
  for (const c of panel.components) if (c.type === "bus") for (const p of terminals.bus) join(`${c.id}.${p}`, `${c.id}.w`);
  for (const w of panel.wires) join(w.from, w.to);
  const wired = new Set(panel.wires.flatMap((w) => [w.from, w.to]));

  const pins = [];
  for (const c of panel.components) {
    for (const pin of terminals[c.type]) {
      const name = `${c.id}.${pin}`;
      const { x, y } = pinPosition(c, pin);
      pins.push({ name, id: c.id, at: [x, y], net: find(name) });
      if (!wired.has(name)) {
        if (!spare[c.type]?.includes(pin)) faults.add(`${name} is not connected`);
        continue;
      }
      if (["junction", "signal"].includes(c.type)) continue;
      const { lines, rings } = byId[c.id].drawn;
      if (!lines.some((l) => onLine([x, y], l)) && !rings.some((r) => Math.hypot(r.at[0] - x, r.at[1] - y) < r.r + NEAR)) faults.add(`${name}: the symbol does not reach its terminal`);
    }
  }

  if (wires.length !== panel.wires.length) faults.add(`${wires.length} of ${panel.wires.length} wires are drawn`);
  const drawn = wires.map((lines, i) => ({ lines, net: find(panel.wires[i].from), ...panel.wires[i] }));
  for (const w of drawn) {
    const ends = w.lines.length ? [w.lines[0][0], w.lines[w.lines.length - 1][1]] : [];
    [w.from, w.to].forEach((name, k) => {
      const pin = pins.find((p) => p.name === name);
      if (!pin) faults.add(`${name}: there is no such terminal`);
      else if (ends.length && !same(ends[k], pin.at)) faults.add(`the wire to ${name} stops short of it`);
    });
    for (const line of w.lines) {
      for (const pin of pins) if (pin.net !== w.net && onLine(pin.at, line)) faults.add(`the wire ${w.from} to ${w.to} touches ${pin.name}`);
      for (const c of Object.values(byId)) {
        for (const stroke of c.drawn.lines) {
          const at = meet(line, stroke);
          const atPin = Array.isArray(at) && pins.some((p) => p.id === c.id && p.net === w.net && same(p.at, at));
          if (at && !atPin) faults.add(`the wire ${w.from} to ${w.to} runs through ${c.id}`);
        }
      }
    }
  }
  drawn.forEach((a, i) => {
    for (const b of drawn.slice(i + 1)) {
      if (a.net === b.net) continue;
      for (const s of a.lines) {
        for (const t of b.lines) {
          const at = meet(s, t);
          if (at && at !== "over") faults.add(`${a.from} to ${a.to} is shorted to ${b.from} to ${b.to}`);
          if (at === "over" && dots.some((d) => onLine(d, s) && onLine(d, t))) faults.add(`a dot joins ${a.from} and ${b.from}`);
        }
      }
    }
  });
  return [...faults];
}
