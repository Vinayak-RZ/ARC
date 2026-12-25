/**
 * Every symbol of a drawing, in one table: where its terminals are, and the lines that draw it.
 *
 * Terminals and `body` are in grid units, lines in pixels at GRID pixels per unit, both before the
 * part is turned. Each terminal must be the end of a drawn line (or lie on the outline), because a
 * wire stops exactly there. `drawings.test.js` checks that for every drawing Arc can make.
 */
export const GRID = 40;

const LEADS = "M -40 0 H -20 M 20 0 H 40";
const TWO = { a: [-1, 0], b: [1, 0] };
const UPRIGHT = { p: [0, -1], n: [0, 1] };
const circle = (r, x = 0, y = 0) => `M ${x - r} ${y} A ${r} ${r} 0 1 0 ${x + r} ${y} A ${r} ${r} 0 1 0 ${x - r} ${y}`;
const ROUND = [circle(16), "M 0 -40 V -16 M 0 16 V 40"];
const VALVE = { strokes: ["M -40 0 H -8 M 8 0 H 40 M 8 -10 V 10"], fills: ["M -8 -10 L 8 0 L -8 10 Z"] };
const coil = (x, bulge) => `M ${x} -40 V -20 ${[-10, 0, 10, 20].map((y) => `A 5 5 0 0 ${bulge} ${x} ${y}`).join(" ")} V 40`;

const TABLE = {
  resistor: { pins: TWO, body: [-0.5, -0.2, 0.5, 0.2], strokes: ["M -40 0 H -21 L -17.5 -8 L -10.5 8 L -3.5 -8 L 3.5 8 L 10.5 -8 L 17.5 8 L 21 0 H 40"] },
  inductor: { pins: TWO, body: [-0.5, -0.2, 0.5, 0.2], strokes: ["M -40 0 H -20 A 5 6 0 0 1 -10 0 A 5 6 0 0 1 0 0 A 5 6 0 0 1 10 0 A 5 6 0 0 1 20 0 H 40"] },
  capacitor: { pins: TWO, body: [-0.5, -0.3, 0.5, 0.3], strokes: ["M -40 0 H -4 M -4 -12 V 12 M 4 -12 V 12 M 4 0 H 40"] },
  impedance: { pins: TWO, body: [-0.5, -0.2, 0.5, 0.2], strokes: ["M -20 -8 H 20 V 8 H -20 Z", LEADS] },
  switch: { pins: TWO, body: [-0.5, -0.3, 0.5, 0.2], strokes: ["M -40 0 H -16 L 13 -12 M 16 0 H 40"], fills: [circle(2.5, -16), circle(2.5, 16)] },
  diode: { pins: { a: [-1, 0], k: [1, 0] }, body: [-0.5, -0.25, 0.5, 0.25], ...VALVE },
  scr: { pins: { a: [-1, 0], k: [1, 0] }, body: [-0.5, -0.25, 0.5, 0.5], strokes: [...VALVE.strokes, "M 8 0 L 18 14"], fills: VALVE.fills },
  meter: { pins: TWO, body: [-0.5, -0.4, 0.5, 0.4], strokes: [circle(16), "M -40 0 H -16 M 16 0 H 40"] },
  vsource: { pins: UPRIGHT, body: [-0.4, -0.5, 0.4, 0.5], strokes: [...ROUND, "M -4 -7 H 4 M 0 -11 V -3 M -4 7 H 4"] },
  isource: { pins: UPRIGHT, body: [-0.4, -0.5, 0.4, 0.5], strokes: [...ROUND, "M 0 -9 V 9 M -4 4 L 0 9 L 4 4"] },
  acsource: { pins: UPRIGHT, body: [-0.4, -0.5, 0.4, 0.5], strokes: ROUND, marks: [{ wave: true }] },
  ground: { pins: { a: [0, 0] }, out: { a: [0, -1] }, body: [-0.3, 0, 0.3, 0.45], strokes: ["M 0 0 V 8 M -12 8 H 12 M -8 12 H 8 M -4 16 H 4"] },
  terminal: { pins: { a: [0, 0] }, body: [-0.1, -0.1, 0.1, 0.1], strokes: [], open: true },
  junction: { pins: { a: [0, 0] }, body: [0, 0, 0, 0], strokes: [] },
  transformer: {
    pins: { p1: [-1, -1], p2: [-1, 1], s1: [1, -1], s2: [1, 1] },
    body: [-0.5, -1, 0.5, 1],
    strokes: ["M -40 -40 H -10", coil(-10, 1), "M -10 40 H -40", "M 40 -40 H 10", coil(10, 0), "M 10 40 H 40", "M -2 -20 V 20 M 2 -20 V 20"],
  },
  twoport: {
    pins: { p1: [-1.5, -1], p2: [-1.5, 1], s1: [1.5, -1], s2: [1.5, 1] },
    body: [-1, -1.5, 1, 1.5],
    strokes: ["M -40 -60 H 40 V 60 H -40 Z", "M -60 -40 H -40 M -60 40 H -40 M 40 -40 H 60 M 40 40 H 60"],
  },
  opamp: {
    pins: { inn: [-1, -0.5], inp: [-1, 0.5], out: [1, 0] },
    out: { inn: [-1, 0], inp: [-1, 0], out: [1, 0] },
    body: [-0.6, -0.9, 0.7, 0.9],
    strokes: ["M -24 -36 V 36 L 28 0 Z", "M -40 -20 H -24 M -40 20 H -24 M 28 0 H 40", "M -19 -20 H -11 M -19 20 H -11 M -15 16 V 24"],
  },
  bjt: {
    pins: { c: [0, -1], b: [-1, 0], e: [0, 1] },
    body: [-0.5, -0.5, 0.1, 0.5],
    strokes: ["M -40 0 H -12 M -12 -13 V 13", "M -12 -6 L 0 -16 V -40", "M -12 6 L 0 16 V 40"],
    fills: ["M 0 16 L -9 13.5 L -4 7.5 Z"],
  },
  // Control blocks: signals run left to right, `flip` turns a feedback block round.
  sum: {
    pins: { w: [-0.5, 0], s: [0, 0.5], n: [0, -0.5], e: [0.5, 0] },
    out: { w: [-1, 0], s: [0, 1], n: [0, -1], e: [1, 0] },
    body: [-0.4, -0.4, 0.4, 0.4],
    strokes: [circle(20)],
  },
  signal: { pins: { a: [0, 0] }, body: [0, 0, 0, 0], strokes: [] },
  // One-line diagrams: one line stands for all three phases.
  bus: { pins: { w: [0, 0], e: [0, 0], n: [0, -0.5], s: [0, 0.5] }, out: { w: [-1, 0], e: [1, 0], n: [1, 0], s: [1, 0] }, common: true, body: [0, -1, 0, 1], strokes: [], bar: "M 0 -40 V 40" },
  gen: { pins: { a: [1, 0] }, body: [-0.4, -0.4, 0.4, 0.4], strokes: [circle(16), "M 16 0 H 40"], marks: [{ wave: true }] },
  breaker: { pins: { ...TWO, t: [0, 0.5] }, out: { a: [-1, 0], b: [1, 0], t: [0, 1] }, body: [-0.3, -0.3, 0.3, 0.3], strokes: ["M -10 -10 H 10 V 10 H -10 Z", "M -40 0 H -10 M 10 0 H 40 M 0 10 V 20"] },
  ct: { pins: { ...TWO, s: [0, 0.5] }, out: { a: [-1, 0], b: [1, 0], s: [0, 1] }, body: [-0.3, -0.3, 0.3, 0.3], strokes: ["M -40 0 H 40", circle(9), "M 0 9 V 20"] },
  vt: { pins: { a: [0, -1], s: [0, 1] }, body: [-0.3, -0.5, 0.3, 0.5], strokes: [circle(9, 0, -6), circle(9, 0, 6), "M 0 -40 V -15 M 0 15 V 40"] },
  relay: { pins: { w: [-0.5, 0], e: [0.5, 0], n: [0, -0.5] }, out: { w: [-1, 0], e: [1, 0], n: [0, -1] }, body: [-0.4, -0.4, 0.4, 0.4], strokes: [circle(20)] },
  load: { pins: { a: [-1, 0] }, body: [-0.5, -0.2, 0.2, 0.2], strokes: ["M -40 0 H 0"], fills: ["M 0 -7 L 13 0 L 0 7 Z"] },
  fault: { pins: { a: [0, 0] }, out: { a: [0, -1] }, body: [-0.2, 0, 0.3, 0.9], strokes: [], fills: ["M 0 0 L 9 15 L 3 15 L 8 34 L -6 11 L 1 11 Z"] },
};

/** A block is as wide as its text needs, so its shape depends on the part. */
function block({ w = 3, flip }) {
  const h = w / 2;
  const x = h * GRID;
  return {
    pins: { in: [flip ? h : -h, 0], out: [flip ? -h : h, 0] },
    body: [-h, -0.6, h, 0.6],
    strokes: [`M ${-x} -24 H ${x} V 24 H ${-x} Z`],
  };
}

export const TYPES = [...Object.keys(TABLE), "block"];

export function shapeOf(part) {
  return part.type === "block" ? block(part) : TABLE[part.type];
}

/** Terminals a drawing may leave without a wire: control inputs, spare sides of a bus, relay or summing point. */
export const SPARE = { bus: ["w", "e", "n", "s"], sum: ["n", "s"], relay: ["w", "e", "n"], breaker: ["t"], ct: ["s"] };

export function rotate([x, y], rot = 0) {
  const r = ((rot % 360) + 360) % 360;
  if (r === 90) return [-y || 0, x];
  if (r === 180) return [-x || 0, -y || 0];
  if (r === 270) return [y, -x || 0];
  return [x, y];
}

/** Terminal position in pixels, or null when the part has no terminal of that name. */
export function pinPosition(part, pin) {
  const at = shapeOf(part)?.pins[pin];
  if (!at) return null;
  const [dx, dy] = rotate(at, part.rot);
  return { x: (part.at[0] + dx) * GRID, y: (part.at[1] + dy) * GRID };
}

/** The direction in which a wire leaves the terminal. */
export function pinOut(part, pin) {
  const shape = shapeOf(part);
  const [x, y] = shape.out?.[pin] || shape.pins[pin];
  return rotate(Math.abs(x) >= Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)], part.rot);
}
