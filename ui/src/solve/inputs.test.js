import test from "node:test";
import assert from "node:assert/strict";
import { parseValue } from "../units/paramFields.js";
import { draftFrom, emptyDraft, isUsed, parseList, readDraft, shortNumber } from "./inputs.js";

const field = (name, more = {}) => ({ name, kind: "num", required: true, choices: [], when: null, default: null, ...more });

test("lists take commas or spaces, and refuse words", () => {
  assert.deepEqual(parseList("1, 2 3;-4"), [1, 2, 3, -4]);
  assert.equal(parseList("1, two"), null);
});

test("short numbers read back as exactly the same number", () => {
  assert.equal(shortNumber(47000), "47k");
  assert.equal(shortNumber(1e-4), "100u");
  assert.equal(shortNumber(0.5), "0.5");
  assert.equal(shortNumber(400), "400");
  for (const n of [0, -8, 0.007788, 1e-8, 25000, 1234.5, 3e9, 0.0099, 1e-15, -0.002]) assert.equal(parseValue(shortNumber(n)), n, String(n));
});

test("a draft says what is missing, what is wrong, and skips fields the choice does not use", () => {
  const fields = [field("kind", { kind: "str", choices: [{ id: "a" }, { id: "b" }] }), field("r"), field("only_b", { when: { field: "kind", in: ["b"] } }), field("extra", { required: false }), field("list", { kind: "list" })];
  assert.equal(isUsed(fields[2], { kind: "a" }), false);
  assert.deepEqual(readDraft(fields, { kind: "a", r: "4.7k", list: "1 2" }), { inputs: { kind: "a", r: 4700, list: [1, 2] }, missing: [], wrong: [] });
  assert.deepEqual(readDraft(fields, { kind: "b", r: "abc" }), { inputs: { kind: "b" }, missing: ["only_b", "list"], wrong: ["r"] });
});

test("an example fills the form, and an empty form holds no numbers", () => {
  assert.deepEqual(draftFrom({ c: 1e-6, vin: [0.5, 1], mode: "PID" }), { c: "1u", vin: "0.5, 1", mode: "PID" });
  assert.deepEqual(emptyDraft([field("mode", { kind: "str", choices: [{ id: "P" }, { id: "PI" }] }), field("ku")]), { mode: "P" });
});
