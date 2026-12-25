import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { matches } from "./find.js";

const lessons = await Promise.all(readdirSync(new URL("./lessons", import.meta.url)).map(async (id) => ({ id, ...(await import(`./lessons/${id}/meta.js`)).default })));
const found = (q) => lessons.filter((l) => matches(l, q)).map((l) => l.id);

test("a student can find a lesson by its textbook name, its course or its title", () => {
  for (const [q, id] of [["symmetrical", "three-tidy-sets"], ["opamp", "op-amp"], ["op amp gain", "op-amp"], ["karnaugh", "fewer-gates"], ["EEC206", "transformer"], ["eec-206 dc", "dc-motor"], ["Eigenvectors", "matrices"], ["pole laplace", "laplace-probe"]]) {
    assert.ok(found(q).includes(id), `${q} did not find ${id}`);
  }
  assert.equal(found("").length, lessons.length);
  assert.deepEqual(found("zzz"), []);
});

test("every lesson says in textbook words what it covers, and briefly", () => {
  for (const l of lessons) assert.ok(l.covers && l.covers.length <= 40, `${l.id}: ${l.covers}`);
});

test("every topic on the revision map has a lesson, and no lesson names a topic that isn't there", () => {
  const graph = readFileSync(new URL("../../../src/electrical_engineer/learn/revision_graph.yaml", import.meta.url), "utf8");
  const topics = [...graph.slice(graph.indexOf("\nconcepts:")).matchAll(/^ {2}- id: (\S+)/gm)].map((m) => m[1]);
  const covered = new Set(lessons.flatMap((l) => l.topics ?? []));
  assert.ok(topics.length >= 53);
  assert.deepEqual(topics.filter((t) => !covered.has(t)), []);
  assert.deepEqual([...covered].filter((t) => !topics.includes(t)), []);
});
