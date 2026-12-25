import test from "node:test";
import assert from "node:assert/strict";
import { alongTheWay, drop, rebase, shares, shortCircuit } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("with matching bases the transformer disappears", () => {
  const [a, b, c] = alongTheWay(132).map((p) => p.share);
  near(a, 1); near(b, 1); near(c, 0.95);
  assert.ok(Math.abs(alongTheWay(220)[1].share - 1) > 0.3);
});

test("sharing agrees with the impedances written on one base", () => {
  const a = { mva: 100, percent: 12 };
  const b = { mva: 50, percent: 8 };
  const [x, y] = shares(120, a, b);
  near(x.mva + y.mva, 120);
  // side by side they lose the same voltage: load × impedance on a common base is equal
  near(x.mva * rebase(a.percent, 100, 100), y.mva * rebase(b.percent, 50, 100));
  const [p, q] = shares(150, a, { mva: 50, percent: 12 });
  near(p.used, 1); near(q.used, 1);
});

test("percent impedance: short-circuit current and voltage drop pull opposite ways", () => {
  near(shortCircuit(10), 10);
  near(drop(10), 6.297, 0.01); // about X sin φ, plus a little
  for (const p of [3, 8, 15]) assert.ok(shortCircuit(p) > shortCircuit(p + 1) && drop(p) < drop(p + 1));
});

test("each goal starts unmet and can be met", () => {
  const used = (pc) => Math.max(...shares(150, { mva: 100, percent: 12 }, { mva: 50, percent: pc }).map((s) => s.used));
  assert.ok(used(5) > 1.03 && used(12) <= 1.03);
  const ok = (p) => shortCircuit(p) <= 12 && drop(p) <= 6;
  assert.ok(!ok(4) && ok(9) && !ok(14));
});
