import test from "node:test";
import assert from "node:assert/strict";
import { isPlainAddress, usedArc } from "./firstStart.js";

const at = (url) => isPlainAddress(new URL(url, "http://127.0.0.1:8765"));

test("the steps open only on the plain address", () => {
  assert.equal(at("/"), true);
  for (const url of ["/?view=home", "/?problem=abc", "/?view=studio&tab=circuits&session=cs-1", "/?view=learn&tab=revision", "/?x", "/#circuit=abc", "/motor"]) {
    assert.equal(at(url), false, url);
  }
});

test("anything a student did in Arc counts as using it, and what Arc writes by itself does not", () => {
  assert.equal(usedArc([]), false);
  assert.equal(usedArc([["arc-theme", "light"]]), false);
  assert.equal(usedArc([["arc-theme", "light"], ["arc-motor-bhawan", "North"], ["other-app", "1"]]), false);
  for (const entry of [["arc-theme", "dark"], ["arc-lessons-done", "{}"], ["arc-sidebar-collapsed", "1"], ["arc-circuit-sandbox-v1", "{}"], ["arc.signals.bench", "{}"]]) {
    assert.equal(usedArc([["arc-theme", "light"], entry]), true, entry[0]);
  }
});
