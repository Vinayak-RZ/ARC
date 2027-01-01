/**
 * The motor, drawn in oblique projection: every face that looks at you is true to shape, and depth runs up to the right.
 * Plain SVG, because 70 parts change colour in every frame. Nothing here knows about torque; it is told what to show.
 * z grows away from you. Parts that change later carry data-p.
 */
const TAU = Math.PI * 2;
const C = [412, 336]; // the middle of the shaft
const B = [0.84, -0.27]; // one unit of depth on the page
const FLOOR = 754, BED = 262;

const at = (x, y, z) => [C[0] + x + B[0] * z, C[1] + y + B[1] * z];
const f = (n) => n.toFixed(1);
const pt = (p) => `${f(p[0])} ${f(p[1])}`;
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const range = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");
const shape = (pts, cls) => `<path class="${cls}" d="M${pts.map(pt).join("L")}Z"/>`;
const stroke = (d, colour, w) => `<path d="${d}" fill="none" stroke="var(--${colour})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ring = (r, n = 96) => Array.from({ length: n }, (_, i) => polar(r, (i / n) * TAU));
const disc = (z, r, cls) => { const p = at(0, 0, z); return `<circle class="${cls}" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r)}"/>`; };

/** Pull a flat outline back from z0 to z1 and paint the sides you can see, far ones first. Light comes from the upper left. */
function sides(poly, z0, z1, tones, x = 0, y = 0) {
  return poly
    .map((p, i) => {
      const n = poly[(i + 1) % poly.length], dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1;
      return { p, n, nx: dy / l, ny: -dx / l, k: ((p[0] + n[0]) * B[0] + (p[1] + n[1]) * B[1]) / 2 };
    })
    .filter((e) => e.nx * B[0] + e.ny * B[1] > 0.0001)
    .sort((a, b) => a.k - b.k)
    .map(({ p, n, nx, ny }) => {
      const lit = -0.42 * nx - 0.9 * ny;
      const tone = tones[Math.min(tones.length - 1, Math.max(0, Math.floor(((1 - lit) / 1.75) * tones.length)))];
      return shape([at(x + p[0], y + p[1], z0), at(x + n[0], y + n[1], z0), at(x + n[0], y + n[1], z1), at(x + p[0], y + p[1], z1)], `${tone} sk`);
    })
    .join("");
}
const box = (x0, y0, x1, y1, z0, z1, [front, top, right]) =>
  shape([at(x0, y0, z0), at(x1, y0, z0), at(x1, y0, z1), at(x0, y0, z1)], top)
  + shape([at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), at(x1, y0, z1)], right)
  + shape([at(x0, y0, z0), at(x1, y0, z0), at(x1, y1, z0), at(x0, y1, z0)], front);

const PAINT = ["m0", "m1", "m2", "m3", "m3", "m4"], STEEL = ["m0", "m2", "m3", "m4", "m6"];

/* ---- what stands still ---- */
const R = 226, RIM = -34, SLOTS = 24, BORE = 134, AIR = 98, BARS = 20;

function bed() {
  const l = at(-196, BED, -44), b = at(-196, BED, 330);
  return `<path class="m5" d="M-34 ${FLOOR}H3000V3000H-34Z"/><path class="m4" d="M-34 ${FLOOR}H3000V${FLOOR - 7}H-28Z"/>`
    + `<path class="m3" d="M${pt(l)}L${pt(b)}H3000V${f(l[1])}Z"/><path class="m6" d="M${pt(l)}H3000V${FLOOR - 7}H${f(l[0])}Z"/><path class="m4" d="M${pt(l)}H3000v9H${f(l[0])}Z"/>`;
}

function body() {
  const gear = Array.from({ length: 46 }, (_, i) => [[0, 208], [0.5, 208], [0.5, R], [1, R]].map(([u, r]) => polar(r, ((i + u) / 46) * TAU))).flat();
  let out = "";
  for (const z of [190, 6]) for (const s of [-1, 1]) {
    const left = s < 0, p = at(s * 186, 236, z + 28);
    out += box(left ? -206 : 92, 236, left ? -92 : 206, BED, z, z + 56, ["m2", "m1", "m4"]) + box(left ? -168 : 108, 150, left ? -108 : 168, 238, z + 8, z + 46, ["m3", "m2", "m4"])
      + `<ellipse class="m6" cx="${f(p[0])}" cy="${f(p[1])}" rx="13" ry="5"/>`;
  }
  // fan cowl at the back, then the ribbed body
  out += sides(ring(204, 120), 246, 312, PAINT) + sides(ring(206, 120), 226, 250, ["m6"]);
  out += range(7, (i) => { const q = polar(204, -1.5 + i * 0.27); return stroke(`M${pt(at(q[0], q[1], 260))}L${pt(at(q[0], q[1], 300))}`, "m6", 6); });
  out += sides(gear, -10, 238, PAINT);
  // lifting eye, terminal box and its cable
  const eye = at(-6, -243, 26), g = at(58, -226, 126);
  out += `<circle cx="${f(eye[0])}" cy="${f(eye[1])}" r="17" fill="none" stroke="var(--m1)" stroke-width="10"/>` + box(-22, -230, 10, -216, 14, 38, ["m2", "m0", "m4"]);
  out += box(-58, -250, 58, -204, 74, 176, ["m2", "m0", "m4"]) + box(-66, -261, 66, -247, 66, 184, ["m1", "m0", "m3"]);
  out += `<path d="M${f(g[0] - 4)} ${f(g[1])}h30c70 0 120 30 150 90s60 300 90 400s40 500 50 1400" fill="none" stroke="var(--m6)" stroke-width="20"/><rect class="m2" x="${f(g[0] - 6)}" y="${f(g[1] - 16)}" width="26" height="32" rx="4"/>`;
  // front flange, open in the middle
  const c = at(0, 0, RIM), circle = (r) => `M${f(c[0] - r)} ${f(c[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  out += sides(ring(R, 140), RIM, -10, PAINT) + `<path class="m0" fill-rule="evenodd" d="${circle(R)}${circle(189)}"/><clipPath id="mx-hole"><path d="${circle(189)}"/></clipPath>`;
  out += range(8, (i) => { const p = at(...polar(207, (i + 0.5) * (TAU / 8)), RIM); return `<circle class="m3" cx="${f(p[0])}" cy="${f(p[1])}" r="9"/><circle class="m6" cx="${f(p[0])}" cy="${f(p[1])}" r="6"/>`; });
  return out;
}

/* ---- inside: steel, copper, field, rotor ---- */
/** Each coil leaves one slot, swings out and dives into another nearly a quarter turn on, so they overlap like a basket. */
function endTurn(i, z) {
  const a0 = (i / SLOTS) * TAU, span = (5 / SLOTS) * TAU, o = at(0, 0, z);
  const pts = Array.from({ length: 15 }, (_, j) => {
    const u = j / 14, q = polar(152 + 27 * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7 - 2 * u, a0 + span * u);
    return [o[0] + q[0], o[1] + q[1]];
  });
  return `M${pts.map(pt).join("L")}`;
}
/** One pole of the field. It is as thick as the field is strong: cos(2a) round the gap. */
function pole(k) {
  const angle = (i) => k * (TAU / 4) - TAU / 8 + ((TAU / 4) * i) / 24, steps = Array.from({ length: 25 }, (_, i) => i);
  const outer = steps.map((i) => polar(BORE - 2, angle(i)));
  const inner = steps.reverse().map((i) => polar(BORE - 2 - 32 * Math.abs(Math.cos(2 * angle(i))), angle(i)));
  return `<path class="${k % 2 ? "south" : "north"}" d="M${[...outer, ...inner].map(pt).join("L")}Z"/>`
    + `<text class="pole" transform="rotate(${k * 90}) translate(${BORE - 18} 0) rotate(90)" text-anchor="middle" dy=".36em">${k % 2 ? "S" : "N"}</text>`;
}
function inside() {
  const core = disc(RIM, 200, "m6") + disc(0, 196, "m3") + disc(0, 160, "m4")
    + range(SLOTS, (i) => `<rect class="cu" data-k="${i}" x="${BORE + 2}" y="-9" width="26" height="18" rx="4" transform="translate(${C}) rotate(${f((i / SLOTS) * 360)})"/>`);
  const coils = range(SLOTS, (i) => stroke(endTurn(i, 0), "copper-dark", 15))
    + range(SLOTS, (i) => `${stroke(endTurn(i, -14), "copper-dark", 15)}<path class="cu is-line" data-k="${i}" d="${endTurn(i, -14)}" fill="none" stroke-width="10" stroke-linecap="round"/>`);
  const bars = range(BARS, (i) => `<rect class="rotor-bar" x="71" y="-6.5" width="19" height="13" rx="6" transform="rotate(${(i * 360) / BARS})"/>`);
  return `<g clip-path="url(#mx-hole)">${core}${disc(0, BORE, "m6")}<g transform="translate(${C})"><g data-p="field">${range(4, pole)}</g></g>${coils}</g>`
    + `<g transform="translate(${C})"><circle class="m4" r="${AIR - 3}"/><g data-p="rotorBox"><circle class="endring" r="${AIR - 3}"/><circle class="m7" r="68"/><path data-p="wedge"/>`
    + `<g data-p="rotor">${bars}<rect class="m0" x="18" y="-5" width="54" height="10"/></g></g></g>`;
}

/* ---- shaft, drum, rope ---- */
const DRUM = 50, FLANGE = 70, NEAR = -392, FAR = -322;
const ropeX = at(0, 0, (NEAR + FAR) / 2)[0] - DRUM, ropeTop = at(0, 0, (NEAR + FAR) / 2)[1];
function drum() {
  const coil = range(7, (i) => { const p = at(0, 0, FAR + ((NEAR - FAR) * (i + 0.5)) / 7), c = (colour, w) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${DRUM - 5}" fill="none" stroke="var(--${colour})" stroke-width="${w}"/>`; return c("rope-dark", 13) + c("rope", 9); });
  const shaft = sides(ring(25, 48), FAR, -9, STEEL) + sides(ring(FLANGE, 90), FAR, FAR + 12, STEEL) + disc(FAR, FLANGE, "m2") + sides(ring(DRUM - 7, 60), NEAR, FAR, ["m4", "m6"]) + coil;
  const rope = [["ropeEdge", "rope-dark", 15], ["ropeFill", "rope", 11], ["ropeMarks", "rope-dark", 11]].map(([p, c, w]) => `<path data-p="${p}" stroke="var(--${c})" stroke-width="${w}" fill="none"/>`).join("");
  const wheel = sides(ring(FLANGE, 90), NEAR - 12, NEAR, STEEL)
    + `<g transform="translate(${pt(at(0, 0, NEAR - 12))})"><circle class="m0" r="${FLANGE}"/><circle class="m2" r="${FLANGE - 10}"/><g data-p="drum">${range(5, (i) => `<circle class="m6" r="10" cx="41" cy="0" transform="rotate(${i * 72 + 36})"/>`)}<rect class="m0" x="20" y="-4.5" width="49" height="9"/></g><circle class="m0" r="24"/></g>`
    + sides(ring(15, 40), NEAR - 24, NEAR - 12, STEEL) + disc(NEAR - 24, 15, "m0");
  return shaft + rope + wheel;
}

/* ---- things to hang, each drawn with its foot at 0, 0. n is the pull on the drum in N·m, close to the thing's weight in kg on a 10 cm drum. ---- */
const block = (x0, y0, x1, y1, z0, z1, tones) => box(x0 - C[0], y0 - C[1], x1 - C[0], y1 - C[1], z0, z1, tones);
const ANVIL = [[-52, -56], [34, -56], [34, -41], [15, -34], [12, -19], [30, -9], [30, 0], [-28, 0], [-28, -9], [-10, -19], [-13, -34], [-30, -42]];
export const THINGS = [
  { id: "bucket", name: "bucket of sand", n: 20, x: 252, w: 44, h: 54, art: () => '<path class="m1" d="M-25 -48L-19 -4A19 6 0 0 0 19 -4L25 -48Z"/><path class="m3" d="M8 -42L6 1A19 6 0 0 0 19 -4L25 -48Z"/><ellipse class="m0" cy="-48" rx="27" ry="9"/><ellipse cy="-48" rx="22" ry="6" fill="var(--rope)"/>' },
  { id: "crate", name: "crate", n: 50, x: 326, w: 72, h: 62, art: () => block(-36, -62, 36, 0, 0, 26, ["o2", "o1", "o3"]) + stroke("M-31 -57H31V-5H-31ZM-31 -5L31 -57", "copper-dark", 5) },
  { id: "anvil", name: "anvil", n: 110, x: 446, w: 66, h: 56, art: () => sides(ANVIL, 0, 22, ["m0", "m0", "m3", "m4"], -C[0], -C[1]) + shape(ANVIL, "m2") + '<path class="m3" d="M-28 -9H30V0H-28Z"/>' },
  { id: "safe", name: "safe", n: 150, x: 546, w: 76, h: 78, art: () => block(-32, -8, -18, 0, 2, 20, ["m4", "m4", "m4"]) + block(18, -8, 32, 0, 2, 20, ["m4", "m4", "m4"]) + block(-38, -78, 38, -7, 0, 32, ["m1", "m0", "m3"]) + stroke("M-30 -70H30V-15H-30Z", "m3", 4) + '<circle class="m6" cx="-7" cy="-43" r="14"/>' + stroke("M-7 -43V-52", "m0", 4) + stroke("M20 -52V-33", "m6", 6) },
  { id: "piano", name: "piano", n: 200, x: 672, w: 96, h: 90, art: () => block(-48, -90, 48, 0, 0, 30, ["o3", "o1", "cd"]) + stroke("M-38 -80H38V-58H-38Z", "copper-dark", 4) + block(-48, -46, 48, -35, -14, 0, ["o2", "m0", "cd"]) + stroke("M-46 -35V-2M33 -35V-2", "alt", 8) + range(11, (i) => `<path d="M${-52 + i * 8.6} -43.5l5 -1.6" stroke="var(--bc-ink)" stroke-width="3.4"/>`) },
];
/** The thing that weighs about this much, or null for next to nothing. */
export const fitting = (load) => (load < 1 ? null : THINGS.findLast((t) => t.n <= load)?.id ?? "bucket");

const shelf = () => `<g>${THINGS.map((t) => `<text data-p="w-${t.id}" x="${t.x + 6}" y="${FLOOR - 24 - t.h}" text-anchor="middle">${t.n}</text>`).join("")}</g><text data-p="hint"></text>`
  + THINGS.map((t) => `<g class="thing" data-p="t-${t.id}" data-id="${t.id}" role="button" tabindex="0" aria-label="Hang the ${t.name}, ${t.n} newton metres"><rect x="${-t.w / 2 - 10}" y="${-t.h - 34}" width="${t.w + 30}" height="${t.h + 40}" fill="transparent"/><g class="art">${t.art()}</g><rect class="focus" x="${-t.w / 2 - 8}" y="${-t.h - 12}" width="${t.w + 36}" height="${t.h + 18}" rx="8"/></g>`).join("")
  + '<g class="hanging" data-p="hanging" tabindex="0" role="slider" aria-orientation="vertical" aria-label="Load on the rope. Arrow keys pull it, Enter cuts it loose" aria-valuemin="0"><g data-p="hook"></g><text data-p="number" text-anchor="middle"></text><rect data-p="grab" fill="transparent"/><rect class="focus" data-p="grabFocus" rx="8"/></g><text data-p="pull" text-anchor="middle"></text>';

/* ---- colours of copper that carries current: 0 none, 1 most ---- */
const LEVELS = 8;
const COPPER = Array.from({ length: LEVELS + 1 }, (_, i) => (i < 4 ? `color-mix(in srgb, var(--alt) ${56 + i * 11}%, var(--bc-ink))` : `color-mix(in srgb, var(--alt) ${100 - (i - 4) * 13}%, #fff)`));
const BAR = Array.from({ length: LEVELS + 1 }, (_, i) => `color-mix(in srgb, var(--alt) ${Math.round((i / LEVELS) * 100)}%, var(--m6))`);

const TOP = 662, LOW = 742; // the foot of the load, from nothing to the heaviest
export const GROUND = FLOOR - 6, TRAVEL = LOW - TOP;
export const hookAt = (share) => [ropeX, TOP + TRAVEL * share];

/** Draws the motor into `svg` and returns what can change. */
export function createFigure(svg) {
  svg.innerHTML = bed() + body() + inside() + drum() + shelf() + '<g data-p="tags"></g>';
  const parts = Object.fromEntries([...svg.querySelectorAll("[data-p]")].map((n) => [n.dataset.p, n]));
  const cu = [...svg.querySelectorAll(".cu")].map((n) => ({ n, a: ((Math.floor(n.dataset.k / 2) * 2 + 0.5) / SLOTS) * TAU, key: n.classList.contains("is-line") ? "stroke" : "fill" }));
  const bars = [...svg.querySelectorAll(".rotor-bar")].map((n) => ({ n, key: "fill" }));
  const set = (p, attrs) => { for (const k in attrs) parts[p].setAttribute(k, attrs[k]); };
  const write = (p, text) => { if (parts[p].textContent !== text) parts[p].textContent = text; };
  const paint = (part, colours, v) => { const l = Math.round(Math.min(1, v) * LEVELS); if (part.l !== l) { part.l = l; part.n.style[part.key] = colours[l]; } };
  const deg = (a) => `rotate(${((a * 180) / Math.PI).toFixed(2)})`;
  const pitch = (TAU * DRUM) / 12;
  set("ropeMarks", { "stroke-dasharray": `5 ${f(pitch - 5)}` });
  const narrow = () => svg.getBoundingClientRect().width < 620;
  let unit = 1, powered = true, lamp = false;

  /** Names with a line to the part, kept readable at any size. */
  function tags() {
    const phone = narrow(), u = unit, x = phone ? -36 : -6, y1 = phone ? 50 : 92, y2 = phone ? 176 : 214;
    const p1 = at(...polar(117, (222 / 180) * Math.PI), 0), p2 = at(...polar(83, (196 / 180) * Math.PI), -9);
    const lead = (d) => `<path class="lead-under" d="${d}"/><path class="lead-line" d="${d}"/>`, dot = (p) => `<circle class="lead-dot" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(6 * u)}"/>`;
    parts.tags.innerHTML = `<text x="${x}" y="${y1}">${!powered ? "No field, supply off" : lamp ? "Field, frozen by the lamp" : "Turning field"}</text>${lead(`M${x + 2} ${y1 + 11 * u}h${f(104 * u)}L${pt(p1)}`)}${dot(p1)}`
      + `<text x="${x}" y="${y2}">Rotor</text>${lead(`M${x + 2} ${y2 + 11 * u}h${f(44 * u)}L${pt(p2)}`)}${dot(p2)}`;
  }

  return {
    parts,
    things: THINGS.map((t) => ({ ...t, node: parts[`t-${t.id}`] })),
    unit: () => unit,
    /** After a change of size. */
    fit() {
      svg.setAttribute("viewBox", narrow() ? "-44 8 786 816" : "-40 0 880 850");
      unit = 1 / (svg.getScreenCTM()?.a || 1);
      svg.style.setProperty("--u", unit);
      tags();
    },
    /** With the supply off there is no field and no current. */
    supply(on, lit) {
      if (on === powered && lit === lamp) return;
      powered = on; lamp = lit;
      parts.field.style.display = parts.wedge.style.display = on ? "" : "none";
      tags();
    },
    /** metal: of the rotor's end ring. out: 0 in place, 1 pulled out along the shaft. */
    rotor(metal, out) {
      svg.dataset.metal = metal;
      set("rotorBox", { transform: `translate(${f(B[0] * (-9 - 185 * out))} ${f(B[1] * (-9 - 185 * out))})` });
    },
    /** field: angle of the field. lost: how far the rotor is behind it. stator, bars: currents 0 to 1. lag: of the rotor current. */
    turn({ field, lost, stator, bars: amps, lag }) {
      const angle = field - lost, w = ((lost % TAU) + TAU) % TAU;
      set("field", { transform: deg(field) }); set("rotor", { transform: deg(angle) }); set("drum", { transform: deg(angle) });
      // Two slots side by side belong to one phase. The coils take turns, a quarter wave ahead of the field they make.
      for (const c of cu) paint(c, COPPER, (0.25 + 0.75 * stator) * Math.abs(Math.sin(2 * (c.a - field))) * (powered ? 1 : 0));
      bars.forEach((b, k) => paint(b, BAR, amps * Math.abs(Math.cos(2 * ((k * TAU) / BARS - lost) + lag))));
      set("wedge", { d: w < 0.01 ? "" : `M0 0L${pt(polar(64, angle))}A64 64 0 ${w > Math.PI ? 1 : 0} 1 ${pt(polar(64, angle + w))}Z` });
      set("ropeMarks", { "stroke-dashoffset": f((((angle * DRUM) % pitch) + pitch) % pitch) });
      parts.ropeMarks.style.display = lamp ? "none" : "";
    },
    /** share: load as part of the largest. sunk: 0 hanging, 1 on the floor. thing: on the hook. air: one on its way, { id, x, y }. */
    load({ share, sunk, label, thing, air, hint }) {
      const u = unit, x = ropeX, T = THINGS.find((t) => t.id === thing && air?.id !== t.id);
      const hang = hookAt(share)[1], b = T ? hang + (GROUND - hang) * sunk : hang;
      const high = Math.max(34, 27 * u), wide = Math.max(106, 46 * u), size = Math.max(23, 20 * u), top = b - (T ? T.h : 40) - 20, y = top - 8 - high;
      for (const t of THINGS) {
        const on = T === t, fly = air?.id === t.id;
        set(`t-${t.id}`, { transform: `translate(${f(fly ? air.x : on ? x : t.x)} ${f(fly ? air.y : on ? b : GROUND)})`, tabindex: on ? -1 : 0, "aria-hidden": on });
        parts[`t-${t.id}`].style.pointerEvents = on ? "none" : "";
        parts[`w-${t.id}`].style.display = on ? "none" : "";
      }
      const dx = 12 * B[0], dy = 12 * B[1];
      parts.hook.innerHTML = (T ? stroke(`M${f(x - T.w * 0.4 + dx)} ${f(b - T.h + dy + 2)}L${f(x)} ${f(top + 4)}L${f(x + T.w * 0.4 + dx)} ${f(b - T.h + dy + 2)}`, "rope", 5) : stroke(`M${f(x)} ${f(top + 4)}v14a10 10 0 1 1 -12 9`, "m0", 8))
        + `<circle cx="${f(x)}" cy="${f(top)}" r="8" fill="none" stroke="var(--m0)" stroke-width="6"/><rect class="m0" x="${f(x - wide / 2)}" y="${f(y)}" width="${f(wide)}" height="${f(high)}" rx="8"/>`;
      for (const p of ["ropeEdge", "ropeFill", "ropeMarks"]) set(p, { d: `M${f(x)} ${f(y + 4)}V${f(ropeTop)}` });
      write("number", u > 1.4 ? label : `${label} N·m`);
      parts.number.style.fontSize = `${size}px`;
      set("number", { x: f(x), y: f(y + high / 2 + size * 0.35) });
      const w = Math.max(T ? T.w + 30 : 0, wide);
      set("grab", { x: f(x - w / 2 - 8), y: f(y - 4), width: f(w + 22), height: f(b - y + 14) });
      set("grabFocus", { x: f(x - w / 2 - 6), y: f(y - 7), width: f(w + 16), height: f(b - y + 13) });
      write("pull", hint);
      set("pull", { x: f(x + 4), y: f(b + 30 * u > FLOOR ? FLOOR + 25 * u : b + 24 * u) });
      write("hint", u > 1.4 ? "Tap one to hang it" : "Tap one to hang it. Numbers are N·m.");
      set("hint", { x: u > 1.4 ? 300 : 228, y: f(FLOOR + 25 * u) });
    },
  };
}
