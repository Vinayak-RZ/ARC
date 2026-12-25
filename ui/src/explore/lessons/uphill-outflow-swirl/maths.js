/** Step 1: a hill, and a walker at HERE. Heights in metres, distances in units of 100 m. */
export const HERE = [1.2, -0.7];
export const height = (x, y) => 100 * Math.exp(-(x * x + 2 * y * y) / 4);
/** Slope in x and in y, metres of climb per 100 m walked. */
export const grad = (x, y) => [(-x / 2) * height(x, y), -y * height(x, y)];
export const slope = (deg) => {
  const [gx, gy] = grad(...HERE);
  const a = (deg * Math.PI) / 180;
  return gx * Math.cos(a) + gy * Math.sin(a);
};
export const STEEPEST = Math.hypot(...grad(...HERE));
export const UPHILL = ((Math.atan2(grad(...HERE)[1], grad(...HERE)[0]) * 180) / Math.PI + 360) % 360;

/** Step 2: water leaks from a crack at LEAK, 10 litres a second, and spreads evenly. The box is 1 wide. */
export const LEAK = { x: 1.3, y: 0, rate: 10 };
export const flow = (x, y) => {
  const [dx, dy] = [x - LEAK.x, y - LEAK.y];
  const r2 = Math.max(dx * dx + dy * dy, 1e-9);
  return [((LEAK.rate / (2 * Math.PI)) * dx) / r2, ((LEAK.rate / (2 * Math.PI)) * dy) / r2];
};
/** Flow through each side of the box centred at (x, y), litres a second, positive outwards: right, top, left, bottom. */
export function sides(x, y, half = 0.5) {
  const seen = (ax, ay, bx, by) => { // the share of the leak's full turn that this side covers
    const [px, py, qx, qy] = [ax - LEAK.x, ay - LEAK.y, bx - LEAK.x, by - LEAK.y];
    return (LEAK.rate / (2 * Math.PI)) * Math.atan2(px * qy - py * qx, px * qx + py * qy);
  };
  const [l, r, b, t] = [x - half, x + half, y - half, y + half];
  return [seen(r, b, r, t), seen(r, t, l, t), seen(l, t, l, b), seen(l, b, r, b)];
}
export const outflow = (x, y) => sides(x, y).reduce((a, s) => a + s, 0);

/** Step 3: a river 2 wide, 1.5 m/s in the middle and still at the banks. y runs from -1 to 1. */
export const river = (y) => 1.5 * (1 - y * y);
export const curl = (y) => 3 * y;
