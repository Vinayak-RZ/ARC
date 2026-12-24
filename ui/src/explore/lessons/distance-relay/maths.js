// A distance relay at km 0 of a line fed from one end. Impedances are [R, X] in ohms, primary side.

export const size = ([r, x]) => Math.hypot(r, x);
export const angle = ([r, x]) => (Math.atan2(x, r) * 180) / Math.PI;

/** What the relay works out from V ÷ I: the line up to the fault, plus any resistance in the arc. */
export const seen = (perKm, km, arc = 0) => [perKm[0] * km + arc, perKm[1] * km];

/** Voltage (V) and current (A) at the relay for a solid fault. source: ohms behind the relay, at the line's angle. */
export function reading({ kV, perKm }, km, source) {
  const z = size(perKm) * km;
  const amps = (kV * 1000) / Math.sqrt(3) / (source + z);
  return { amps, volts: amps * z };
}

/** The mho circle: it passes through the relay at 0 and reaches `reach` ohms along the line's angle. */
export function circle(perKm, reach) {
  const s = reach / size(perKm) / 2;
  return { c: [perKm[0] * s, perKm[1] * s], r: reach / 2 };
}

/** True when z is inside the circle. On the edge the relay does not act. */
export function inside(perKm, reach, z) {
  const { c, r } = circle(perKm, reach);
  return Math.hypot(z[0] - c[0], z[1] - c[1]) < r - 1e-9;
}

/** The first zone that sees z (1, 2 or 3), or 0 when none does. zones: reaches in km. */
export const zoneOf = (perKm, zones, z) => zones.findIndex((km) => inside(perKm, km * size(perKm), z)) + 1;

/** The most arc resistance a circle can take for a fault at km and still see it. */
export function arcRoom(perKm, reach, km) {
  const { c, r } = circle(perKm, reach);
  const [x0, y0] = seen(perKm, km);
  const half = r * r - (y0 - c[1]) ** 2;
  return half <= 0 ? 0 : Math.max(0, c[0] + Math.sqrt(half) - x0);
}
