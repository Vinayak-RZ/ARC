import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIMITS, RPM, START, advance, at, free, holds, inertia, most, rush, sentDc, settle } from "./dc.js";

const reference = JSON.parse(readFileSync(new URL("./dc.reference.json", import.meta.url), "utf8"));
const near = (got, want, what, rel = 1e-6) => assert.ok(Math.abs(got - want) <= Math.max(1e-6, Math.abs(want) * rel), `${what}: ${got} is not ${want}`);
const run = (m, rpm, load, seconds, h = 1 / 60) => { let n = rpm; for (let t = 0; t < seconds; t += h) n = advance(m, n, load, h); return n; };

test("every settled number agrees with Arc's Python model", () => {
  assert.ok(reference.cases.length >= 6);
  for (const { set, want } of reference.cases) {
    const m = { ...START, ...set }, a = at(m, settle(m, m.t_load)), name = JSON.stringify(set);
    near(a.rpm, want.speed_rpm, `${name} speed`);
    near(a.amps, want.current_a, `${name} current`);
    near(a.back, want.back_emf_v, `${name} push back`);
    near(a.torque, want.torque_nm, `${name} pull`);
    near(a.taken, want.p_in_w, `${name} power in`);
    near(a.heat, want.heat_w, `${name} heat`);
    if (want.efficiency_pct === null) assert.equal(a.efficiency, null, name); else near(a.efficiency, want.efficiency_pct, `${name} efficiency`);
  }
});

test("the exact step is the same as adding up very small ones, from rest and after a change of voltage", () => {
  for (const [m, from, load] of [[START, 0, 50], [{ ...START, ra: 2.5 }, 0, 20], [{ ...START, v: 100 }, 1700, 110]]) {
    let w = from / RPM;
    for (let i = 0; i < 40000; i += 1) w = Math.max(0, w + ((at(m, w * RPM).torque - load) / inertia(load)) * 1e-5);
    near(run(m, from, load, 0.4 - 1e-9, 0.01), w * RPM, JSON.stringify(m), 1e-3);
  }
});

test("it arrives and stays, stands still under too much, and is never dragged backwards", () => {
  assert.equal(run(START, 0, 50, 6), settle(START, 50));
  const weak = { ...START, ra: 3 };
  near(most(weak), 88, "pull at standstill");
  assert.equal(holds(weak, 110), false);
  assert.equal(run(weak, free(weak), 110, 20), 0);
  assert.equal(at(weak, 0).amps, rush(weak));
});

test("slowed by voltage, it gives current back", () => {
  assert.ok(at({ ...START, v: 100 }, settle(START, 20)).amps < 0);
});

test("a motor sent from another page opens with its own values", () => {
  assert.deepEqual(sentDc({ kind: "dc", v: "110", ra: 0.25, kt: null, t_load: 400 }), { v: 110, ra: 0.25, kt: 1.2, t_load: 400 });
  assert.deepEqual(sentDc({ v: "abc", ra: 0 }), { ...START, t_load: 20, ra: LIMITS.ra[0] }); // no resistance at all would mean endless current
});
