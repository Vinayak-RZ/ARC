import test from "node:test";
import assert from "node:assert/strict";
import { merge3 } from "./merge3.js";
import { mergeMeasured, withoutStates } from "./utils.js";

const base = {
  fsm: {
    states: [{ id: "S0", label: "S0", x: 0 }, { id: "S1", label: "S1", x: 50 }],
    transitions: [{ id: "t1", from: "S0", to: "S1" }],
  },
  combinational: { minterms: [1] },
};
const copy = (v) => JSON.parse(JSON.stringify(v));

test("the student's label and the agent's new state are both kept", () => {
  const mine = copy(base);
  mine.fsm.states[0].label = "Idle";
  const theirs = copy(base);
  theirs.fsm.states[0].x = 99;
  theirs.fsm.states.push({ id: "S2", label: "S2", x: 120 });
  theirs.combinational.minterms = [1, 3];
  const out = merge3(base, mine, theirs);
  assert.deepEqual(out.fsm.states[0], { id: "S0", label: "Idle", x: 99 });
  assert.deepEqual(out.fsm.states.map((s) => s.id), ["S0", "S1", "S2"]);
  assert.deepEqual(out.combinational.minterms, [1, 3]);
});

test("what either one deleted stays deleted, and a clash keeps the student's value", () => {
  const mine = copy(base);
  mine.fsm.states[1].label = "typed";
  mine.fsm.transitions = [];
  const theirs = copy(base);
  theirs.fsm.states = [{ id: "S1", label: "agent", x: 50 }];
  const out = merge3(base, mine, theirs);
  assert.deepEqual(out.fsm, { states: [{ id: "S1", label: "typed", x: 50 }], transitions: [] });
});

test("rows of a state table are matched by state and input", () => {
  const row = (input, next) => ({ state: "S0", input, next });
  const out = merge3([row("0", "S0"), row("1", "S0")], [row("0", "S1"), row("1", "S0")], [row("0", "S0"), row("1", "S2")]);
  assert.deepEqual(out, [row("0", "S1"), row("1", "S2")]);
});

test("deleting the start state hands the start on, also when the server's copy has moved on", () => {
  const machine = copy(base);
  machine.fsm.states[0].initial = true;
  machine.fsm.states[1].initial = false;
  const theirs = copy(machine);
  theirs.fsm.states[0].label = "Idle"; // the rename that was still being saved when Delete was pressed
  const out = merge3(machine, withoutStates(machine, new Set(["S0"])), theirs);
  assert.deepEqual(out.fsm, { states: [{ id: "S1", label: "S1", x: 50, initial: true }], transitions: [] });
});

test("repainting leaves a state where the student is dragging it", () => {
  const next = [{ id: "S0", position: { x: 0, y: 0 } }, { id: "S1", position: { x: 9, y: 9 } }];
  const prev = [
    { id: "S0", position: { x: 70, y: 30 }, dragging: true, measured: { width: 84 } },
    { id: "S1", position: { x: 1, y: 1 }, dragging: false, measured: { width: 84 } },
  ];
  assert.deepEqual(mergeMeasured(prev, next).map((n) => n.position.x), [70, 9]);
});
