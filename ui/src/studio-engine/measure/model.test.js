import test from "node:test";
import assert from "node:assert/strict";
import { BENCH, asks, fromSlider, toSlider } from "../bench/fields.js";
import { FIRST, RANGES, claimed, deflection, mystery, off } from "./model.js";

test("every bridge has a mystery, inside what its knobs can reach", () => {
  assert.deepEqual(Object.keys(RANGES), Object.keys(BENCH.bridge.kinds));
  for (const [kind, k] of Object.entries(BENCH.bridge.kinds)) {
    assert.deepEqual(Object.keys(RANGES[kind]).sort(), k.unknown.map(([key]) => key).sort(), kind);
    for (const at of [0, 0.5, 1]) for (const [key, v] of Object.entries(mystery(kind, () => at))) {
      assert.ok(v >= RANGES[kind][key][0] * 0.999 && v <= RANGES[kind][key][1] * 1.001, `${kind} ${key}`);
    }
    assert.deepEqual(Object.keys(FIRST[kind]).sort(), Object.keys(RANGES[kind]).sort());
  }
});

test("a fine slider has a value at each of its thousand positions", () => {
  for (const k of Object.values(BENCH.bridge.kinds)) for (const f of asks(k)) {
    const fine = { ...f, steps: 1000 };
    for (let at = 0; at <= 1000; at += 1) assert.equal(toSlider(fine, fromSlider(fine, at)), at, `${f.key} at ${at}`);
  }
});

test("balanced is judged on every claim, and the needle rests at zero", () => {
  const out = { unknown: 0.2205, rx_ohm: 60 };
  assert.deepEqual(claimed("maxwell", out), { l_x: 0.2205, r_x: 60 });
  assert.ok(off("maxwell", out, { l_x: 0.22, r_x: 47 }) > 0.2);
  assert.ok(off("maxwell", { unknown: 0.2205, rx_ohm: 47.2 }, { l_x: 0.22, r_x: 47 }) < 0.01);
  assert.equal(deflection(0), 0);
  assert.equal(deflection(1), 1);
});
