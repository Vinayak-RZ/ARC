/** Where a load sits on the chart, as a share of the radius, and which load a point stands for. Ohms. */
export function toPoint(re, im, z0) {
  const [r, x] = [re / z0, im / z0];
  const d = (r + 1) ** 2 + x * x;
  return [(r * r + x * x - 1) / d, (2 * x) / d];
}
export function toLoad(gr, gi, z0) {
  const size = Math.hypot(gr, gi);
  const [a, b] = size > 0.995 ? [(gr * 0.995) / size, (gi * 0.995) / size] : [gr, gi];
  const d = (1 - a) ** 2 + b * b;
  return [(z0 * (1 - a * a - b * b)) / d, (z0 * 2 * b) / d];
}
