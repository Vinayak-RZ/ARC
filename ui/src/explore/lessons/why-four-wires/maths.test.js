import test from "node:test";
import assert from "node:assert/strict";
import { BIG, KINDS, SAFE, bundle, capacitance, charging, inside, reactance, spaced, useful } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("reactance per km, against the form printed in line tables: 0.0628 ln(D/r') at 50 Hz", () => {
  near(reactance(1, 1 / Math.E), 0.062832, 1e-6);
  near(spaced(8), 0.062832 * Math.log(8 / 0.0124608), 1e-5);
  near(spaced(14) - spaced(7), 0.062832 * Math.log(2), 1e-6); // twice as far apart adds only 0.044
});

test("a bundle of 2, 3 and 4 against the usual formulas", () => {
  const d = BIG.gap;
  const own = (n) => inside(BIG.radius / Math.sqrt(n));
  near(bundle(2).x, reactance(14, Math.sqrt(own(2) * d)), 1e-9);
  near(bundle(3).x, reactance(14, Math.cbrt(own(3) * d * d)), 1e-9);
  near(bundle(4).x, reactance(14, 1.0905 * (own(4) * d ** 3) ** 0.25), 1e-5);
});

test("field at the surface of a single wire is V / (r ln(D/r))", () => {
  near(bundle(1).field, 765 / Math.sqrt(3) / (3.2 * Math.log(14 / 0.032)), 1e-9);
  assert.ok(bundle(1).field > bundle(2).field && bundle(3).field > bundle(4).field);
});

test("capacitances are of the right size, and charging current is wCV", () => {
  near(capacitance(11, 0.2) * 1e9, 13.9, 0.1); // a 400 kV bundle, nF per km
  assert.ok(KINDS.overhead < 14e-9);
  near(charging("cable", 50), 314.159 * 200e-9 * 50 * 230940, 1);
  near(useful("cable", 0), 1000, 1e-9);
});

test("each goal starts unmet and can be met", () => {
  const right = (d) => d >= SAFE && spaced(d) <= 0.402;
  assert.ok(!right(12) && right(7) && !right(6.5));
  assert.ok(bundle(1).buzz && bundle(2).buzz && !bundle(3).buzz && !bundle(4).buzz);
  assert.equal(useful("cable", 75), 0);
  assert.ok(useful("cable", 60) > 0 && useful("overhead", 150) > 980);
});
