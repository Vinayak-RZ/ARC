import test from "node:test";
import assert from "node:assert/strict";
import { around, between, each, gap } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("three equal phases give root 3 between any two", () => {
  near(between(120), 230 * Math.sqrt(3), 1e-9);
  near(between(180), 460, 1e-9);
  near(between(60), 230, 1e-9);
});

test("30 degrees apart leaves 51.8% of the voltage, and 60 degrees leaves all of it", () => {
  near(gap("Yyn0", 0), 0.5176, 1e-4);
  near(gap("Dyn1", 0), 1, 1e-12);
  near(gap("Dyn11", 5), 0.05, 1e-12);
  near(around("Yyn0", 0), 5.176, 1e-3);
});

test("two units in open delta carry 57.7% of what three did, not 66.7%", () => {
  near(each(2, 100 / Math.sqrt(3)), 100, 1e-9);
  near(each(3, 100), 100, 1e-12);
  // three units of 100 kVA carry 300; two in open delta carry root 3 times one
  near((Math.sqrt(3) * 100) / 300, 0.57735, 1e-5);
});

test("each goal starts unmet and can be met", () => {
  const v400 = (a) => Math.abs(between(a) - 400) < 2.5;
  assert.ok(!v400(60) && v400(120) && v400(121));
  const quiet = (g, e) => around(g, e) < 0.05;
  assert.ok(!quiet("Yyn0", 4) && !quiet("Yyn0", 0) && !quiet("Dyn11", 4) && quiet("Dyn11", 0));
  const most = (u, l) => u === 2 && each(u, l) <= 100 && l >= 55;
  assert.ok(!most(3, 90) && !most(2, 90) && most(2, 57) && !most(2, 58));
});
