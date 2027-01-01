/**
 * The pencil box of the Machines pages: oblique projection in plain SVG strings. Every face that looks at you is true
 * to shape, and depth runs up to the right. z grows away from you.
 */
export const TAU = Math.PI * 2;
export const C = [412, 336]; // the middle of the shaft
export const B = [0.84, -0.27]; // one unit of depth on the page
export const FLOOR = 754, BED = 262;

export const at = (x, y, z) => [C[0] + x + B[0] * z, C[1] + y + B[1] * z];
export const f = (n) => n.toFixed(1);
export const pt = (p) => `${f(p[0])} ${f(p[1])}`;
export const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
export const range = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");
export const shape = (pts, cls) => `<path class="${cls}" d="M${pts.map(pt).join("L")}Z"/>`;
export const stroke = (d, colour, w) => `<path d="${d}" fill="none" stroke="var(--${colour})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const ring = (r, n = 96) => Array.from({ length: n }, (_, i) => polar(r, (i / n) * TAU));
export const disc = (z, r, cls) => { const p = at(0, 0, z); return `<circle class="${cls}" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r)}"/>`; };

/** Pull a flat outline back from z0 to z1 and paint the sides you can see, far ones first. Light comes from the upper left. */
export function sides(poly, z0, z1, tones, x = 0, y = 0) {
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
export const box = (x0, y0, x1, y1, z0, z1, [front, top, right]) =>
  shape([at(x0, y0, z0), at(x1, y0, z0), at(x1, y0, z1), at(x0, y0, z1)], top)
  + shape([at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), at(x1, y0, z1)], right)
  + shape([at(x0, y0, z0), at(x1, y0, z0), at(x1, y1, z0), at(x0, y1, z0)], front);

export const PAINT = ["m0", "m1", "m2", "m3", "m3", "m4"], STEEL = ["m0", "m2", "m3", "m4", "m6"];

/** The bench the machines stand on. */
export function bed() {
  const l = at(-196, BED, -44), b = at(-196, BED, 330);
  return `<path class="m5" d="M-34 ${FLOOR}H3000V3000H-34Z"/><path class="m4" d="M-34 ${FLOOR}H3000V${FLOOR - 7}H-28Z"/>`
    + `<path class="m3" d="M${pt(l)}L${pt(b)}H3000V${f(l[1])}Z"/><path class="m6" d="M${pt(l)}H3000V${FLOOR - 7}H${f(l[0])}Z"/><path class="m4" d="M${pt(l)}H3000v9H${f(l[0])}Z"/>`;
}
/** Four feet under a round machine of radius 226. */
export function feet() {
  let out = "";
  for (const z of [190, 6]) for (const s of [-1, 1]) {
    const left = s < 0, p = at(s * 186, 236, z + 28);
    out += box(left ? -206 : 92, 236, left ? -92 : 206, BED, z, z + 56, ["m2", "m1", "m4"]) + box(left ? -168 : 108, 150, left ? -108 : 168, 238, z + 8, z + 46, ["m3", "m2", "m4"])
      + `<ellipse class="m6" cx="${f(p[0])}" cy="${f(p[1])}" rx="13" ry="5"/>`;
  }
  return out;
}

/** Colours of copper that carries current: 0 none, 1 most. */
export const LEVELS = 8;
export const COPPER = Array.from({ length: LEVELS + 1 }, (_, i) => (i < 4 ? `color-mix(in srgb, var(--alt) ${56 + i * 11}%, var(--bc-ink))` : `color-mix(in srgb, var(--alt) ${100 - (i - 4) * 13}%, #fff)`));

/** A resistor and a coil in a circuit, `l` long, as the next piece of a path. dx, dy: which way it goes. */
export const zig = (l, dx, dy) => Array.from({ length: 6 }, (_, i) => { const s = i % 2 ? 11 : -11; return `l${dx * (l / 12) + dy * s} ${dy * (l / 12) + dx * s}l${dx * (l / 12) - dy * s} ${dy * (l / 12) - dx * s}`; }).join("");
export const coil = (l, dx, dy) => `a${l / 8} ${l / 8} 0 0 1 ${(dx * l) / 4} ${(dy * l) / 4}`.repeat(4);

/** A name with a line to its part at `p`. `run`: how far the line goes level first. `u`: page units in one pixel. */
export function lead(words, x, y, run, p, u) {
  const d = `M${x + 2} ${y + 11 * u}h${f(run * u)}L${pt(p)}`;
  return `<text x="${x}" y="${y}">${words}</text><path class="lead-under" d="${d}"/><path class="lead-line" d="${d}"/><circle class="lead-dot" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(6 * u)}"/>`;
}

/* ---- things that are switched on and off, hanging on a wire along the bench ---- */
export const WIRE = 626;
export const socket = (id, x, art, w = 92) => `<g class="load" data-id="${id}" transform="translate(${x} ${WIRE})" role="button" tabindex="0"><rect x="-47" y="-14" width="${w + 2}" height="140" fill="transparent"/>${art}`
  + `<circle class="m0" r="5.5"/><circle class="m0" cy="30" r="5.5"/><path class="lever" d="M0 30V2"/><rect class="focus" x="-46" y="-13" width="${w}" height="138" rx="8"/></g>`;
/** Shows whether it is on, to the eye and to a screen reader. */
export function setSocket(n, name, on) {
  n.classList.toggle("is-on", on);
  n.setAttribute("aria-pressed", on);
  n.setAttribute("aria-label", `${name[0].toUpperCase()}${name.slice(1)}, ${on ? "on" : "off"}`);
}
/** items: { id: node }. A tap, Enter or the space bar switches one. */
export function onPress(items, press) {
  for (const [id, n] of Object.entries(items)) {
    n.addEventListener("click", () => press(id));
    n.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(id); } });
  }
}
