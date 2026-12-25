import test from "node:test";
import assert from "node:assert/strict";
import { size } from "../spinning-arrows/maths.js";
import { FAULTS, GRID, earthed, mix, split } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);
const same = (a, b) => a.flat().forEach((v, i) => near(v, b.flat()[i]));

test("splitting and mixing undo each other, for any three arrows", () => {
  for (const lines of [[[1, 0], [0.3, -2], [-1, 0.4]], [[0, 0], [5, 1], [2, 2]], mix([1, 0], [0.3, 0], [0.2, 0])]) same(mix(...split(lines)), lines);
  same(split(mix([1, 0], [0.3, 0.1], [0, 0.2])), [[1, 0], [0.3, 0.1], [0, 0.2]]);
});

test("each fault uses the ingredients the lesson says", () => {
  const sizes = (f) => split(FAULTS[f]).map(size);
  const [t1, t2, t0] = sizes("three"); near(t1, 1); near(t2, 0); near(t0, 0);
  const [p1, p2, p0] = sizes("pair"); near(p1, 0.5); near(p2, 0.5); near(p0, 0);
  const [e1, e2, e0] = sizes("earth"); near(e1, 1 / 3); near(e2, 1 / 3); near(e0, 1 / 3);
});

test("an earth fault: the touched line is at zero, and the others rise from 1 to 1.73 times", () => {
  for (const r of [0, 1, 4, 20]) near(size(earthed(r).lines[0]), 0, 1e-9);
  near(size(earthed(0).lines[1]), 1);
  near(size(earthed(1e6).lines[1]), Math.sqrt(3), 1e-5);
  near(earthed(0).amps, GRID.volts / GRID.x, 1e-6);
  near(earthed(1e4).amps, GRID.volts / 1e4, 1e-6);
});

test("the resistor goal starts unmet and can be met", () => {
  const ok = (r) => earthed(r).amps >= 1000 && earthed(r).amps <= 2000;
  assert.ok(!ok(0) && ok(4) && !ok(10));
});
