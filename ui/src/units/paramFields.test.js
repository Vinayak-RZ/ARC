import test from "node:test";
import assert from "node:assert/strict";
import { paramLabel, parseValue } from "./paramFields.js";

test("names carry their unit", () => {
  assert.deepEqual(paramLabel("z0_pu"), { label: "z0", unit: "pu" });
  assert.deepEqual(paramLabel("r_load_ohm"), { label: "r load", unit: "Ω" });
  assert.deepEqual(paramLabel("vin"), { label: "vin", unit: "" });
});

test("values are read the way they are written on a circuit", () => {
  for (const [text, want] of [["4.7k", 4700], ["10m", 0.01], ["2M", 2e6], ["100u", 1e-4], ["1e-3", 0.001], ["-5", -5], [".5", 0.5], ["1.", 1]]) assert.equal(parseValue(text), want, text);
  for (const text of ["", "abc", "1.2.3", "5 apples", "1e", "k"]) assert.equal(parseValue(text), null, text);
});
