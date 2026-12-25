import test from "node:test";
import assert from "node:assert/strict";
import { LINE, along, atEnd, build, echo, stairs } from "./maths.js";

const near = (got, want, tol = 1e-9) => assert.ok(Math.abs(got - want) <= tol, `got ${got}, want ${want}`);

test("power is shared between the echo and the end", () => {
  for (const r of [10, 200, 400, 900, 5000]) {
    near(1 / LINE.z, echo(r) ** 2 / LINE.z + atEnd(r) ** 2 / r);
    near(1 + echo(r), atEnd(r));
  }
  near(echo(LINE.z), 0);
  near(atEnd(1e12), 2, 1e-6);
  near(atEnd(0), 0);
});

test("the voltage at the end is the surge plus its echo", () => {
  const t = LINE.km / LINE.speed;
  near(along(LINE.km, t, 1200), atEnd(1200));
  near(along(150, 500, 1200), 1);
  near(along(150, 1500, 1200), echo(1200));
});

test("the open end settles at 1 V, and does so at once with a matched source", () => {
  for (const rs of [5, 20, 100, 200]) near(build(rs, 400), 1, 1e-6);
  near(build(50, 1), 1);
  near(build(0, 1), 2);
  near(build(0, 2), 0);
  assert.equal(stairs(10).at(-1)[0], 16);
});

test("each goal starts unmet and can be met", () => {
  assert.ok(Math.abs(echo(2000)) > 0.04 && Math.abs(echo(400)) < 0.04);
  assert.ok(atEnd(800) > 1 / 3 && atEnd(60) <= 1 / 3);
  const over = (rs) => Math.max(...stairs(rs).map((p) => p[1]));
  const slow = (rs) => build(rs, 1) < 0.9;
  assert.ok(over(10) > 1.1 && over(50) <= 1.1 && !slow(50) && slow(120));
});
