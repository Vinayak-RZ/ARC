import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { BENCH, asks, brief, fromSlider, inputs, opening, starts, toSlider } from "./fields.js";

const kinds = Object.entries(BENCH).flatMap(([studio, b]) => Object.entries(b.kinds).map(([id, k]) => [`${studio}/${id}`, k, studio]));

test("every value starts inside its slider, and names say what they are", () => {
  for (const [id, k] of kinds) for (const f of asks(k)) {
    if (f.options) { assert.ok(f.options.some(([v]) => v === f.start), id); continue; }
    assert.ok(f.start >= f.min && f.start <= f.max, `${id} ${f.key}`);
    assert.ok(!/_/.test(f.name), f.name);
    assert.ok(f.step === "log" ? f.min > 0 : f.step > 0, `${id} ${f.key}`);
  }
});

test("no slider position is stuck: each gives a value that comes back to it", () => {
  for (const [id, k] of kinds) for (const f of asks(k)) {
    if (f.step !== "log") continue;
    for (let at = 0; at <= 200; at += 1) assert.equal(toSlider(f, fromSlider(f, at)), at, `${id} ${f.name} at ${at}`);
  }
});

test("a slider goes to both ends and comes back to where it was", () => {
  for (const [id, k] of kinds) for (const f of asks(k)) {
    if (f.options) continue;
    assert.equal(fromSlider(f, toSlider(f, f.min)), f.min, id);
    assert.equal(fromSlider(f, toSlider(f, f.max)), f.max, id);
    const back = fromSlider(f, toSlider(f, f.start));
    assert.ok(Math.abs(back / f.start - 1) < 0.06, `${id} ${f.key}: ${f.start} became ${back}`);
  }
});

test("units on the page turn into the model's units", () => {
  const { kinds: m } = BENCH.meter;
  assert.equal(inputs(m.ammeter_shunt, { ...starts(m.ammeter_shunt), im_fs: 5 }).im_fs, 0.005);
  assert.equal(inputs(BENCH.bridge.kinds.maxwell, starts(BENCH.bridge.kinds.maxwell)).c3, 1e-6);
  assert.equal(inputs(BENCH.machine.kinds.transformer, starts(BENCH.machine.kinds.transformer)).load_frac, 1);
  assert.equal(inputs(BENCH.machine.kinds.synchronous, starts(BENCH.machine.kinds.synchronous)).pf_type, "lag");
});

test("the model knows every input, and every lesson exists", () => {
  const lessons = new Set(readdirSync(new URL("../../explore/lessons", import.meta.url)));
  for (const [id, k, studio] of kinds) {
    assert.ok(lessons.has(k.lesson), `${id}: ${k.lesson}`);
    const model = readFileSync(new URL(`../../../../src/electrical_engineer/studio_kernel/simulators/${studio}.py`, import.meta.url), "utf8");
    for (const f of asks(k)) assert.ok(model.includes(`"${f.key}"`), `${id} ${f.key}`);
  }
});

test("a value is short and still right", () => {
  for (const [v, u, words] of [[200, "Ω", "200 Ω"], [9900, "Ω", "9900 Ω"], [47000, "Ω", "47 kΩ"], [0.01, "A", "10 mA"], [16.548, "%", "16.55%"], [1684.39, "rpm", "1684 rpm"], [-4.137, "°", "−4.137°"], [1e-8, "F", "10 nF"], [0.70710678, "", "0.7071"], [0, "V", "0 V"], [Infinity, "", "no limit"], [0.99999999, "A", "1 A"]]) assert.equal(brief(v, u), words);
});

test("a studio opens with the values sent to it, exactly", () => {
  const sent = opening("circuit", { kind: "circuit", values: { kind: "thevenin", vin: 230, r1: 1000, r2: "3000" } });
  assert.equal(sent.kindId, "thevenin");
  assert.deepEqual(sent.all.thevenin, { vin: 230, r1: 1000, r2: 3000 }); // 230 V is past the slider, and still 230 V
  assert.equal(opening("smith", { kind: "smith", values: { zl_re: 75, zl_im: -20, z0: 75 } }).all[Object.keys(BENCH.smith.kinds)[0]].zl_im, -20);
  const meter = opening("meter", { kind: "meter", values: { kind: "ammeter_shunt", im_fs: 0.005 } });
  assert.equal(meter.all.ammeter_shunt.im_fs, 5); // sent in amps, shown in mA
});

test("values for another studio, or none, leave the starting values", () => {
  for (const sent of [null, { kind: "smith", values: { vin: 99 } }, { kind: "circuit", values: { vin: "", r1: null, r2: "abc" } }]) {
    assert.deepEqual(opening("circuit", sent).all.thevenin, starts(BENCH.circuit.kinds.thevenin));
  }
});
