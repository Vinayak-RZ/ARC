import test from "node:test";
import assert from "node:assert/strict";
import { formatSchematicValue, fromDisplay, pickDisplayUnit, toDisplay } from "./circuitUnits.js";

test("pickDisplayUnit chooses mH for 0.01 H", () => {
  assert.equal(pickDisplayUnit("inductor", 0.01).id, "mH");
});

test("pickDisplayUnit chooses uF for 100e-6 F", () => {
  assert.equal(pickDisplayUnit("capacitor", 1e-4).id, "uF");
});

test("toDisplay / fromDisplay round-trip ohms", () => {
  const d = toDisplay("resistor", 10);
  assert.equal(d.unitId, "ohm");
  assert.equal(d.text, "10");
  assert.equal(fromDisplay("resistor", "10", "ohm"), 10);
  assert.equal(fromDisplay("resistor", "10", "kohm"), 10000);
});

test("formatSchematicValue respects showUnits and step caption", () => {
  assert.equal(formatSchematicValue("resistor", 10), "10 Ω");
  assert.equal(formatSchematicValue("resistor", 10, { showUnits: false }), "10");
  assert.equal(formatSchematicValue("resistor", 10, { showValue: false }), "");
  assert.equal(formatSchematicValue("source_v", 10, { stepSource: true }), "Step (0 → 10 V)");
  assert.equal(formatSchematicValue("inductor", 0.01), "10 mH");
  assert.equal(formatSchematicValue("capacitor", 1e-4), "100 µF");
});
