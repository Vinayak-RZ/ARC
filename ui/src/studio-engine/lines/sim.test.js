import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, reflection, size, solve, waves } from "./sim.js";

const base = { r: 100, x: 50, z0: 50, stub: false, at: 0.1, length: 0.1 };
const near = (got, want, by = 1e-9) => assert.ok(Math.abs(got - want) <= by, `${got} is not ${want}`);

test("the reflection and standing wave ratio match the server's smith model", () => {
  const g = reflection(100, 50, 50);
  near(g[0], 0.4);
  near(g[1], 0.2);
  near(solve(base).vswr, 2.618, 0.001);
  near(solve({ ...base, r: 50, x: 0 }).back, 0);
  near(solve({ ...base, r: 0, x: 0 }).back, 1);
});

test("the standing wave swings between 1 plus and 1 minus the reflection", () => {
  const s = solve(base);
  const heights = Array.from({ length: 2000 }, (_, k) => { const w = waves(base, s, k / 2000); return size([w.out[0] + w.home[0], w.out[1] + w.home[1]]); });
  near(Math.max(...heights), 1 + s.back, 1e-5);
  near(Math.min(...heights), 1 - s.back, 1e-5);
});

test("with a stub the voltage is continuous at the joint and no power is lost", () => {
  for (const [at, length] of [[0.05, 0.1], [0.2, 0.33], [0.4, 0.45]]) {
    const p = { ...base, stub: true, at, length };
    const s = solve(p);
    const sum = (d) => { const w = waves(p, s, d); return [w.out[0] + w.home[0], w.out[1] + w.home[1]]; };
    near(size(sum(at - 1e-9)), size(sum(at + 1e-9)), 1e-6);
    near(size(s.scale) ** 2 * (1 - size(s.load) ** 2), s.power, 1e-9);
  }
});

test("every game can be won, and none is won at its start", () => {
  let best = { back: 1 };
  for (let a = 0; a <= 0.5; a += 0.005) for (let l = 0.01; l < 0.5; l += 0.005) {
    const p = { ...base, stub: true, at: Number(a.toFixed(3)), length: Number(l.toFixed(3)) };
    const { back } = solve(p);
    if (back < best.back) best = { back, p };
  }
  assert.ok(best.back < 0.05, String(best.back));
  const wins = { quiet: { r: 50, x: 0 }, stub: { at: best.p.at, length: best.p.length }, mirror: { r: 0 } };
  for (const m of MISSIONS) {
    const start = { ...base, stub: m.stub, ...m.start };
    assert.ok(!m.check(start, solve(start)), `${m.id} at the start`);
    const won = { ...start, ...wins[m.id] };
    assert.ok(m.check(won, solve(won)), m.id);
  }
});
