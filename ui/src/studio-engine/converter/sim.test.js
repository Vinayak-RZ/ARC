import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, formula, hold, met, period, pulseFormula, settle, start, step } from "./sim.js";

const base = { vin: 12, l: 100e-6, c: 100e-6, r: 10, fs: 50000 };
const near = (got, want, share) => assert.ok(Math.abs(got / want - 1) < share, `${got} is not ${want}`);

test("settled, each converter agrees with its formula and ripple", () => {
  for (const [topology, vo, dv, di] of [["buck", 4.8, 0.0144, 0.576], ["boost", 20, 0.16, 0.96], ["buck-boost", 8, 0.064, 0.96]]) {
    const p = { ...base, topology };
    const { last } = settle(p, 0.4);
    near(last.v, formula(p, 0.4), 0.01);
    near(last.v, vo, 0.01);
    near(last.ripple, dv, 0.1);
    near(last.iRipple, di, 0.02);
    assert.equal(last.stops, false);
  }
});

test("a light load makes the current stop, and the output rises above the formula", () => {
  const p = { ...base, topology: "buck", r: 200 };
  const { last } = settle(p, 0.4);
  assert.equal(last.stops, true);
  assert.ok(last.v > 5.5);
});

test("from rest the output overshoots, then settles: a transient the formulas do not have", () => {
  const p = { ...base, topology: "buck" };
  const s = start();
  let top = 0;
  for (let n = 0; n < 2000; n += 1) top = Math.max(top, period(s, p, 0.4).v);
  assert.ok(top > 7 && top < 9.6, String(top));
  near(period(s, p, 0.4).v, 4.8, 0.01);
});

test("feedback holds the target when the load doubles", () => {
  for (const topology of ["buck", "boost", "buck-boost"]) {
    const p = { ...base, topology };
    const target = topology === "buck" ? 5 : topology === "boost" ? 20 : 8;
    const s = start();
    let duty = 0.4, reading = period(s, p, duty);
    for (let n = 0; n < 6000; n += 1) { reading = period(s, p, duty); duty = hold(duty, target, reading.v, p.vin); }
    near(reading.v, target, 0.01);
    const heavy = { ...p, r: 5 };
    for (let n = 0; n < 6000; n += 1) { reading = period(s, heavy, duty); duty = hold(duty, target, reading.v, p.vin); }
    near(reading.v, target, 0.01);
  }
});

test("the diode never lets current run backwards", () => {
  const s = start();
  for (let n = 0; n < 200000; n += 1) assert.ok(step(s, { ...base, topology: "boost", r: 500 }, 0.2).i >= 0);
});

test("every game can be won with the parts on the page", () => {
  const wins = { phone: 5 / 12, strip: 0.5, amp: 9 / 21 };
  for (const m of MISSIONS) {
    const p = { ...base, topology: m.topology, c: 470e-6 };
    assert.ok(met(m, m.topology, settle(p, wins[m.id]).last), m.id);
    assert.ok(!met(m, m.topology, settle(p, 0.2).last), m.id);
  }
});

test("a slow swing is not mistaken for the steady state", () => {
  const p = { topology: "buck-boost", vin: 4, l: 192e-6, c: 563e-6, r: 19, fs: 200000 };
  near(settle(p, 0.69).last.v, formula(p, 0.69), 0.005);
});

test("the switch keeps time over a very long run", () => {
  const p = { ...base, topology: "buck" };
  const s = start();
  for (let n = 0; n < 150000; n += 1) period(s, p, 0.4, 100);
  near(period(s, p, 0.4, 100).v, 4.8, 0.002);
});

test("the strip game accepts half duty", () => {
  const m = MISSIONS.find((x) => x.id === "strip");
  assert.ok(met(m, "boost", settle({ ...base, topology: "boost" }, 0.5).last));
});

test("short pulses at a light load still settle where the exact formula says", () => {
  const p = { topology: "boost", vin: 27.469, l: 5.36e-6, c: 15.76e-6, fs: 14019, r: 128.4 };
  near(settle(p, 0.53785).last.v, pulseFormula(p, 0.53785), 0.01);
  for (const topology of ["buck", "boost", "buck-boost"]) {
    const light = { ...base, topology, l: 8e-6, r: 300 };
    const { last } = settle(light, 0.4);
    assert.equal(last.stops, true);
    near(last.v, pulseFormula(light, 0.4), 0.01);
  }
});
