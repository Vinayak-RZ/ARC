import test from "node:test";
import assert from "node:assert/strict";
import { isFinished, startedLessons } from "./progress.js";

test("the lessons to go back to are the unfinished ones, the latest first", () => {
  const all = { old: { steps: [0], total: 4, at: 1 }, done: { steps: [0, 1], total: 2, at: 9 }, recent: { steps: [0, 1], total: 4, at: 5 }, odd: { steps: "x" }, before: { steps: [2], total: 3 } };
  assert.deepEqual(startedLessons(all), ["recent", "old", "before"]);
  assert.equal(isFinished(all, "done"), true);
  assert.deepEqual(startedLessons({}), []);
});
