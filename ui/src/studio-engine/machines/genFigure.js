/** The generator, cut open, driven by a water wheel, with its loads on the bench in front of it. */
import { SLOTS, body, stator } from "./figure.js";
import { LOADS, glow } from "./generator.js";
import { B, C, COPPER, FLOOR, LEVELS, STEEL, TAU, at, bed, box, disc, f, lead, polar, pt, range, ring, setSocket, sides, socket, stroke, WIRE } from "./toolkit.js";

const SHOE = 118, FAR = -322, NEAR = -372, WHEEL = 62, CUPS = 12; // the magnet, and the wheel on its shaft
const AT = { lamp1: 262, lamp2: 356, fan1: 458, fan2: 566, cap: 666 };
const INK = "var(--bc-ink)";
const arc = (r, a, b) => `M${pt(polar(r, a))}A${r} ${r} 0 0 ${b > a ? 1 : 0} ${pt(polar(r, b))}`;

/** One pole of the magnet: shoe, neck, and the coil that makes it a magnet. */
const pole = (s) => `<g transform="rotate(${s > 0 ? 0 : 180})"><path class="m2" d="M20 -30H76V30H20Z"/><path class="${s > 0 ? "north" : "south"}" d="${arc(SHOE, -0.86, 0.86)}L66 66Q78 0 66 -66Z"/>`
  + `${[-1, 1].map((y) => `<g transform="scale(1 ${y})"><rect x="26" y="30" width="38" height="32" rx="5" fill="var(--copper-dark)"/>${range(4, (i) => `<path class="gen-field" d="M${31 + i * 9.3} 34V58" stroke-width="6" stroke-linecap="round"/>`)}</g>`).join("")}`
  + `<text class="pole" transform="translate(95 0) rotate(90)" text-anchor="middle" dy=".36em">${s > 0 ? "N" : "S"}</text></g>`;
const rotor = () => `<g transform="translate(${pt(at(0, 0, -9))})"><path data-p="ahead" fill="none" stroke="var(--hi)" stroke-width="9"/><g data-p="rotor">${pole(1)}${pole(-1)}<circle class="m1" r="34"/><circle class="m6" r="26"/></g><path data-p="whole" class="m0" d="M116 0L133 -9V9Z"/></g>`;

const [WX, WY] = at(0, 0, NEAR), JET = WY - WHEEL - 6;
function wheel() {
  const cup = (i) => `<path class="${i % 2 ? "m2" : "m1"}" stroke="var(--m6)" stroke-width="2.5" d="M${WHEEL - 6} -13Q${WHEEL + 8} -19 ${WHEEL + 24} -13Q${WHEEL + 17} 1 ${WHEEL + 24} 13Q${WHEEL + 8} 9 ${WHEEL - 6} 13Z" transform="rotate(${(i * 360) / CUPS})"/>`;
  return sides(ring(25, 48), FAR, -9, STEEL) + sides(ring(WHEEL, 80), NEAR, FAR, STEEL)
    + `<path data-p="fall" class="water"/><g transform="translate(${pt([WX, WY])})"><g data-p="wheel">${range(CUPS, cup)}<circle class="m0" r="${WHEEL}"/><circle class="m3" r="${WHEEL - 9}"/>${range(6, (i) => `<rect class="m0" x="14" y="-5" width="42" height="10" transform="rotate(${i * 60})"/>`)}</g><circle class="m0" r="22"/></g>`
    + sides(ring(13, 40), NEAR - 14, NEAR, STEEL) + disc(NEAR - 14, 13, "m0")
    + `<path data-p="jet" class="water"/><path class="m4" d="M-60 ${f(JET - 25)}H-12L10 ${f(JET - 15)}V${f(JET + 15)}L-12 ${f(JET + 25)}H-60Z"/><path class="m1" d="M-60 ${f(JET - 25)}H-12L10 ${f(JET - 15)}V${f(JET - 4)}L-12 ${f(JET - 6)}H-60Z"/><rect class="m0" x="-20" y="${f(JET - 30)}" width="11" height="60" rx="3"/>`;
}

const ART = {
  lamp: `<path d="M0 32V46" stroke="var(--m3)" stroke-width="5"/><g class="rays">${range(9, (i) => `<path d="M34 0H42" transform="translate(0 78) rotate(${150 + i * 30})"/>`)}</g><rect class="m3" x="-11" y="44" width="22" height="13" rx="3"/><path class="bulb" d="M-10 57C-12 64 -26 68 -26 83A26 26 0 0 0 26 83C26 68 12 64 10 57Z"/><path d="M-8 84l5 -9l6 9l5 -9" fill="none" stroke="var(--bc-ink)" stroke-width="3" stroke-linejoin="round"/>`,
  fan: `<path d="M0 32V40" stroke="var(--m3)" stroke-width="5"/><path class="m2" d="M-5 78H5V116H-5Z"/><rect class="m1" x="-22" y="113" width="44" height="9" rx="4"/><circle cy="76" r="37" fill="var(--m5)" stroke="var(--m1)" stroke-width="5"/><g transform="translate(0 76)"><g class="blades">${range(3, (i) => `<path class="o2" d="M0 0C4 -16 20 -30 27 -20C33 -10 18 -1 0 0Z" transform="rotate(${i * 120})"/>`)}</g><circle class="m0" r="8"/></g>`,
  cap: `<path d="M0 32V50" stroke="var(--m3)" stroke-width="5"/>${box(-26 - C[0], 50 - C[1], 22 - C[0], 122 - C[1], 0, 16, ["m2", "m0", "m4"])}<path d="M-2 60V78M-16 78H12M-16 90H12M-2 90V108" stroke="${INK}" stroke-width="5" fill="none"/>`,
};
const kindOf = (id) => id.replace(/\d/, "");
/** Each load hangs on the two wires along the bench through its own switch. */
function loads() {
  return stroke(`M214 ${WIRE}H782`, "m3", 6) + LOADS.map((l) => socket(l.id, AT[l.id], ART[kindOf(l.id)])).join("") + `<g class="load-names">${[["Lamp", "lamp1"], ["Lamp", "lamp2"], ["Fan", "fan1"], ["Fan", "fan2"], ["Capacitor", "cap"]].map(([t, id]) => `<text x="${AT[id]}" text-anchor="middle">${t}</text>`).join("")}</g><text data-p="hint" text-anchor="middle"></text>`;
}

const BULB = (v) => (v < 0.05 ? "var(--m3)" : v < 1 ? `color-mix(in srgb, var(--hi) ${Math.round(100 * Math.min(1, v) ** 2.4)}%, var(--m6))` : `color-mix(in srgb, var(--hi) ${Math.round(100 - 90 * Math.min(1, (v - 1) * 3))}%, #fff)`);

/** Draws the generator into `svg` and returns what can change. */
export function createGenerator(svg) {
  svg.innerHTML = bed() + body(`h30c70 0 120 30 150 90s36 250 30 ${f(WIRE - 90 - at(58, -226, 126)[1])}`) + stator("") + rotor() + wheel() + loads() + '<g data-p="tags"></g>';
  const parts = Object.fromEntries([...svg.querySelectorAll("[data-p]")].map((n) => [n.dataset.p, n]));
  // Where each piece of copper lies: in its slot, or half way along the bend from one slot to the fifth one on.
  const cu = [...svg.querySelectorAll(".cu")].map((n) => ({ n, line: n.classList.contains("is-line") })).map(({ n, line }) => ({ n, a: ((Math.floor(n.dataset.k / 2) * 2 + 0.5 + (line ? 2.5 : 0)) / SLOTS) * TAU, key: line ? "stroke" : "fill" }));
  const items = Object.fromEntries([...svg.querySelectorAll(".load")].map((n) => [n.dataset.id, n])), field = [...svg.querySelectorAll(".gen-field")];
  const paint = (part, v) => { const l = Math.round(Math.min(1, v) * LEVELS); if (part.l !== l) { part.l = l; part.n.style[part.key] = COPPER[l]; } };
  const deg = (a) => `rotate(${((a * 180) / Math.PI).toFixed(2)})`, narrow = () => svg.getBoundingClientRect().width < 620;
  let unit = 1, spin = 0;
  function tags() {
    const phone = narrow(), u = unit, x = phone ? -36 : -6, y1 = phone ? 50 : 92, y2 = phone ? 138 : 214;
    const p1 = at(...polar(166, 3.95), -14), p2 = at(...polar(98, 3.5), -9);
    parts.tags.innerHTML = lead("Coils", x, y1, 50, p1, u) + lead("Magnet", x, y2, 64, p2, u) + `<text x="${x}" y="${f(JET - 42)}">Water</text>`;
    svg.querySelectorAll(".load-names text").forEach((t) => { t.setAttribute("y", f(FLOOR + 25 * u)); t.style.display = phone ? "none" : ""; });
    parts.hint.textContent = phone ? "Tap to switch on or off" : "Tap one to switch it on or off";
    parts.hint.setAttribute("x", phone ? 440 : 464); parts.hint.setAttribute("y", f(FLOOR + (phone ? 25 : 55) * u));
  }
  return {
    items,
    fit() {
      svg.setAttribute("viewBox", narrow() ? "-44 8 786 816" : "-40 0 880 850");
      unit = 1 / (svg.getScreenCTM()?.a || 1);
      svg.style.setProperty("--u", unit);
      tags();
    },
    /** What is switched on, and how high the voltage is: 1 is what the lamps are made for. magnet: its strength, 1 as at the start. */
    show({ on, volts, magnet }) {
      for (const l of LOADS) {
        const n = items[l.id], is = on.includes(l.id);
        setSocket(n, l.name, is);
        if (kindOf(l.id) === "lamp") {
          n.querySelector(".bulb").style.fill = BULB(is ? volts : 0);
          for (const r of n.querySelectorAll(".rays path")) r.setAttribute("d", is && volts > 0.3 ? `M34 0H${f(34 + 13 * Math.min(1.5, volts) ** 3)}` : "");
        }
      }
      for (const n of field) n.style.stroke = COPPER[Math.round(Math.min(1, magnet * 0.5) * LEVELS)];
    },
    /** angle of the magnet, ahead: how far it is in front of the field that it and the coils make together, late: see glow(), amps and water: 0 to 1, dt: for the fans. */
    turn({ angle, ahead, late, amps, water, volts, dt = 0 }) {
      parts.rotor.setAttribute("transform", deg(angle)); parts.wheel.setAttribute("transform", deg(angle));
      parts.whole.setAttribute("transform", deg(angle - ahead));
      parts.ahead.setAttribute("d", ahead > 0.01 ? arc(125, angle - ahead, angle) : "");
      for (const c of cu) paint(c, (amps > 0.004 ? 0.2 + 0.8 * amps : 0) * glow(c.a, angle, late));
      spin += Math.min(1.3, volts) * 5 * dt;
      for (const id of ["fan1", "fan2"]) if (items[id].classList.contains("is-on")) items[id].querySelector(".blades").setAttribute("transform", deg(spin));
      const w = 3 + 22 * Math.min(1, water), y = JET;
      parts.jet.setAttribute("d", `M8 ${f(y - w / 2)}H${f(WX + 16)}Q${f(WX + 30)} ${f(y)} ${f(WX + 16)} ${f(y + w / 2)}H8Z`);
      parts.fall.setAttribute("d", `M${f(WX - 20 - w * 0.6)} ${f(WY + 40)}Q${f(WX - 24 - w * 0.6)} ${f(WY + 120)} ${f(WX - 24 - w * 0.7)} ${FLOOR - 6}H${f(WX - 12 + w * 0.7)}Q${f(WX - 8 + w * 0.6)} ${f(WY + 120)} ${f(WX - 10 + w * 0.6)} ${f(WY + 40)}Z`);
    },
  };
}
