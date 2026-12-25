import test from "node:test";
import assert from "node:assert/strict";
import { HERE, LEAK, STEEPEST, UPHILL, curl, flow, grad, height, outflow, river, sides, slope } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const H = 1e-5;

test("the gradient is the slope measured by walking a tiny step", () => {
  const [x, y] = HERE;
  near(grad(x, y)[0], (height(x + H, y) - height(x - H, y)) / (2 * H), 1e-5);
  near(grad(x, y)[1], (height(x, y + H) - height(x, y - H)) / (2 * H), 1e-5);
});

test("steepest along the gradient, level across it, downhill behind it", () => {
  near(slope(UPHILL), STEEPEST, 1e-9);
  near(slope(UPHILL + 90), 0, 1e-9);
  near(slope(UPHILL + 180), -STEEPEST, 1e-9);
});

test("outflow is the whole leak if it is inside the box, and nothing if it is not (Gauss)", () => {
  near(outflow(LEAK.x, 0), LEAK.rate, 1e-9);
  near(outflow(LEAK.x + 0.3, 0.2), LEAK.rate, 1e-9);
  near(outflow(-1.5, 0), 0, 1e-9);
  // one side, against adding up the flow point by point
  let sum = 0;
  for (let i = 0; i < 2000; i += 1) sum += flow(-1, -0.5 + (i + 0.5) / 2000)[0] / 2000;
  near(sides(-1.5, 0)[0], sum, 1e-6);
});

test("curl of a flow along x is minus its change across y", () => {
  for (const y of [-0.8, 0, 0.5]) near(curl(y), -(river(y + H) - river(y - H)) / (2 * H), 1e-6);
});

test("each goal starts unmet and can be met", () => {
  const steep = (d) => slope(d) >= 0.995 * STEEPEST;
  assert.ok(!steep(20) && steep(Math.round(UPHILL)));
  const found = (x) => outflow(x, 0) > 5;
  assert.ok(!found(-1.5) && found(1.3));
  const still = (y) => Math.abs(curl(y)) < 0.1;
  assert.ok(!still(0.6) && still(0));
});
