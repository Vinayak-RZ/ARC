/** The DC motor, cut open: two steady magnets, the armature that turns between them, and the brushes on its commutator. */
import { createFigure, drum } from "./figure.js";
import { B, C, COPPER, LEVELS, PAINT, STEEL, TAU, at, bed, box, disc, f, feet, polar, pt, range, ring, shape, sides, stroke } from "./toolkit.js";

const R = 226, HOLE = 196, RIM = -34; // the steel ring that carries the field round
const COILS = 16, ARM = 120, IN = 99; // the armature, and where its wires lie
const FACE = -22, BAR = 45, NEAR = -80, FAR = -42; // the commutator sticks out of its front face
const HALF = (57 / 180) * Math.PI; // half the width of a magnet
const INK = "var(--bc-ink)";

const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const cable = (x0, y0, dx) => `<path d="M${f(x0)} ${f(y0)}h${30 + dx}c70 0 ${120 + dx} 30 ${150 + dx} 90s60 300 90 400s40 500 50 1400" fill="none" stroke="var(--${dx ? "m6" : "copper-dark"})" stroke-width="15"/>`;

function body() {
  const c = at(0, 0, RIM), circle = (r) => `M${f(c[0] - r)} ${f(c[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  let out = feet();
  // the end cover at the back, then a smooth steel ring with two seams
  out += sides(ring(176, 110), 238, 306, PAINT) + sides(ring(R, 140), RIM, 240, PAINT) + sides(ring(R + 1, 140), 26, 34, ["m2", "m4", "m6"]) + sides(ring(R + 1, 140), 186, 194, ["m2", "m4", "m6"]);
  const eye = at(-6, -243, 26), g = at(58, -226, 110);
  out += `<circle cx="${f(eye[0])}" cy="${f(eye[1])}" r="17" fill="none" stroke="var(--m1)" stroke-width="10"/>` + box(-22, -230, 10, -216, 14, 38, ["m2", "m0", "m4"]);
  out += box(-58, -250, 58, -204, 74, 176, ["m2", "m0", "m4"]) + box(-66, -261, 66, -247, 66, 184, ["m1", "m0", "m3"]);
  out += cable(g[0] + 30, g[1] - 10, 26) + cable(g[0], g[1], 0) + `<rect class="m2" x="${f(g[0] + 26)}" y="${f(g[1] - 22)}" width="20" height="24" rx="4"/><rect class="m2" x="${f(g[0] - 6)}" y="${f(g[1] - 12)}" width="20" height="24" rx="4"/>`;
  out += `<path class="m0" fill-rule="evenodd" d="${circle(R)}${circle(HOLE)}"/><clipPath id="dc-hole"><path d="${circle(HOLE)}"/></clipPath>`;
  out += range(4, (i) => { const p = at(...polar(211, (i + 0.5) * (TAU / 4)), RIM); return `<circle class="m3" cx="${f(p[0])}" cy="${f(p[1])}" r="10"/><circle class="m6" cx="${f(p[0])}" cy="${f(p[1])}" r="6.5"/>`; });
  return out;
}

/** One magnet, a thick arc beside the armature. */
function magnet(side) {
  const mid = side < 0 ? Math.PI : 0, a = steps(mid - HALF, mid + HALF, 30), front = -24;
  const arc = [...a.map((x) => polar(190, x)), ...a.toReversed().map((x) => polar(129, x))];
  const [x, y] = at(...polar(160, side < 0 ? Math.PI + 0.52 : 0), front);
  return sides(arc, front, 60, side < 0 ? ["north-side"] : ["m3", "m4"]) + shape(arc.map((p) => at(...p, front)), side < 0 ? "north" : "south")
    + `<text class="pole" x="${f(x)}" y="${f(y)}" text-anchor="middle" dy=".36em">${side < 0 ? "N" : "S"}</text>`;
}

function inside() {
  const slot = (i) => `rotate(${f((i * 360) / COILS)})`, o = at(0, 0, FACE);
  const wires = range(COILS, (i) => `<g transform="${slot(i)}"><rect class="m6" x="${IN - 13}" y="-7" width="40" height="14"/><circle class="wire" cx="${IN}" r="12.5"/><path class="mark"/></g>`);
  return `<g clip-path="url(#dc-hole)">${disc(RIM, HOLE, "m6")}${disc(70, HOLE, "m7")}${sides(ring(ARM, 90), FACE, 60, ["m3", "m4", "m6"])}${magnet(-1)}${magnet(1)}</g>`
    + `<g transform="translate(${pt(o)})"><circle class="m3" r="${ARM}"/><g data-p="armature">${wires}</g><circle class="m4" r="62"/></g>`;
}

/** A block of carbon that rubs on the commutator, in its holder on the ring. */
function brush(side) {
  const z = (NEAR + FAR) / 2, y = (r) => side * r, lo = Math.min(y(BAR - 1), y(84)), hi = Math.max(y(BAR - 1), y(84));
  const a = at(0, y(100), z), b = at(0, y(HOLE + 12), RIM);
  return stroke(`M${pt(a)}L${f(a[0])} ${f(b[1] - side * 4)}L${pt(b)}`, "m6", 17) + stroke(`M${pt(a)}L${f(a[0])} ${f(b[1] - side * 4)}L${pt(b)}`, "m2", 11)
    + box(-13, lo, 13, hi, z - 13, z + 13, ["carbon", "m4", "m6"]) + box(-20, side < 0 ? y(108) : y(70), 20, side < 0 ? y(70) : y(108), z - 16, z + 16, ["m1", "m0", "m3"])
    + `<text class="pole" x="${f(at(0, 0, z - 16)[0])}" y="${f(at(0, y(89), z - 16)[1])}" text-anchor="middle" dy=".34em">${side < 0 ? "+" : "−"}</text>`;
}
const commutator = () => `<g data-p="risers"></g>${brush(1)}${sides(ring(BAR, 72), NEAR, FAR, ["o1", "o1", "o2", "o2", "o3", "cd"])}<path data-p="gaps" stroke="var(--copper-dark)" stroke-width="2.5" fill="none"/>${brush(-1)}<path data-p="push" class="push"/>`
  + `<g transform="translate(${pt(at(0, 0, NEAR))})"><circle class="o1" r="${BAR}"/><g data-p="bars">${range(COILS, (i) => `<path class="cd" d="M28 -1.3H${BAR}V1.3H28Z" transform="rotate(${f(((i + 0.5) * 360) / COILS)})"/>`)}<path data-p="mine" class="north" d="M28 0L${pt(polar(BAR, -TAU / COILS / 2 + 0.03))}A${BAR} ${BAR} 0 0 1 ${pt(polar(BAR, TAU / COILS / 2 - 0.03))}Z"/></g><circle class="m6" r="30"/></g>`;

const DOT = "M0 0h.01", CROSS = "M-5 -5L5 5M5 -5L-5 5";
/** An arrow round the armature, as long as it is strong. */
function arrow(from, strong) {
  if (strong < 0.01) return "";
  const r = 76, s = Math.sign(strong) || 1, tip = from + s * (0.22 + 1.1 * Math.min(1, Math.abs(strong))), neck = tip - s * 0.26, [x, y] = at(0, 0, FACE);
  const p = (q, a) => { const c = polar(q, a); return `${f(x + c[0])} ${f(y + c[1])}`; }, w = s > 0 ? 1 : 0;
  return `M${p(r + 7, from)}A${r + 7} ${r + 7} 0 0 ${w} ${p(r + 7, neck)}L${p(r + 18, neck)}L${p(r, tip)}L${p(r - 18, neck)}L${p(r - 7, neck)}A${r - 7} ${r - 7} 0 0 ${1 - w} ${p(r - 7, from)}Z`;
}

/** Names with a line to the part. */
function names({ u, phone }) {
  const x = phone ? -36 : -6, y1 = phone ? 50 : 92, y2 = phone ? 138 : 214, p1 = at(-20, -90, (NEAR + FAR) / 2 - 16), p2 = at(...polar(38, 3.7), NEAR);
  const one = (words, y, run, p) => { const d = `M${x + 2} ${y + 11 * u}h${f(run * u)}L${pt(p)}`; return `<text x="${x}" y="${y}">${words}</text><path class="lead-under" d="${d}"/><path class="lead-line" d="${d}"/><circle class="lead-dot" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(6 * u)}"/>`; };
  return one("Brush", y1, phone ? 110 : 50, p1) + one("Commutator", y2, 104, p2);
}

/** Draws the motor into `svg` and returns what can change, with the same hooks for the load as the induction motor. */
export function createDcFigure(svg) {
  const fig = createFigure(svg, { art: () => bed() + body() + inside() + commutator() + drum(NEAR), names }), { parts, set, wind } = fig;
  const wires = [...svg.querySelectorAll(".wire")], marks = [...svg.querySelectorAll(".mark")], was = [];
  const shaft = Math.atan2(B[1], B[0]); // the side of a round part that we can see
  return {
    ...fig, supply() {}, rotor() {}, // nothing to hide or swap here
    /** angle of the armature, amps: -1 to 1, push: -1 to 1, follow: one wire is marked. */
    turn({ angle, amps, push, follow }) {
      const deg = `rotate(${((angle * 180) / Math.PI).toFixed(2)})`, level = Math.round(Math.min(1, Math.abs(amps)) * LEVELS), flows = Math.abs(amps) > 0.002;
      for (const p of ["armature", "bars"]) set(p, { transform: deg });
      wind(angle);
      let risers = "", gaps = "";
      for (let i = 0; i < COILS; i += 1) {
        const a = angle + (i * TAU) / COILS, mine = follow && i === 0;
        // Under the N magnet the current comes out of the page, under S it goes in. The brushes swap it on the way past.
        const out = Math.cos(a) * amps < 0, now = `${level}${flows}${out}${mine}`;
        if (was[i] !== now) {
          was[i] = now;
          wires[i].style.fill = mine ? "var(--m0)" : COPPER[level];
          marks[i].setAttribute("d", flows ? (out ? DOT : CROSS) : "");
          marks[i].style.strokeWidth = out ? 9 : 4;
        }
        marks[i].setAttribute("transform", `translate(${IN} 0) rotate(${f((-a * 180) / Math.PI)})`);
        const d = `M${pt(at(...polar(IN - 13, a), FACE))}L${pt(at(...polar(BAR - 2, a + 0.1), FAR))}`;
        risers += stroke(d, "copper-dark", 11) + stroke(d, mine ? "m0" : "alt", 6);
        const g = a + TAU / COILS / 2;
        if (Math.cos(g - shaft) > 0.02) gaps += `M${pt(at(...polar(BAR, g), NEAR))}L${pt(at(...polar(BAR, g), FAR))}`;
      }
      parts.risers.innerHTML = risers;
      set("gaps", { d: gaps });
      parts.mine.style.display = follow ? "" : "none";
      set("push", { d: arrow(push < 0 ? 0.75 : -0.75, push) });
    },
  };
}
