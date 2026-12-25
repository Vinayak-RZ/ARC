import test from "node:test";
import assert from "node:assert/strict";
import { buildIndex } from "./graph.js";
import { buildStages, highlight, stageLesson, STAGES, COLUMNS } from "./roadmap.js";

const c = (id, lane) => ({ id, title: id, lane, sem: 1, subject: "s" });
const index = buildIndex({
  subjects: [{ id: "s", code: "S" }],
  lanes: STAGES.map((id) => ({ id, label: id })),
  concepts: [c("laplace", "signals"), c("rlc", "circuits"), c("kvl", "circuits"), c("diffeq", "maths")],
  edges: [
    { from: "diffeq", to: "laplace", kind: "needs" },
    { from: "laplace", to: "rlc", kind: "needs" },
    { from: "kvl", to: "rlc", kind: "needs" },
  ],
});

test("topics in a stage come prerequisites first, and a stage names the areas it builds on", () => {
  const circuits = buildStages(index).find((s) => s.lane === "circuits");
  assert.deepEqual(circuits.topics.map((t) => t.id), ["kvl", "rlc"]);
  assert.deepEqual(circuits.buildsOn, ["signals"]);
});

test("selecting a topic numbers what it needs in order and marks what comes next", () => {
  assert.deepEqual([...highlight(index, "rlc").steps.keys()].sort(), ["diffeq", "kvl", "laplace"]);
  const steps = highlight(index, "rlc").steps;
  assert.ok(steps.get("diffeq") < steps.get("laplace"));
  assert.deepEqual([...highlight(index, "laplace").next], ["rlc"]);
  assert.equal(highlight(index, null), null);
});

test("the board shows every stage once", () => {
  assert.deepEqual(COLUMNS.flatMap((x) => x.lanes).sort(), [...STAGES].sort());
});

test("a stage offers its first unfinished lesson in study order, and the first again once all are done", () => {
  const stage = { topics: [{ id: "a" }, { id: "b" }] };
  const lessons = (t) => ({ a: [{ id: "one" }], b: [{ id: "two" }] })[t] || [];
  assert.equal(stageLesson(stage, lessons).id, "one");
  assert.equal(stageLesson(stage, lessons, (id) => id === "one").id, "two");
  assert.equal(stageLesson(stage, lessons, () => true).id, "one");
  assert.equal(stageLesson({ topics: [] }, lessons), null);
});
