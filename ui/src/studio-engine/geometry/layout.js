/** Everything a drawing shows, placed: symbols, wires, dots and words. Pure JS, no DOM. */
import { GRID, pinPosition, shapeOf } from "./shapes.js";
import { bodyRect, routeWires } from "./route.js";

const SIZE = 13;
const MARGIN = 14;

export const textWidth = (text, size = SIZE) => text.length * size * 0.56;

/** "R1 = 100 Ω" for a given value, "Rx = ?" for what the problem asks. */
export function labelOf({ label = "", value, unknown }) {
  if (unknown) return `${label} = ?`;
  return value ? (label ? `${label} = ${value}` : value) : label;
}

const hits = ([a0, b0, a1, b1], [c0, d0, c1, d1]) => a0 < c1 && c0 < a1 && b0 < d1 && d0 < b1;

function spots(part, lines) {
  const [x0, y0, x1, y1] = bodyRect(part).map((v) => v * GRID);
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const w = Math.max(...lines.map((l) => textWidth(l)));
  const h = lines.length * 16;
  const at = {
    right: { x: x1 + 8, y: cy, anchor: "start", rect: [x1 + 8, cy - h / 2, x1 + 8 + w, cy + h / 2] },
    left: { x: x0 - 8, y: cy, anchor: "end", rect: [x0 - 8 - w, cy - h / 2, x0 - 8, cy + h / 2] },
    above: { x: cx, y: y0 - 5 - h / 2, anchor: "middle", rect: [cx - w / 2, y0 - 5 - h, cx + w / 2, y0 - 5] },
    below: { x: cx, y: y1 + 5 + h / 2, anchor: "middle", rect: [cx - w / 2, y1 + 5, cx + w / 2, y1 + 5 + h] },
  };
  if (part.side) return [at[part.side]];
  const upright = y1 - y0 > x1 - x0 || ["terminal", "signal"].includes(part.type);
  return upright ? [at.right, at.left, at.above, at.below] : [at.above, at.below, at.right, at.left];
}

export function layoutDrawing(panel) {
  const parts = panel.components || [];
  const wires = panel.wires || [];
  const { routes, dots, nets } = routeWires(parts, wires);

  const taken = parts.map(bodyRect).map((r) => r.map((v) => v * GRID));
  const lead = (a, b) => [Math.min(a.x, b.x) - 2, Math.min(a.y, b.y) - 2, Math.max(a.x, b.x) + 2, Math.max(a.y, b.y) + 2];
  for (const r of routes) for (let n = 1; n < (r || []).length; n += 1) taken.push(lead(r[n - 1], r[n]));
  for (const c of parts) {
    const middle = { x: c.at[0] * GRID, y: c.at[1] * GRID };
    if (["scr", "resistor", "diode", "switch", "capacitor", "inductor", "impedance", "meter", "vsource", "isource", "acsource", "breaker", "ct", "vt", "gen", "load"].includes(c.type)) {
      for (const pin of Object.keys(shapeOf(c).pins)) taken.push(lead(middle, pinPosition(c, pin)));
    }
  }
  const labels = [];
  for (const c of parts) {
    const text = c.type === "block" ? "" : labelOf(c);
    if (!text) continue;
    const lines = text.split("\n");
    const options = spots(c, lines).map((s) => ({ ...s, bad: taken.filter((r) => hits(s.rect, r)).length }));
    const spot = options.reduce((a, b) => (b.bad < a.bad ? b : a));
    taken.push(spot.rect);
    lines.forEach((line, n) => {
      const y = spot.y + (n - (lines.length - 1) / 2) * 16;
      labels.push({ id: c.id, text: line, x: spot.x, y, anchor: spot.anchor, asked: Boolean(c.unknown), rect: spot.rect });
    });
  }

  const xs = [...taken.flatMap((r) => [r[0], r[2]])];
  const ys = [...taken.flatMap((r) => [r[1], r[3]])];
  const [x0, y0] = [Math.min(0, ...xs) - MARGIN, Math.min(...ys, 0) - MARGIN];
  return {
    parts,
    nets,
    dots,
    labels,
    wires: wires.map((w, n) => ({ ...w, points: routes[n] })),
    box: { x: x0, y: y0, w: Math.max(...xs, 80) + MARGIN - x0, h: Math.max(...ys, 40) + MARGIN - y0 },
  };
}
