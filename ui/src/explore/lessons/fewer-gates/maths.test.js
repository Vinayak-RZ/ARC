import test from "node:test";
import assert from "node:assert/strict";
import { BAR, CORNERS, covers, fewest, group, MIXED, NEVER, ORDER, wires, words } from "./maths.js";

test("neighbours on the map differ in one input, also round the edges", () => {
  const ones = (n) => n.toString(2).replace(/0/g, "").length;
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 4; c += 1) {
    const at = (y, x) => ORDER[((y + 4) % 4) * 4 + ((x + 4) % 4)];
    assert.equal(ones(at(r, c) ^ at(r, c + 1)), 1);
    assert.equal(ones(at(r, c) ^ at(r + 1, c)), 1);
  }
  assert.equal(new Set(ORDER).size, 16);
});

test("a group is accepted exactly when some term covers those cells and no others", () => {
  const real = new Set();
  for (let i = 0; i < 81; i += 1) real.add(covers(["A", "B", "C", "D"].map((n, k) => [n, Math.floor(i / 3 ** k) % 3]).filter(([, v]) => v < 2)).join());
  for (let s = 1; s < 65536; s += 1) {
    const cells = ORDER.filter((m) => (s >> m) & 1).sort((a, b) => a - b);
    const g = group(cells);
    assert.equal(g.ok, real.has(cells.join()));
    if (g.ok) assert.deepEqual(covers(g.term), cells);
  }
});

test("the lesson's maps", () => {
  assert.equal(words(group(CORNERS).term), "not B and not D");
  assert.equal(fewest(CORNERS), 1);
  assert.equal(fewest(MIXED), 3);
  assert.equal(fewest(BAR), 2);
  assert.equal(fewest(BAR, [], wires), 6);
  assert.equal(fewest(BAR, NEVER, wires), 4);
  assert.deepEqual([group([0, 1, 3]).why, group([0, 3]).why], ["count", "shape"]);
});
