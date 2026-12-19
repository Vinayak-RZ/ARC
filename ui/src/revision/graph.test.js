import test from "node:test";
import assert from "node:assert/strict";
import {
  buildIndex,
  trace,
  rescuePath,
  weakSpots,
  readyConcepts,
  subjectLens,
  subjectEdges,
  searchConcepts,
  layout,
  neighbour,
  openConcepts,
  estimateMinutes,
} from "./graph.js";

const payload = {
  lanes: [
    { id: "signals", label: "Signals" },
    { id: "circuits", label: "Circuits" },
    { id: "control", label: "Control" },
  ],
  subjects: [
    { id: "s2", code: "EEC-104", title: "Signals", sem: 2 },
    { id: "s3", code: "EEC-201", title: "Network", sem: 3 },
    { id: "s4", code: "EEC-204", title: "Control", sem: 4 },
  ],
  concepts: [
    { id: "ode", title: "ODEs", subject: "s2", lane: "signals", sem: 2, words: 60 },
    { id: "lap", title: "Laplace transform", subject: "s2", lane: "signals", sem: 2, words: 90 },
    { id: "rlc", title: "RLC transients", subject: "s3", lane: "circuits", sem: 3, words: 90 },
    { id: "tf", title: "Transfer function", subject: "s4", lane: "control", sem: 4, words: 90 },
    { id: "pid", title: "PID", subject: "s4", lane: "control", sem: 4, words: 60 },
  ],
  edges: [
    { from: "ode", to: "rlc", kind: "needs", why: "a" },
    { from: "lap", to: "rlc", kind: "needs", why: "b" },
    { from: "lap", to: "tf", kind: "needs", why: "c" },
    { from: "rlc", to: "tf", kind: "helps", why: "d" },
    { from: "tf", to: "pid", kind: "needs", why: "e" },
  ],
};
const idx = buildIndex(payload);

test("trace needs finds ancestors with hop counts", () => {
  const t = trace(idx, "pid", "needs");
  assert.equal(t.nodes.get("tf"), 1);
  assert.equal(t.nodes.get("lap"), 2);
  assert.equal(t.nodes.get("ode"), 3);
  assert.ok(t.edges.has("lap>tf"));
});

test("trace depth limits hops", () => {
  const t = trace(idx, "pid", "needs", { depth: 1 });
  assert.deepEqual([...t.nodes.keys()].sort(), ["pid", "tf"]);
});

test("trace unlocks follows forward edges", () => {
  const t = trace(idx, "lap", "unlocks");
  assert.deepEqual([...t.down].sort(), ["pid", "rlc", "tf"]);
  assert.equal(t.up.size, 0);
});

test("rescue path is earliest first and only hard prerequisites", () => {
  const p = rescuePath(idx, "pid");
  assert.deepEqual(p, ["lap", "tf"]);
  const withHelps = rescuePath(idx, "pid", { kinds: ["needs", "helps"] });
  assert.ok(withHelps.indexOf("rlc") < withHelps.indexOf("tf"));
  assert.ok(withHelps.indexOf("ode") < withHelps.indexOf("rlc"));
});

test("rescue path of a starting point is empty", () => {
  assert.deepEqual(rescuePath(idx, "ode"), []);
});

test("weak spots rank by dependants", () => {
  const w = weakSpots(idx, new Set(["lap", "pid"]));
  assert.equal(w[0].id, "lap");
  assert.equal(w[0].dependants, 3);
  assert.equal(w[1].dependants, 0);
});

test("ready concepts need all hard prerequisites solid", () => {
  assert.deepEqual([...readyConcepts(idx, new Set(["lap"]))], ["tf"]);
  const both = readyConcepts(idx, new Set(["lap", "ode"]));
  assert.ok(both.has("rlc") && both.has("tf"));
  assert.ok(!readyConcepts(idx, new Set(["ode"])).has("rlc"));
});

test("subject lens includes prerequisites outside the subject", () => {
  const lens = subjectLens(idx, "s4", 3);
  assert.ok(lens.nodes.has("lap"));
  assert.ok(lens.nodes.has("tf"));
  assert.equal(lens.own.length, 2);
});

test("subject edges aggregate", () => {
  const e = subjectEdges(idx);
  const lapToTf = e.find((x) => x.from === "s2" && x.to === "s4");
  assert.equal(lapToTf.count, 1);
  assert.equal(e.find((x) => x.from === "s2" && x.to === "s3").count, 2);
});

test("search ranks prefix before substring", () => {
  assert.deepEqual(searchConcepts(idx, "lap"), ["lap"]);
  assert.deepEqual(searchConcepts(idx, "trans"), ["tf", "lap", "rlc"]);
  assert.equal(searchConcepts(idx, "").length, 0);
});

test("layout is deterministic and runs prerequisites downwards", () => {
  const a = layout(idx);
  const b = layout(idx);
  assert.deepEqual([...a.nodes.entries()], [...b.nodes.entries()]);
  assert.ok(a.nodes.get("lap").cy < a.nodes.get("tf").cy);
  assert.ok(a.nodes.get("tf").cy < a.nodes.get("pid").cy);
  assert.equal(a.nodes.size, 5);
  assert.ok(a.nodes.get("lap").r > a.nodes.get("pid").r, "hubs are drawn bigger");
  assert.ok(a.tiers.length >= 1 && a.tiers[0].y === 0);
});

test("no two concepts sit on top of each other", () => {
  const l = layout(idx);
  const ns = [...l.nodes.values()];
  for (let i = 0; i < ns.length; i += 1)
    for (let j = i + 1; j < ns.length; j += 1)
      assert.ok(Math.hypot(ns[i].cx - ns[j].cx, ns[i].cy - ns[j].cy) > ns[i].r + ns[j].r);
});

test("open concepts include roots and anything whose needs are solid", () => {
  const none = openConcepts(idx, new Set());
  assert.deepEqual([...none].sort(), ["lap", "ode"]);
  const some = openConcepts(idx, new Set(["ode", "lap"]));
  assert.deepEqual([...some].sort(), ["rlc", "tf"]);
});

test("arrow keys: up to a prerequisite, down to a dependant", () => {
  const l = layout(idx);
  assert.equal(neighbour(idx, l, "pid", "ArrowUp"), "tf");
  assert.equal(neighbour(idx, l, "ode", "ArrowUp"), null);
  assert.ok(["rlc"].includes(neighbour(idx, l, "ode", "ArrowDown")));
  const side = neighbour(idx, l, "lap", "ArrowRight");
  if (side) assert.ok(l.nodes.get(side).cx > l.nodes.get("lap").cx);
});

test("minutes estimate is at least one for a non-empty path", () => {
  assert.equal(estimateMinutes(idx, []), 0);
  assert.ok(estimateMinutes(idx, ["ode"]) >= 1);
});
