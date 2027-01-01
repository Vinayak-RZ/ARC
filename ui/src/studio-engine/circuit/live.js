/**
 * What is happening in every wire and part, read from the simulator's own answer. Nothing here solves a
 * circuit: node voltages and branch currents come from the reply of /api/circuit-sandbox/simulate, and a
 * current it does not list follows from the others by Kirchhoff's current law. What does not follow stays null.
 */

const at0 = (n) => new Float64Array(n);

/** One trace read at the times of another. Both run forward in time. */
function onto(times, rows) {
  const out = at0(times.length);
  let k = 0;
  for (let j = 0; j < times.length; j += 1) {
    while (k < rows.length - 2 && rows[k + 1][0] < times[j]) k += 1;
    const [t0, y0] = rows[k];
    const [t1, y1] = rows[Math.min(k + 1, rows.length - 1)];
    const u = t1 > t0 ? Math.min(1, Math.max(0, (times[j] - t0) / (t1 - t0))) : 0;
    out[j] = y0 + (y1 - y0) * u;
  }
  return out;
}

/** The netlist line of each part, in drawing order: { name, n1, n2, value }. Null when it is another circuit's. */
function partLines(cir, parts) {
  const lines = String(cir || "").split("\n").map((l) => l.trim()).filter((l) => l && !/^[*.]/.test(l));
  if (lines.length !== parts.length) return null;
  return lines.map((line) => {
    const [name, n1, n2, value] = line.split(/\s+/);
    return { name: name.toLowerCase(), n1: Number(n1), n2: Number(n2), value: Number(value) };
  });
}

/** Ports joined by wires, as a map from corner to the wires that leave it. Every ground is the same corner. */
function wiring(graph) {
  const kind = Object.fromEntries(graph.nodes.map((n) => [n.id, n.type]));
  const corner = (port) => {
    const id = port.split(".")[0];
    return kind[id] === "ground" ? "earth" : kind[id] === "junction" ? id : port;
  };
  const wires = graph.edges.map((e) => ({ id: e.id, a: corner(e.from), b: corner(e.to) }));
  const from = new Map();
  for (const w of wires) for (const end of [w.a, w.b]) from.set(end, [...(from.get(end) || []), w]);
  /** Every corner reached from `start` without using one wire. */
  const side = (start, without) => {
    const seen = new Set([start]);
    const todo = [start];
    while (todo.length) {
      for (const w of from.get(todo.pop()) || []) {
        if (w === without) continue;
        for (const end of [w.a, w.b]) if (!seen.has(end)) { seen.add(end); todo.push(end); }
      }
    }
    return seen;
  };
  return { wires, side };
}

const sum = (n, terms) => {
  const out = at0(n);
  for (const [sign, y] of terms) for (let j = 0; j < n; j += 1) out[j] += sign * y[j];
  return out;
};

/** The charge that has passed by each moment, which is how far the dots have moved. */
function charge(times, i) {
  const q = at0(times.length);
  for (let j = 1; j < q.length; j += 1) q[j] = q[j - 1] + ((i[j] + i[j - 1]) / 2) * (times[j] - times[j - 1]);
  return q;
}

/**
 * { times, nets, parts, wires, iFull, vFull, pFull, settled, end, steady } for the circuit in `graph`, or null when the
 * reply does not hold its voltages and currents. Times are in milliseconds.
 * A part's `v` is from its first end to its second, and its `i` flows that way through it.
 */
export function readAnswer(reply, graph) {
  const vectors = reply?.sim?.vectors;
  const drawn = (graph?.nodes || []).filter((n) => n.type !== "ground" && n.type !== "junction");
  const lines = vectors && partLines(reply.cir, drawn);
  const times = lines && Object.values(vectors)[0]?.map(([t]) => t);
  if (!times || times.length < 2) return null;
  const n = times.length;
  const read = (name) => (vectors[name]?.length > 1 ? onto(times, vectors[name]) : null);

  const nets = { 0: at0(n) };
  const parts = {};
  drawn.forEach((node, k) => {
    const line = lines[k];
    for (const net of [line.n1, line.n2]) if (Number.isFinite(net) && !nets[net]) nets[net] = read(`v(${net})`);
    const [a, b] = [nets[line.n1], nets[line.n2]];
    const v = a && b ? sum(n, [[1, a], [-1, b]]) : null;
    let i = null;
    if (["source_v", "inductor", "vcvs", "opamp"].includes(node.type)) i = read(`${line.name}#branch`);
    else if (node.type === "source_i") i = Float64Array.from(times, (t) => (t > 0 ? Number(node.value) : 0));
    else if (node.type === "mutual") i = at0(n);
    else if (v && (node.type === "resistor" || (node.type === "switch" && line.value > 1))) i = v.map((x) => x / line.value);
    parts[node.id] = { type: node.type, n1: line.n1, n2: line.n2, v, i, value: line.value };
  });

  // Kirchhoff: where all currents but one are known, the last one follows.
  const settleKnown = () => {
    for (let found = true; found; ) {
      found = false;
      for (const net of Object.keys(nets).map(Number)) {
        const here = Object.values(parts).filter((p) => (p.n1 === net) !== (p.n2 === net));
        const open = here.filter((p) => !p.i);
        if (open.length !== 1) continue;
        const [p] = open;
        const sign = p.n1 === net ? -1 : 1;
        p.i = sum(n, here.filter((q) => q !== p).map((q) => [sign * (q.n1 === net ? 1 : -1), q.i]));
        found = true;
      }
    }
  };
  settleKnown();
  for (const p of Object.values(parts)) {
    if (p.i || p.type !== "capacitor" || !p.v) continue;
    p.i = at0(n); // two in parallel: each takes C dv/dt
    for (let j = 1; j < n; j += 1) p.i[j] = times[j] > times[j - 1] ? (p.value * (p.v[j] - p.v[j - 1]) * 1000) / (times[j] - times[j - 1]) : 0;
    settleKnown();
  }

  const { wires: links, side } = wiring(graph);
  const netOf = {};
  for (const [id, p] of Object.entries(parts)) { netOf[`${id}.n1`] = p.n1; netOf[`${id}.n2`] = p.n2; }
  /** The current that parts push into these corners, or null when it does not follow. */
  const pushed = (corners) => {
    if (corners.has("earth")) return null;
    const terms = [];
    for (const [id, p] of Object.entries(parts)) {
      for (const [pin, sign] of [["n1", -1], ["n2", 1]]) {
        if (!corners.has(`${id}.${pin}`)) continue;
        if (!p.i) return null;
        terms.push([sign, p.i]);
      }
    }
    return sum(n, terms);
  };
  const wires = {};
  for (const w of links) {
    const a = side(w.a, w);
    const loop = a.has(w.b);
    const b = loop ? null : side(w.b, w);
    const out = loop ? null : pushed(a);
    const back = loop || out ? null : pushed(b);
    const i = out || (back && back.map((x) => -x));
    const joined = side(w.a);
    const net = joined.has("earth") ? 0 : [...joined].map((c) => netOf[c]).find((x) => x !== undefined);
    wires[w.id] = { net, i, q: i && charge(times, i), loop };
  }
  for (const p of Object.values(parts)) p.q = p.i && charge(times, p.i);

  // The size that counts as full: what is reached for at least a twentieth of the run, so a spike does not hide the rest.
  const span = times[n - 1];
  const often = (y) => {
    const rows = Array.from({ length: n - 1 }, (_, j) => [Math.abs(y[j + 1]), times[j + 1] - times[j]]).sort((p, q) => q[0] - p[0]);
    let held = 0;
    for (const [size, dt] of rows) { held += dt; if (held >= span / 20) return size; }
    return 0;
  };
  const moving = [...Object.values(wires), ...Object.values(parts)].map((x) => x.i).filter(Boolean);
  const iFull = Math.max(0, ...moving.map(often));
  const vFull = Math.max(0, ...Object.values(nets).filter(Boolean).map(often));
  const pFull = Math.max(0, ...Object.values(parts).filter((p) => p.type === "resistor" && p.i && p.v).map((p) => often(p.i.map((x, j) => x * p.v[j]))));

  // Where the last thing that was still changing came within 1% of where it ends.
  const curves = [...Object.values(nets).filter(Boolean).map((y) => [y, vFull]), ...moving.map((y) => [y, iFull])];
  let last = 0;
  for (const [y, full] of curves) {
    for (let j = n - 1; j > last; j -= 1) if (Math.abs(y[j] - y[n - 1]) > full * 0.01) { last = j; break; }
  }
  const settled = times[last] < span * 0.9;
  return {
    times, nets, parts, wires, iFull, vFull, pFull, settled,
    end: settled ? Math.min(span, Math.max(span / 10, times[last] * 1.3)) : span,
    // It carries on by itself when it has settled and something still flows.
    steady: settled && moving.some((y) => Math.abs(y[n - 1]) > iFull * 0.02) && iFull > 1e-12,
  };
}

/** A curve at a time in milliseconds. */
export function valueAt(answer, y, t) {
  const { times } = answer;
  let lo = 0, hi = times.length - 1;
  if (t >= times[hi]) return y[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid; else hi = mid;
  }
  const dt = times[hi] - times[lo];
  return y[lo] + (dt > 0 ? ((y[hi] - y[lo]) * (t - times[lo])) / dt : 0);
}

const PLAY_S = 5; // one run takes this long on screen
const DOTS = 70; // how far a dot goes in a second at full current, in drawing units
export const GAP = 14; // from one dot to the next
export const LAMP_W = 1; // a lamp is fully lit at this power

/** How much slower than life a run is shown. */
export const slowed = (answer) => (PLAY_S * 1000) / answer.end;

/** The time shown after `seconds` more on screen. A run that ends with nothing moving rests, then starts again. */
export function later(answer, t, seconds) {
  const next = t + (seconds * answer.end) / PLAY_S;
  return !answer.steady && next > answer.end * 1.25 ? 0 : next;
}

/** Where the time on screen falls in the run. Past its end a run holds still, or carries on as it was. */
export const within = (answer, t) => Math.min(t, answer.end);

/** How far the dots on a wire or part have come, or null when next to nothing flows there now. */
export function travelled(answer, { i, q } = {}, t) {
  if (!i || !answer.iFull) return null;
  const now = within(answer, t);
  const flow = valueAt(answer, i, now);
  if (Math.abs(flow) < answer.iFull * 0.01) return null;
  const moved = valueAt(answer, q, now) + (answer.steady ? flow * (t - now) : 0);
  return (moved * DOTS * PLAY_S) / (answer.iFull * answer.end);
}

/** How a voltage swings about its resting value: { hz, peak }, or null when it does not swing four times. */
export function ringing(answer, y) {
  const { times } = answer;
  const n = times.length;
  const from = times[n - 1] * 0.9;
  let rest = 0, held = 0;
  for (let j = 1; j < n; j += 1) if (times[j] >= from) { const dt = times[j] - times[j - 1]; rest += y[j] * dt; held += dt; }
  rest /= held || 1;
  const peak = y.reduce((m, v) => Math.max(m, v), -Infinity);
  if (peak - rest < Math.abs(rest) * 0.02) return null;
  const noise = (peak - rest) * 0.01;
  const crossings = [];
  let out = 0; // which side it last clearly was on
  for (let j = 1; j < n; j += 1) {
    const d = y[j] - rest;
    if (Math.abs(d) < noise) continue;
    const s = Math.sign(d);
    if (out && s !== out) {
      let k = j;
      while (k > 1 && Math.sign(y[k - 1] - rest) === s) k -= 1;
      const [p, q] = [y[k - 1] - rest, y[k] - rest];
      crossings.push(times[k - 1] + ((times[k] - times[k - 1]) * p) / (p - q || 1));
    }
    out = s;
  }
  if (crossings.length < 4) return null;
  return { hz: (500 * (crossings.length - 1)) / (crossings.at(-1) - crossings[0]), peak };
}

/**
 * The textbook peak of a series RLC step, as a second way to the simulated one: { formula, agrees }.
 * Null for any other circuit, which has no second method here.
 */
export function secondWay(reply) {
  const zeta = Number(reply?.measurements?.zeta ?? NaN);
  const step = Number(reply?.problem?.v_step ?? NaN);
  const peak = Number(reply?.measurements?.vc_peak_v ?? NaN);
  if (![zeta, step, peak].every(Number.isFinite) || zeta >= 1) return null;
  const formula = step * (1 + Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)));
  return { formula, agrees: Math.abs(peak / formula - 1) < 0.01 };
}

/** The route's reason in a student's words. */
export function plainReason(message, graph) {
  const name = (id) => graph?.nodes?.find((n) => n.id === id)?.refdes || id;
  const text = String(message || "").split("; ")[0];
  const loose = /^dangling port (\S+)\.n\d/.exec(text) || /^(\S+)\.n1 unconnected/.exec(text);
  if (loose) return `${name(loose[1])} has a loose end. Wire it up.`;
  if (/^junction /.test(text)) return "A joining dot has fewer than two wires.";
  if (/missing ground/i.test(text)) return "There is no ground. Add one, so that voltages have a zero.";
  return text.replace(/([^.])$/, "$1.");
}
