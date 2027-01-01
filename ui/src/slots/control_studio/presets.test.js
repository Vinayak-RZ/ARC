import test from "node:test";
import assert from "node:assert/strict";
import { uncheckedReasons } from "./presets.js";

test("every unchecked reason from simulate and analyze is listed once", () => {
  const sim = { unchecked_reasons: ["a", "b"], analyze: { unchecked_reasons: ["a", "c"] } };
  assert.deepEqual(uncheckedReasons(sim), ["a", "b", "c"]);
  assert.deepEqual(uncheckedReasons({ ok: true }), []);
});
