/** A 300 km line of 400 ohms surge impedance. The surge covers 0.3 km each microsecond, the speed of light. */
export const LINE = { z: 400, km: 300, speed: 0.3 };
const WIDTH = 60; // km, the length of the surge itself

/** Share of a surge that comes back from an end resistor `r`, and what the end itself sees. */
export const echo = (r, z = LINE.z) => (r - z) / (r + z);
export const atEnd = (r, z = LINE.z) => (2 * r) / (r + z);

/** The surge's own shape: a smooth hump whose middle is at `c`. */
const hump = (x, c) => (Math.abs(x - c) < WIDTH / 2 ? 0.5 * (1 + Math.cos((2 * Math.PI * (x - c)) / WIDTH)) : 0);
/** Voltage along the line `t` microseconds after the surge starts, counting the first echo. */
export function along(x, t, r) {
  const front = LINE.speed * t;
  return hump(x, front) + echo(r) * hump(x, 2 * LINE.km - front);
}

/** Voltage at the open far end of a short track after its `n`th arrival. A 1 V step is fed through `rs` ohms into `z` ohms. */
export function build(rs, n, z = 50) {
  const back = (rs - z) / (rs + z);
  let v = 0;
  for (let k = 0; k < n; k += 1) v += 2 * (z / (z + rs)) * back ** k;
  return v;
}
/** The same as a staircase [time, volts], where one trip along the track is 1 ns. */
export function stairs(rs, end = 16) {
  const pts = [[0, 0]];
  for (let n = 1; 2 * n - 1 <= end; n += 1) pts.push([2 * n - 1, build(rs, n - 1)], [2 * n - 1, build(rs, n)]);
  return [...pts, [end, pts.at(-1)[1]]];
}
