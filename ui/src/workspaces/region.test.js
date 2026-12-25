import test from "node:test";
import assert from "node:assert/strict";
import { asFractions, boxFrom, textInBox } from "./region.js";

const at = (text, left, top, width = 40) => ({ text, left, top, right: left + width, bottom: top + 10 });

test("a drag in any direction gives the same box", () => {
  assert.deepEqual(boxFrom({ x: 9, y: 2 }, { x: 1, y: 8 }), { left: 1, top: 2, right: 9, bottom: 8 });
});

test("only text inside the box is taken, with lines and word gaps kept", () => {
  const items = [at("R1", 0, 0, 10), at("=", 12, 0, 5), at("1 k", 17, 0, 15), at("next line", 0, 20), at("far", 300, 0)];
  assert.equal(textInBox(items, { left: 0, top: 0, right: 100, bottom: 40 }), "R1 =1 k\nnext line");
  assert.equal(textInBox(items, { left: 200, top: 100, right: 210, bottom: 110 }), "");
});

test("fractions are clamped to the page", () => {
  assert.deepEqual(asFractions({ left: -5, top: 50, right: 300, bottom: 100 }, 200, 100), [0, 0.5, 1, 1]);
});
