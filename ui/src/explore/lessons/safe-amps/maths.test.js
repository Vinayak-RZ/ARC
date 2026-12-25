import test from "node:test";
import assert from "node:assert/strict";
import { CT, LIMIT, copy, error, kept, openWave, outside, seen, terminal } from "./maths.js";

const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("class 1 at 15 VA: 0.6 ohms outside at 5 A gives 1% error", () => {
  const metres = (0.6 - CT.meter) / CT.perMetre;
  near(CT.amps ** 2 * outside(metres), 15, 1e-9);
  near(error(metres), -1, 1e-9);
  near(kept(metres), 0.05, 1e-12);
});

test("the copy is perfect up to the limit factor and clipped above it", () => {
  near(seen(1), 1, 1e-6);
  near(seen(LIMIT), 1, 1e-6);
  assert.ok(seen(11) < 0.999 && seen(20) < 0.8 && seen(30) < seen(20));
  near(copy(20, Math.PI / 2 - 0.01), 20 * Math.sin(Math.PI / 2 - 0.01), 1e-9); // 20 (1 - cos) reaches 20 at a quarter turn
  assert.equal(copy(20, Math.PI / 2 + 0.01), 0);
  near(seen(20), Math.SQRT1_2, 1e-12); // so exactly half of the energy gets through
  for (const t of [11, 14, 30]) { // against adding up the copy itself
    let sum = 0;
    for (let i = 0; i < 20000; i += 1) sum += copy(t, ((i + 0.5) / 20000) * Math.PI) ** 2 / 10000;
    near(seen(t), Math.sqrt(sum) / t, 1e-3);
  }
});

test("the flux change over half a cycle is the same however hard the iron is driven", () => {
  const area = (amps) => {
    let s = 0;
    for (let i = 0; i < 40000; i += 1) s += openWave(amps, -Math.PI / 2 + ((i + 0.5) / 40000) * Math.PI) * (Math.PI / 40000);
    return s;
  };
  near(area(400), 2 * Math.SQRT2 * 40, 0.01);
  near(area(200), 2 * Math.SQRT2 * 40, 0.3);
  near(openWave(400, 0), terminal("open", 400), 1e-9);
  near(terminal("open", 400), 800, 1e-6);
});

test("each goal starts unmet and can be met", () => {
  const good = (m) => error(m) >= -1 && m >= 30;
  assert.ok(!good(80) && good(34) && !good(36));
  const most = (t) => t <= LIMIT && t >= 9.5;
  assert.ok(!most(20) && most(10));
  assert.ok(terminal("joined", 400) < 1 && terminal("open", 40) > 50);
});
