import test from "node:test";
import assert from "node:assert/strict";
import { columnsFor, nearest, pointAt, ROW, stopsOf, STOP_Y, wire } from "./route.js";

test("each area's stop comes before its topics", () => {
  const stages = [{ lane: "a", topics: [{ id: "x" }, { id: "y" }] }, { lane: "b", topics: [{ id: "z" }] }];
  assert.deepEqual(stopsOf(stages).map((s) => s.key), ["area-a", "x", "y", "area-b", "z"]);
});

test("the route winds: every second row runs back, and the ride never jumps", () => {
  assert.deepEqual(pointAt(0, 4, 100), { x: 50, y: STOP_Y });
  assert.deepEqual(pointAt(3, 4, 100), { x: 350, y: STOP_Y });
  assert.deepEqual(pointAt(4, 4, 100), { x: 350, y: STOP_Y + ROW });
  for (let t = 0; t < 12; t += 0.01) {
    const a = pointAt(t, 4, 100);
    const b = pointAt(t + 0.01, 4, 100);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 8, `jump at ${t}`);
  }
});

test("dropping Arc on a stop finds that stop", () => {
  for (const cols of [3, 5, 8])
    for (let i = 0; i < 62; i += 1) {
      const p = pointAt(i, cols, 140);
      assert.ok(Math.abs(nearest(p.x, p.y, cols, 140, 62) - i) < 1e-9, `${cols} ${i}`);
    }
  assert.equal(nearest(9999, 9999, 5, 140, 62), 61);
});

test("the wire starts and ends on its stops and bends once per row", () => {
  const d = wire(1, 9, 4, 100);
  assert.ok(d.startsWith(`M150 ${STOP_Y}`));
  assert.ok(d.endsWith("H150"));
  assert.equal(d.match(/V/g).length, 2);
  assert.equal(columnsFor(342), 3);
});
