import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOADS, NEAR, START, glow, loadFor, question, sentGenerator, solve, total, withLoad } from "./generator.js";

const reference = JSON.parse(readFileSync(new URL("./generator.reference.json", import.meta.url), "utf8"));
const near = (got, want, what, rel = 1e-6) => assert.ok(Math.abs(got - want) <= Math.max(1e-6, Math.abs(want) * rel), `${what}: ${got} is not ${want}`);
const none = { ...START, on: [] };

test("every number agrees with Arc's Python model, late, early and with nothing connected", () => {
  for (const { set, want } of reference.cases) {
    const { i = 10, pf = 0.8, pf_type = "lag", ...rest } = set, load = { p: i * pf, q: (pf_type === "lead" ? -1 : 1) * i * Math.sqrt(1 - pf * pf) };
    const g = { ...none, ...rest, own: load }, s = solve(g), name = JSON.stringify(set);
    near(s.v, want.voltage_v, `${name} voltage`);
    near(s.amps, want.current_a, `${name} current`);
    near(Math.hypot(...s.e), want.inside_v, `${name} inside`);
    near(s.regulation, want.regulation_pct, `${name} regulation`);
    near(s.angle, want.angle_deg, `${name} angle`);
    near(s.power, want.power_w, `${name} power`);
  }
});

test("it opens with 10 A at 0.8 lagging, and that gives 230 V", () => {
  near(solve(START).v, 230, "voltage");
  assert.deepEqual(question(START), { kind: "synchronous", v: 230, e: START.e, xs: 8, ra: 0.5, i: 10, pf: 0.8, pf_type: "lag" });
});

test("a fan pulls the voltage down far more than a lamp, and the capacitor pushes it up", () => {
  const by = (id) => solve({ ...none, on: [id] }).v - solve(none).v;
  assert.ok(by("fan1") < 10 * by("lamp1") && by("lamp1") < 0 && by("cap") > 50);
  near(solve(none).v, START.e, "nothing connected");
});

test("the copper glows where the current is: in front of the poles for lamps, behind them for fans, between them for the capacitor", () => {
  const brightest = (on) => { // where round the ring, in degrees from the magnet; the other pole is half a turn on
    const { late } = solve({ ...none, on }), all = Array.from({ length: 180 }, (_, k) => k - 90);
    return all.reduce((a, b) => (glow((b / 180) * Math.PI, 0, late) > glow((a / 180) * Math.PI, 0, late) ? b : a));
  };
  assert.ok(Math.abs(brightest(["lamp1", "lamp2"])) < 8);
  assert.ok(brightest(["fan1", "fan2"]) < -50 && brightest(["fan1", "fan2"]) > -65); // the magnet has moved on when the late current peaks
  assert.ok(Math.abs(brightest(["cap"])) > 85);
});

test("the glow of one piece of copper is as late as the current is behind the voltage inside", () => {
  for (const { set, want } of reference.cases) {
    const { i = 10, pf = 0.8, pf_type = "lag", ...rest } = set;
    if (!i) continue;
    const { late } = solve({ ...none, ...rest, own: { p: i * pf, q: (pf_type === "lead" ? -1 : 1) * i * Math.sqrt(1 - pf * pf) } });
    // From Python: the angle between the two voltages, and the power factor, which is the angle from the voltage outside to the current.
    const behind = (want.angle_deg * Math.PI) / 180 + (pf_type === "lead" ? -1 : 1) * Math.acos(pf);
    near(Math.cos(late - behind), 1, JSON.stringify(set));
    // The magnet turns past the copper at 0.7. The voltage there peaks when a pole faces it, the current `behind` after that.
    let peak = 0;
    for (let turn = 0; turn < Math.PI; turn += 1e-3) if (glow(0.7, 0.7 + turn, late) > glow(0.7, 0.7 + peak, late)) peak = turn;
    near(Math.abs(Math.cos(peak - behind)), 1, `${JSON.stringify(set)} in time`, 1e-5);
  }
});

test("a load set by hand never gives power back, whatever is switched off afterwards", () => {
  for (const bits of Array.from({ length: 32 }, (_, k) => k)) {
    const on = LOADS.map((l) => l.id).filter((_, k) => bits & (1 << k));
    for (const want of [{ p: 0, q: 0 }, { p: 1.6, q: 1.2 }, { p: 0, q: -6 }, { p: 4, q: 0 }, { p: 30, q: -9 }]) {
      const g = withLoad({ ...START, on }, want);
      near(total(g).p, want.p, "p"); near(total(g).q, want.q, "q");
      if (!want.p && !want.q) assert.deepEqual(g.on, []); // nothing flows, so nothing is on
      for (let k = 0; k < 32; k += 1) assert.ok(total({ ...g, on: g.on.filter((_, j) => k & (1 << j)) }).p >= 0);
    }
  }
});

test("at resonance the numbers stay finite and say so", () => {
  const g = { ...withLoad(START, { p: 0, q: -28.75 }), ra: 0 }, s = solve(g);
  assert.ok(s.wild && [s.v, s.amps, ...s.e, s.power, s.angle].every(Number.isFinite));
  assert.equal(solve(withLoad(START, { p: 0, q: -28.75 * (1 - 1.05 * NEAR) })).wild, false);
  assert.equal(solve(START).wild, false);
});

test("the arrow goes where the finger puts it", () => {
  for (const i of [[8, -6], [5, 0], [3, 7], [0, 4]]) {
    const s = solve({ ...none, own: loadFor(none, i) });
    near(s.i[0], i[0], "in step"); near(s.i[1], i[1], "across");
  }
  assert.equal(loadFor(none, [60, 0]), null); // more than the magnet can drive
});

test("a generator sent from another page has its own voltage at the terminals", () => {
  const g = sentGenerator({ kind: "synchronous", v: "6350", i: 500, pf: 0.9, pf_type: "lead", xs: 4, ra: 0 });
  near(solve(g).v, 6350, "voltage"); near(solve(g).amps, 500, "current");
  assert.equal(solve(g).type, "lead");
  near(solve(sentGenerator({})).v, 230, "the usual one");
  assert.equal(total(sentGenerator({ pf_type: "unity" })).q, 0);
  assert.equal(new Set(LOADS.map((l) => l.id)).size, 5);
});
