import test from "node:test";
import assert from "node:assert/strict";
import { AMP, bestLoad, coreAmps, CORE, efficiency, flux, matched, UNIT } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("the speaker gets everything the primary takes, and most of it at a ratio of 10", () => {
  for (const r of [1, 4, 10, 25]) {
    const m = matched(r);
    near(m.vOut * m.iOut, m.watts);
    near(m.vOut / m.iOut, AMP.speaker);
    assert.ok(m.watts <= m.best + 1e-12);
  }
  near(matched(10).watts, 0.5);
  near(matched(10).seen, 800);
});

test("flux follows volts over hertz, as V = 4.44 f N phi says", () => {
  const phi = (v, f) => v / (((2 * Math.PI) / Math.SQRT2) * f); // the same N and area throughout
  for (const [v, f] of [[230, 50], [115, 60], [190, 40]]) near(flux(v, f) / CORE.rated, phi(v, f) / phi(230, 60));
  near(flux(230, 50), 1.8);
  near(coreAmps(1.5), 0.2);
  assert.ok(coreAmps(1.8) > 5 * coreAmps(1.5));
  near(coreAmps(-1.8), -coreAmps(1.8));
});

test("efficiency peaks where the copper loss equals the core loss", () => {
  near(bestLoad(), 0.5);
  near(efficiency(0.5), 50000 / 50800);
  for (let x = 0.01; x < 1.5; x += 0.01) assert.ok(efficiency(x) <= efficiency(bestLoad(UNIT)) + 1e-12);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(matched(2).watts < 0.95 * matched(2).best && matched(10).watts > 0.95 * matched(10).best);
  assert.ok(flux(230, 50) > 1.55 && flux(190, 50) < 1.55 && flux(190, 50) > 1.4);
  assert.ok(Math.abs(1 - bestLoad()) > 0.03);
});
