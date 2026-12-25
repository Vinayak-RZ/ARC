import test from "node:test";
import assert from "node:assert/strict";
import { afterAnswer, readList } from "./again.js";

test("a missed kind comes back until one is right first time", () => {
  let list = afterAnswer([], "slip", { right: false, first: true });
  list = afterAnswer(list, "relay", { right: false, first: true });
  assert.deepEqual(list, ["relay", "slip"]);
  list = afterAnswer(list, "slip", { right: false, first: false });
  assert.deepEqual(list, ["slip", "relay"]); // once each, the latest first
  assert.deepEqual(afterAnswer(list, "slip", { right: true, first: false }), list); // right on a second try: still worth another go
  assert.deepEqual(afterAnswer(list, "slip", { right: true, first: true }), ["relay"]);
  assert.deepEqual(afterAnswer(list, "bridge", { right: true, first: true }), list);
});

test("a damaged entry is an empty list", () => {
  for (const bad of [null, "", "{", "{}", "7"]) assert.deepEqual(readList(bad), []);
  assert.deepEqual(readList('["a","a",3]'), ["a"]);
});
