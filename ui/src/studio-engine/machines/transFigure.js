/** The transformer with its tank and its coils cut open, a street on the bench, and a pair of scales that weighs its two losses. */
import { LOADS } from "./transformer.js";
import { C, COPPER, FLOOR, LEVELS, TAU, at, bed, box, f, lead, pt, range, setSocket, shape, socket, stroke, WIRE } from "./toolkit.js";

// Page coordinates of the front of everything. box() counts from the shaft of the motors, so take that away.
const bx = (x0, y0, x1, y1, z0, z1, tones) => box(x0 - C[0], y0 - C[1], x1 - C[0], y1 - C[1], z0, z1, tones);
const on = (x, y, z) => at(x - C[0], y - C[1], z);
const TANK = [236, 128, 664, 604], CORE = [288, 196, 572, 560], LEG = 62, DEEP = [26, 96]; // left, top, right, bottom; near and far
const IN = [CORE[0] + LEG, CORE[1] + LEG, CORE[2] - LEG, CORE[3] - LEG]; // the window
const AT = { house1: 262, house2: 352, house3: 442, shop: 548, car: 662 };
const SCALE = { x: 94, y: 452, arm: 68, drop: 66 };

function tank() {
  const [x0, y0, x1, y1] = TANK, rim = 20;
  let out = bx(x0 + 20, y1, x0 + 90, y1 + 14, 10, 130, ["m3", "m2", "m4"]) + bx(x1 - 90, y1, x1 - 20, y1 + 14, 10, 130, ["m3", "m2", "m4"]);
  // right side with its cooling ribs, and the lid
  out += shape([on(x1, y0, 0), on(x1, y1, 0), on(x1, y1, 170), on(x1, y0, 170)], "m4 sk") + range(6, (i) => { const z = 150 - i * 26; return shape([on(x1, y0 + 46, z), on(x1 + 24, y0 + 46, z), on(x1 + 24, y1 - 40, z), on(x1, y1 - 40, z)], "m2") + shape([on(x1 + 24, y0 + 46, z), on(x1 + 24, y0 + 46, z + 8), on(x1 + 24, y1 - 40, z + 8), on(x1 + 24, y1 - 40, z)], "m6"); });
  out += bx(x0 - 10, y0 - 14, x1 + 10, y0, -12, 182, ["m1", "m2", "m4"]);
  // front frame, open in the middle
  const hole = `M${x0 + rim} ${y0 + rim}V${y1 - rim}H${x1 - rim}V${y0 + rim}Z`;
  out += `<path class="m0" fill-rule="evenodd" d="M${x0} ${y0}H${x1}V${y1}H${x0}Z${hole}"/><clipPath id="tf-hole"><path d="${hole}"/></clipPath>`;
  return out + [[x0 + 10, y0 + 12], [x1 - 10, y0 + 12], [x0 + 10, y1 - 10], [x1 - 10, y1 - 10], [x0 + 10, 366], [x1 - 10, 366]].map(([x, y]) => `<circle class="m3" cx="${x}" cy="${y}" r="6"/>`).join("");
}
/** An insulator on the lid, with the wire that goes into it. */
const bushing = (x, z, high) => { const [a, b] = on(x, TANK[1] - 14, z), n = high ? 4 : 2; return `<path d="M${f(a)} ${f(b)}v${-n * 13 - 10}" stroke="var(--copper-shade)" stroke-width="7"/>${range(n, (i) => `<ellipse class="${i % 2 ? "m0" : "m1"}" cx="${f(a)}" cy="${f(b - 6 - i * 13)}" rx="${high ? 17 : 14}" ry="7.5" stroke="var(--m4)" stroke-width="1.5"/>`)}<circle cx="${f(a)}" cy="${f(b - n * 13 - 10)}" r="6" fill="var(--copper-light)"/>`; };
const post = (x, z, high) => { const [a, b] = on(x, TANK[1] - 14, z); return [a, b - (high ? 4 : 2) * 13 - 10]; };

/** A coil cut in half: what is left and right of the leg, as bars with their cut ends towards us. `n` of them, one above the other. */
function coil(leg, n, which) {
  const high = (IN[3] - IN[1] - 20) / n, w = Math.min(26, Math.max(12, high * 0.9)), gap = Math.min(5, high * 0.22);
  const bar = (x, i) => { const y = IN[1] + 10 + i * high; return `<g class="cut" data-c="${which}">${bx(x, y, x + w, y + high - gap, DEEP[0], DEEP[1] - 4, ["turn", "o1", "o3"])}</g>`; };
  return [leg - 5 - w, leg + LEG + 5].map((x) => range(n, (i) => bar(x, n - 1 - i)));
}
function core() {
  const [x0, y0, x1, y1] = CORE, [z0, z1] = DEEP, iron = ["m2", "m1", "m3"];
  const sheets = (x, a, b) => range(6, (i) => { const z = z0 + ((i + 1) * (z1 - z0)) / 7; return `M${pt(on(x, a, z))}L${pt(on(x, b, z))}`; });
  return bx(x0, IN[3], x1, y1, z0, z1, iron) + `<g data-p="high0"></g>` + bx(x0, IN[1], IN[0], IN[3], z0, z1, iron) + `<path d="${sheets(IN[0], IN[1], IN[3])}" stroke="var(--m4)" stroke-width="2"/>`
    + `<g data-p="high1"></g><g data-p="low0"></g>` + bx(IN[2], IN[1], x1, IN[3], z0, z1, iron) + `<g data-p="low1"></g>`
    + bx(x0, y0, x1, IN[1], z0, z1, iron) + `<path d="${sheets(x1, y0, IN[1])}" stroke="var(--m4)" stroke-width="2"/><path d="${range(6, (i) => { const z = z0 + ((i + 1) * (z1 - z0)) / 7; return `M${pt(on(x0, y0, z))}L${pt(on(x1, y0, z))}`; })}" stroke="var(--m3)" stroke-width="2"/>`;
}
const MID = [(CORE[0] + IN[0]) / 2, (CORE[1] + IN[1]) / 2, (CORE[2] + IN[2]) / 2, (CORE[3] + IN[3]) / 2];
const LOOP = (() => { const [a, b] = on(MID[0], MID[1], DEEP[0]), [c, d] = on(MID[2], MID[3], DEEP[0]); return { a, b, c, d }; })();

/* ---- the street ---- */
const windows = (list) => list.map(([x, y, w, h]) => `<rect class="window" x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5"/>`).join("");
const ART = {
  house: `<path class="m1" d="M-30 72H30V122H-30Z"/><path class="o2" d="M-38 74L0 42L38 74Z"/><path class="m4" d="M-7 98H7V122H-7Z"/>${windows([[-24, 80, 13, 13], [11, 80, 13, 13]])}`,
  shop: `<path class="m2" d="M-46 72H46V122H-46Z"/><path class="m3" d="M-46 72V52L-15 72V52L16 72V52L46 72Z"/><path class="m4" d="M14 92H36V122H14Z"/>${windows([[-38, 82, 16, 14], [-16, 82, 16, 14]])}<g transform="translate(25 58)"><g class="gear">${range(4, (i) => `<rect class="m0" x="-13" y="-3.5" width="26" height="7" transform="rotate(${i * 45})"/>`)}</g><circle class="m6" r="4"/></g>`,
  car: `<rect class="m1" x="-45" y="62" width="20" height="60" rx="3"/>${windows([[-41, 67, 12, 11]])}<path d="M-25 84q12 0 12 14t10 8" fill="none" stroke="var(--m3)" stroke-width="4"/><path class="o2" d="M-10 114V101L0 98L9 84H31L41 98L48 101V114Z"/><path class="m6" d="M6 98L13 88H19V98ZM23 98V88H29L36 98Z"/><circle class="m0" cx="4" cy="114" r="8"/><circle class="m0" cx="35" cy="114" r="8"/><circle class="m6" cx="4" cy="114" r="3"/><circle class="m6" cx="35" cy="114" r="3"/>`,
};
const kindOf = (id) => id.replace(/\d/, "");
function street() {
  const [a, b] = post(560, 90, false), wire = `M${f(a)} ${f(b)}C${f(a + 60)} ${f(b - 50)} ${f(a + 180)} ${f(b - 10)} 790 190S806 520 782 ${WIRE}`;
  return stroke(wire, "m6", 12) + stroke(wire, "copper-shade", 5) + stroke(`M214 ${WIRE}H782`, "m3", 6) + LOADS.map((l) => {
    const car = l.id === "car", wire = `<path d="M0 32V${car ? "46H-35V62" : 60}" stroke="var(--m3)" stroke-width="5" fill="none"/>`;
    return socket(l.id, AT[l.id], wire + ART[kindOf(l.id)], car || l.id === "shop" ? 98 : 88);
  }).join("")
    + `<g class="load-names">${LOADS.map((l) => `<text x="${AT[l.id]}" text-anchor="middle">${l.kva} kVA</text>`).join("")}</g><text data-p="hint" text-anchor="middle"></text>`;
}

/* ---- the scales: iron on the left, copper on the right ---- */
function scales() {
  const { x, y } = SCALE;
  return `<path class="m3" d="M${x - 46} ${FLOOR - 6}L${x - 30} ${FLOOR - 22}H${x + 30}L${x + 46} ${FLOOR - 6}Z"/><path class="m2" d="M${x - 6} ${y}H${x + 6}V${FLOOR - 20}H${x - 6}Z"/><path data-p="beam" fill="none" stroke="var(--m0)" stroke-width="9" stroke-linecap="round"/><circle class="m0" cx="${x}" cy="${y}" r="11"/><circle class="m6" cx="${x}" cy="${y}" r="4"/>`
    + `<g data-p="iron"></g><g class="pan" data-p="copper" tabindex="0" role="slider" aria-orientation="vertical" aria-label="Copper loss on the scales. Arrow keys change the load" aria-valuemin="0"><rect x="-52" y="-8" width="104" height="132" fill="transparent"/><g data-p="copperArt"></g><rect class="focus" x="-50" y="-4" width="100" height="126" rx="8"/></g><text data-p="wIron" text-anchor="middle"></text><text data-p="wCopper" text-anchor="middle"></text>`;
}

/** Draws the transformer into `svg` and returns what can change. */
export function createTransformer(svg) {
  const high = [post(300, 90, true), post(390, 90, true)];
  svg.innerHTML = bed() + `<g class="line">${high.map(([a, b], i) => stroke(`M-60 ${34 + i * 22}Q${f(a * 0.55)} ${f(b + 26 - i * 6)} ${f(a)} ${f(b)}`, "copper-shade", 5)).join("")}</g>` + tank()
    + `<g clip-path="url(#tf-hole)"><path class="m6" d="M236 128H664V604H236Z"/><path class="m7" d="M${pt(on(256, 148, 150))}H${f(on(664, 148, 150)[0])}V${f(on(0, 584, 150)[1])}H${f(on(256, 0, 150)[0])}Z"/>${core()}<g data-p="flux"></g></g>`
    + bushing(300, 90, true) + bushing(390, 90, true) + bushing(560, 90, false) + bushing(620, 90, false) + street() + scales() + '<text data-p="volts"></text><g data-p="tags"></g>';
  const parts = Object.fromEntries([...svg.querySelectorAll("[data-p]")].map((n) => [n.dataset.p, n])), items = Object.fromEntries([...svg.querySelectorAll(".load")].map((n) => [n.dataset.id, n]));
  const narrow = () => svg.getBoundingClientRect().width < 620, level = { high: -1, low: -1 };
  let unit = 1, turns = "", bars = { high: [], low: [] }, spin = 0;
  function tags() {
    const phone = narrow(), u = unit, x = phone ? -36 : -6, y1 = phone ? 172 : 158, y2 = phone ? 262 : 250;
    parts.tags.innerHTML = lead("Iron core", x, y1, 74, on(CORE[0] + 26, CORE[1] + 24, DEEP[0]), u) + lead("Coils", x, y2, 44, on(CORE[0] - 10, 300, DEEP[0]), u);
    parts.volts.setAttribute("x", x); parts.volts.setAttribute("y", phone ? 104 : 90);
    svg.querySelectorAll(".load-names text").forEach((t) => { t.setAttribute("y", f(FLOOR + 25 * u)); if (phone) t.textContent = t.textContent.replace(" kVA", ""); else if (!t.textContent.includes("kVA")) t.textContent += " kVA"; });
    parts.hint.textContent = phone ? "Tap one, kVA" : "Tap one to switch it on or off"; parts.hint.setAttribute("x", phone ? 82 : 464); parts.hint.setAttribute("y", f(FLOOR + (phone ? 25 : 55) * u));
  }
  return {
    parts, items,
    unit: () => unit,
    fit() {
      svg.setAttribute("viewBox", narrow() ? "-44 8 786 816" : "-40 0 880 850");
      unit = 1 / (svg.getScreenCTM()?.a || 1);
      svg.style.setProperty("--u", unit);
      tags();
    },
    /** on: what is connected. ratio: turns of the high side for one of the low side. iron, copper: watts on the scales. */
    show({ on: now, volts, ratio, iron, copper, words, load, most }) {
      const n = ratio >= 1 ? [18, Math.max(1, Math.round(18 / ratio))] : [Math.max(1, Math.round(18 * ratio)), 18];
      parts.volts.textContent = volts;
      if (turns !== n.join()) {
        turns = n.join();
        [parts.high0.innerHTML, parts.high1.innerHTML] = coil(CORE[0], n[0], "high"); [parts.low0.innerHTML, parts.low1.innerHTML] = coil(IN[2], n[1], "low");
        bars = { high: [...svg.querySelectorAll('[data-c="high"] .turn')], low: [...svg.querySelectorAll('[data-c="low"] .turn')] };
        level.high = level.low = -1;
      }
      for (const l of LOADS) setSocket(items[l.id], `${l.name}, ${l.kva} kVA`, now.includes(l.id));
      // Level when both lose the same. Otherwise it leans by their difference, as far as it can go.
      const { x, y, arm, drop } = SCALE, lean = 0.42 * Math.tanh(1.5 * ((copper - iron) / (copper + iron))), dx = arm * Math.cos(lean), dy = arm * Math.sin(lean), size = (w) => Math.min(62, Math.max(5, 32 * Math.sqrt(w / 200)));
      parts.beam.setAttribute("d", `M${f(x - dx)} ${f(y - dy)}L${f(x + dx)} ${f(y + dy)}`);
      const pan = (s, tones) => stroke(`M0 0L-34 ${drop}M0 0L34 ${drop}`, "rope", 3.5) + box(-s / 2 - C[0], drop - s - C[1], s / 2 - C[0], drop - C[1], 0, s * 0.45, tones) + `<path class="m0" d="M-42 ${drop}H42L32 ${drop + 11}H-32Z"/>`;
      parts.iron.innerHTML = pan(size(iron), ["m2", "m1", "m4"]); parts.copperArt.innerHTML = pan(size(copper), ["o2", "o1", "o3"]);
      parts.iron.setAttribute("transform", `translate(${f(x - dx)} ${f(y - dy)})`); parts.copper.setAttribute("transform", `translate(${f(x + dx)} ${f(y + dy)})`);
      // The name over the watts: side by side they would run into the tank. A phone has room for the watts only.
      const say = (p, name, w, px, py) => {
        const line = (text, n) => `<tspan x="${f(px)}" y="${f(py + drop + 11 + 20 * n * unit)}">${text}</tspan>`, watts = `${Math.round(w)} W`;
        parts[p].innerHTML = unit > 1.4 ? line(watts, 1) : line(name, 1) + line(watts, 2);
      };
      say("wIron", "Iron", iron, x - dx - 4, y - dy); say("wCopper", "Copper", copper, x + dx + 4, y + dy);
      for (const [k, t] of Object.entries({ valuemax: Math.round(most * 100), valuenow: Math.round(load * 100), valuetext: words })) parts.copper.setAttribute(`aria-${k}`, t);
    },
    /** wave: where the mains is in its swing, in radians. load: share of the rating. */
    turn({ wave, load, dt = 0 }) {
      const s = Math.sin(wave), i = Math.abs(Math.cos(wave + 0.9)), { a, b, c, d } = LOOP;
      const loop = `M${f(a)} ${f(b)}H${f(c)}V${f(d)}H${f(a)}Z`, head = (x, y, r) => `<path class="north" d="M17 0L-9 -15V15Z" transform="translate(${f(x)} ${f(y)}) rotate(${r + (s < 0 ? 180 : 0)}) scale(${f(0.35 + 0.75 * Math.abs(s))})"/>`;
      parts.flux.innerHTML = `<path d="${loop}" fill="none" stroke="var(--hi)" stroke-width="${f(1.5 + 13 * Math.abs(s))}" stroke-linejoin="round"/>${head((a + c) / 2, b, 0)}${head(c, (b + d) / 2, 90)}${head((a + c) / 2, d, 180)}${head(a, (b + d) / 2, 270)}`;
      for (const [k, v] of [["low", load], ["high", load + 0.05]]) { // the high side also takes a little to magnetise the core
        const l = Math.round(Math.min(1, v / 1.1) * i * LEVELS);
        if (level[k] !== l) { level[k] = l; for (const n of bars[k]) n.style.fill = COPPER[l]; }
      }
      spin += 2.4 * dt;
      if (items.shop.classList.contains("is-on")) items.shop.querySelector(".gear").setAttribute("transform", `rotate(${f((spin * 360) / TAU)})`);
    },
  };
}
