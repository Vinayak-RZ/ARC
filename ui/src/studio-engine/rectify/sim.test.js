import test from "node:test";
import assert from "node:assert/strict";
import { MISSIONS, formula, solve } from "./sim.js";
import { voClosedForm } from "../labs/rectifier.js";

const base = { vrms: 230, f: 50, alpha: 0, r: 100, filter: "none", c: 1000e-6, l: 0.3 };
const near = (got, want, share, why = "") => assert.ok(Math.abs(got - want) <= share * Math.abs(want) + 0.5, `${why} ${got} is not ${want}`);
const LAB = { half: "hw1", bridge: "full1", half3: "hw3", bridge3: "full3" };

test("on a resistor every topology and firing angle agrees with the textbook and the lab's formulas", () => {
  for (const topology of Object.keys(LAB)) {
    for (const alpha of [0, 15, 30, 45, 60, 75, 90, 120, 150]) {
      const p = { ...base, topology, alpha, vrms: topology.endsWith("3") ? 400 : 230 };
      const got = solve(p).mean;
      near(got, formula(p), 0.005, `${topology} ${alpha}`);
      const lab = voClosedForm({ topology: LAB[topology], load: "R", v_rms: p.vrms, alpha_deg: alpha });
      if (!(topology === "half3" && alpha >= 150) && !(topology === "bridge3" && alpha >= 120)) near(got, lab, 0.005, `lab ${topology} ${alpha}`);
    }
  }
});

test("a large coil keeps the current going, and the mean follows the cosine", () => {
  for (const [topology, vrms, full] of [["bridge", 230, (2 * Math.SQRT2 * 230) / Math.PI], ["bridge3", 400, (3 * Math.SQRT2 * 400) / Math.PI]]) {
    const got = solve({ ...base, topology, vrms, alpha: 30, filter: "coil", l: 2 });
    assert.equal(got.stops, false);
    near(got.mean, full * Math.cos(Math.PI / 6), 0.005, topology);
  }
});

test("a capacitor holds the voltage up, with the expected ripple", () => {
  const got = solve({ ...base, topology: "bridge", filter: "cap", r: 200, c: 2200e-6 });
  const vm = Math.SQRT2 * 230;
  near(got.ripple, vm / (2 * 50 * 200 * 2200e-6), 0.12);
  assert.ok(got.mean > vm - got.ripple && got.mean < vm);
  assert.ok(got.samples.every((s) => s.source >= 0), "current never flows back into the supply");
});

test("every game can be won, and none is won at the start", () => {
  const wins = { dim: { alpha: 90 }, smooth: { filter: "cap", c: 2200e-6 }, bare: {} };
  for (const m of MISSIONS) {
    const p = { ...base, topology: m.topology, vrms: 230, ...wins[m.id] };
    assert.ok(m.check(p, solve(p)), m.id);
    const start = { ...base, topology: "bridge", c: 100e-6 };
    assert.ok(!m.check(start, solve(start)), `${m.id} at the start`);
  }
});

test("a coil evens out what reaches the lamp and keeps the average", () => {
  const p = { ...base, topology: "bridge" };
  const bare = solve(p);
  const coil = solve({ ...p, filter: "coil", l: 0.5 });
  assert.ok(coil.ripple < bare.ripple / 2, `${coil.ripple} against ${bare.ripple}`);
  near(coil.mean, bare.mean, 0.005);
  const lamp = coil.samples.reduce((a, s) => a + s.load, 0) / coil.samples.length;
  near(lamp, coil.mean, 0.005);
});
