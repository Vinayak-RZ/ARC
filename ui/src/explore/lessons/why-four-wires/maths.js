const W50 = 2 * Math.PI * 50;
const E0 = 8.854e-12;

/** Reactance of one phase in ohms per km: wires `apart` metres from each other, each acting like a tube of radius `gmr` metres. */
export const reactance = (apart, gmr) => W50 * 2e-7 * Math.log(apart / gmr) * 1000;
/** A solid round wire acts like a thin tube of 0.7788 of its radius, because some of the field is inside it. */
export const inside = (r) => 0.7788 * r;

/** Step 1: a 400 kV line with one wire of 16 mm radius per phase. The air needs 7 m here. */
export const WIRE = 0.016;
export const SAFE = 7;
export const spaced = (apart) => reactance(apart, inside(WIRE));

/** Step 2: a 765 kV line, 14 m between phases. The same aluminium (a 32 mm radius) is split into n wires 45 cm apart. */
export const BIG = { kv: 765, apart: 14, radius: 0.032, gap: 0.45 };
export function bundle(n) {
  const r = BIG.radius / Math.sqrt(n);
  const ring = n > 1 ? BIG.gap / (2 * Math.sin(Math.PI / n)) : 0; // radius of the circle the wires sit on
  const tube = (own) => (n > 1 ? (n * own * ring ** (n - 1)) ** (1 / n) : own); // the single tube that behaves the same
  const volts = BIG.kv / Math.sqrt(3); // kV to earth
  const mean = volts / (n * r * Math.log(BIG.apart / tube(r)));
  const field = (mean * (n > 1 ? 1 + ((n - 1) * r) / ring : 1)) / 100; // the strongest point, kV/cm
  const limit = 21.1 * 0.8 * (1 + 0.301 / Math.sqrt(r * 100)); // Peek's rule for a weathered wire, kV/cm
  return { r, ring, field, limit, buzz: field > limit, x: reactance(BIG.apart, tube(inside(r))) };
}

/** Step 3: a 400 kV circuit good for 1000 A. Capacitance per km in farads, overhead or as a cable. */
export const ROOM = 1000;
export const KINDS = { overhead: 12e-9, cable: 200e-9 };
export const charging = (kind, km) => W50 * KINDS[kind] * km * (400e3 / Math.sqrt(3));
export const useful = (kind, km) => Math.sqrt(Math.max(0, ROOM ** 2 - charging(kind, km) ** 2));
export const capacitance = (apart, tube) => ((2 * Math.PI * E0) / Math.log(apart / tube)) * 1000;
