import test from "node:test";
import assert from "node:assert/strict";
import { bode, closedLoopPoles, closedLoopStep, lead, margins, measure, pairStep, roots, series } from "./maths.js";

// Expected numbers come from the worked examples in the EET-123 notes and from closed-form theory.
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want}`);
const THREE = { num: [10], den: [1, 6, 11, 6] }; // 10/((s+1)(s+2)(s+3))

test("roots of a known cubic", () => {
  assert.deepEqual(roots([1, 6, 11, 6]).map((r) => Math.round(r[0])).sort(), [-1, -2, -3]);
});

test("a pole pair: overshoot depends on the angle, settling on the distance", () => {
  for (const [zeta, mp] of [[0.5, 16.3], [0.2, 52.7]]) {
    const wn = 4;
    const m = measure(pairStep(-zeta * wn, wn * Math.sqrt(1 - zeta * zeta), { tEnd: 12, points: 4000 }), 1);
    near(m.overshoot, mp, 0.1, `overshoot at zeta ${zeta}`);
  }
  near(pairStep(-2, 0, { tEnd: 1, points: 10 })[10][1], 1 - Math.exp(-2) * 3, 1e-9, "double real pole");
});

test("gain alone reaches the edge at K = 6, s = ±j√11", () => {
  const edge = closedLoopPoles(THREE, 6).filter((p) => p[1] > 0)[0];
  near(edge[0], 0, 1e-6, "real part");
  near(edge[1], Math.sqrt(11), 1e-6, "frequency");
  const m = margins(bode(THREE, 1, { points: 4000 }));
  near(m.gm, 6, 0.01, "gain margin");
  near(m.wp, Math.sqrt(11), 0.01, "phase crossover");
});

test("delay eats phase and leaves gain alone", () => {
  const g = { num: [1], den: [1, 1, 0] };
  const at = (delay) => margins(bode(g, 1, { delay, from: -2, points: 4000 }));
  near(at(0).pm, 51.8, 0.1, "no delay");
  assert.equal(at(0).gm, null);
  near(at(0.5).pm, 29.3, 0.1, "0.5 s delay");
  near(at(0.5).gm, 2.15, 0.01, "gain margin with delay");
  near(at(0.5).wg, at(0).wg, 1e-9, "crossover does not move");
});

test("the class lead design: 25° becomes about 62°", () => {
  const g = { num: [20], den: [1, 2, 0] };
  near(margins(bode(g, 1, { points: 4000 })).pm, 25.2, 0.1, "before");
  const after = margins(bode(series(g, { num: [0.36, 1], den: [0.06, 1] }), 1, { points: 4000 }));
  near(after.pm, 61.8, 0.1, "after");
  near(after.wg, 6.89, 0.02, "crossover");
  const d = lead(45, 6.7);
  const c = bode(d, 1, { from: Math.log10(6.7), to: Math.log10(6.7) + 1e-9, points: 1 })[0];
  near(((c.phase % 360) + 360) % 360, 45, 1e-6, "lead adds the phase asked for");
});

test("the simulated loop agrees with the exact answers", () => {
  // 4/(s(s+2)) with feedback is the pair zeta 0.5, wn 2.
  const sim = closedLoopStep({ num: [4], den: [1, 2, 0] }, 1, { tEnd: 8 });
  const exact = pairStep(-1, Math.sqrt(3), { tEnd: 8 });
  near(Math.max(...sim.map((p, i) => Math.abs(p[1] - exact[i][1]))), 0, 1e-6, "largest error");
  near(closedLoopStep(THREE, 1, { tEnd: 30 }).at(-1)[1], 10 / 16, 1e-4, "final value");
  // Exactly at the edge with a delay-free loop the swing neither grows nor dies.
  const edge = closedLoopStep(THREE, 6, { tEnd: 40, points: 4000 });
  const top = (a, b) => Math.max(...edge.filter((p) => p[0] >= a && p[0] < b).map((p) => p[1]));
  near(top(34, 40), top(20, 26), 0.005, "steady ringing");
});
