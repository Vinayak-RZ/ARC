import test from "node:test";
import assert from "node:assert/strict";
import { SAYS, TOPOLOGIES, indexAt, stateOf, traces } from "./model.js";

test("each instant is on, off or idle, and every topology says what that means", () => {
  assert.equal(stateOf(1, 0), "on");
  assert.equal(stateOf(0, 1), "off");
  assert.equal(stateOf(0, 0), "idle");
  for (const [id] of TOPOLOGIES) assert.deepEqual(Object.keys(SAYS[id]), ["on", "off", "idle"]);
});

test("figures become arrays, and a position stays inside them", () => {
  const out = { figures: [{ x: [0, 1, 2], series: [{ y: [1, 0, 1] }, { y: [0, 1, 0] }] }, { y: [5, -5, 5] }, { y: [1, 2, 1] }] };
  const t = traces(out);
  assert.deepEqual(t.il, [1, 2, 1]);
  assert.equal(indexAt(t, 0.5), 1);
  assert.equal(indexAt(t, 7), 2);
  assert.equal(indexAt(t, -1), 0);
});
