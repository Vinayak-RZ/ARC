import test from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "./games.js";
import { readAnswer } from "./live.js";
import { STEPS, stopOf } from "./steps.js";

/** What ngspice answers for a game's circuit, worked out by the textbook: the same lines and node names. */
function reply(game, values) {
  const graph = structuredClone(game.graph);
  for (const n of graph.nodes) if (values[n.id]) n.value = values[n.id];
  const of = Object.fromEntries(graph.nodes.map((n) => [n.id, n.value]));
  const T = Array.from({ length: 801 }, (_, k) => (k * 20) / 800);
  const rows = (f) => T.map((t) => [t, t ? f(t / 1000) : 0]);
  const card = (id, a, b) => `X${id} ${a} ${b} ${of[id]}`;
  const V = of.vin;
  if (game.id !== "ring") {
    const load = game.id === "lamp" ? of.lamp : 1 / (1 / of.r2 + 1 / of.load);
    const i = V / (of.r1 + load);
    const rest = game.id === "lamp" ? [card("lamp", 2, 0)] : [card("r2", 2, 0), card("load", 2, 0)];
    return [{ cir: [card("vin", 1, 0), card("r1", 1, 2), ...rest].join("\n"), sim: { vectors: { "v(1)": rows(() => V), "v(2)": rows(() => i * load), "xvin#branch": rows(() => -i) } } }, graph];
  }
  const a = of.r1 / (2 * of.l1), w2 = 1 / (of.l1 * of.c1), s = Math.sqrt(Math.abs(w2 - a * a));
  const [cos, sin] = w2 > a * a ? [Math.cos, Math.sin] : [Math.cosh, Math.sinh];
  const v = (t) => V * (1 - Math.exp(-a * t) * (cos(s * t) + (a / s) * sin(s * t)));
  const i = (t) => of.c1 * V * Math.exp(-a * t) * (w2 / s) * sin(s * t);
  return [{ cir: [card("vin", 1, 0), card("r1", 1, 2), card("l1", 2, 3), card("c1", 3, 0)].join("\n"), sim: { vectors: { "v(1)": rows(() => V), "v(2)": rows((t) => V - of.r1 * i(t)), "v(3)": rows(v), "xvin#branch": rows((t) => -i(t)), "xl1#branch": rows(i) } } }, graph];
}
const judge = (id, values = {}) => {
  const game = GAMES.find((g) => g.id === id);
  return game.judge(readAnswer(...reply(game, values)));
};

test("every game starts unsolved and unbroken, and says what is wrong", () => {
  for (const g of GAMES) {
    const verdict = judge(g.id);
    assert.ok(!verdict.won && !verdict.broke && verdict.says, g.id);
  }
});

test("every game can be won with values the slider stops at", () => {
  for (const [id, values] of [["lamp", { r1: 36 }], ["half", { r2: 2000 }], ["ring", { r1: 100, c1: 1.3e-6 }]]) {
    for (const [part, v] of Object.entries(values)) assert.ok(STEPS[part[0] === "c" ? "capacitor" : "resistor"].includes(v), `${part} ${v}`);
    assert.equal(judge(id, values).won, true, `${id}: ${judge(id, values).says}`);
  }
});

test("the lamp breaks with too much, and only then", () => {
  assert.equal(judge("lamp", { r1: 10 }).broke, true);
  assert.match(judge("lamp", { r1: 27 }).says, /Too much/);
  assert.ok(!judge("lamp", { r1: 27 }).broke);
});

test("half needs the load counted: two equal resistors miss", () => {
  assert.ok(!judge("half", { r2: 1000 }).won);
  assert.match(judge("half", { r2: 5100 }).says, /Too high/);
  assert.match(judge("half", { r2: 2000 }).says, /match R1/);
});

test("the note says which way to tune", () => {
  assert.match(judge("ring", { r1: 30 }).says, /Too low/);
  assert.match(judge("ring", { r1: 30, c1: 3.3e-7 }).says, /Too high/);
  assert.match(judge("ring", { r1: 180, c1: 1.2e-6 }).says, /fades fast/);
});

test("a game whose part was deleted says so", () => {
  const a = readAnswer(...reply(GAMES[0], {}));
  delete a.parts.lamp;
  assert.match(GAMES[0].judge(a).says, /gone/);
});

test("a slider stops at the nearest real value", () => {
  assert.equal(STEPS.resistor[stopOf("resistor", 1000)], 1000);
  assert.equal(STEPS.resistor[stopOf("resistor", 1040)], 1000);
  assert.equal(STEPS.capacitor[stopOf("capacitor", 1e-6)], 1e-6);
  assert.equal(stopOf("resistor", 1e9), STEPS.resistor.length - 1);
  assert.equal(stopOf("source_v", 0), 0);
});
