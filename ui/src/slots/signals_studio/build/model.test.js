import test from "node:test";
import assert from "node:assert/strict";
import { BLOCKS, EXPERIMENTS, GAMES, match, RATE, run, spectrum, startsOf } from "./model.js";

const block = (id, type, params = {}) => ({ id, type, params: { ...startsOf(type), ...params } });
const lines = (y) => spectrum(y).map((v, f) => [f, v]).filter(([, v]) => v > 0.05).map(([f]) => f);
const out = (blocks, wires, id) => run(blocks, wires).out.get(id);
const near = (got, want, by = 0.01) => assert.ok(Math.abs(got - want) < by, `${got} is not ${want}`);

test("a sine is one line of its own amplitude", () => {
  const s = spectrum(out([block("s", "sine", { f: 7, a: 1.5 })], [], "s"));
  near(s[7], 1.5);
  assert.deepEqual(s.map((v, f) => [f, v]).filter(([, v]) => v > 0.001).map(([f]) => f), [7]);
});

test("multiplying two tones makes their sum and difference", () => {
  const y = out([block("a", "sine", { f: 3 }), block("b", "sine", { f: 40 }), block("x", "multiply")], [{ source: "a", target: "x", input: 0 }, { source: "b", target: "x", input: 1 }], "x");
  assert.deepEqual(lines(y), [37, 43]);
});

test("a filter passes, and is 3 dB down at its cutoff", () => {
  for (const order of [2, 4, 8]) {
    const at = (type, f) => spectrum(out([block("s", "sine", { f }), block("f", type, { fc: 20, order })], [{ source: "s", target: "f", input: 0 }], "f"))[f];
    near(at("lowpass", 20), Math.SQRT1_2, 0.005);
    near(at("highpass", 20), Math.SQRT1_2, 0.005);
    near(at("lowpass", 2), 1, 0.01);
    assert.ok(at("lowpass", 80) < 0.07);
    assert.ok(at("highpass", 5) < 0.07);
  }
});

test("a low cutoff has settled", () => {
  for (const order of [4, 8]) {
    const y = out([block("s", "sine", { f: 1 }), block("f", "lowpass", { fc: 1, order })], [{ source: "s", target: "f", input: 0 }], "f");
    near(spectrum(y)[1], Math.SQRT1_2, 0.005);
  }
});

test("each experiment does what its hint says", () => {
  const radio = EXPERIMENTS.radio;
  assert.deepEqual(lines(out(radio.blocks, radio.wires, "f")), [3]);
  const alias = EXPERIMENTS.alias;
  const faster = alias.blocks.map((b) => (b.id === "h" ? { ...b, params: { fs: 60 } } : b.id === "f" ? { ...b, params: { ...b.params, fc: 30 } } : b));
  assert.deepEqual(lines(out(faster, alias.wires, "f")), [13]);
});

test("only the blocks in a loop are marked", () => {
  const blocks = [block("a", "gain"), block("b", "delay"), block("c", "gain")];
  const wires = [{ source: "b", target: "a", input: 0 }, { source: "a", target: "b", input: 0 }, { source: "a", target: "c", input: 0 }];
  assert.deepEqual([...run([blocks[2], blocks[0], blocks[1]], wires).looped].sort(), ["a", "b"]);
});

test("sampling 13 Hz at 16 a second gives 3 Hz back", () => {
  const { blocks, wires } = EXPERIMENTS.alias;
  const y = out(blocks, wires, "f");
  assert.equal(lines(y)[0], 3);
  assert.deepEqual(lines(y), [3]);
});

test("a loop is reported, and an empty input is silent", () => {
  const blocks = [block("g", "gain"), block("d", "delay")];
  const { looped, out: o } = run(blocks, [{ source: "g", target: "d", input: 0 }, { source: "d", target: "g", input: 0 }]);
  assert.deepEqual([...looped].sort(), ["d", "g"]);
  assert.equal(o.get("g").length, RATE);
  assert.ok(run([block("a", "add")], []).out.get("a").every((v) => v === 0));
});

test("every experiment is wired to blocks and inputs that exist", () => {
  for (const [id, e] of Object.entries(EXPERIMENTS)) {
    const types = new Map(e.blocks.map((b) => [b.id, b.type]));
    assert.ok(types.has(e.probe), id);
    for (const w of e.wires) assert.ok(types.has(w.source) && w.input < BLOCKS[types.get(w.target)].inputs, id);
    assert.equal(run(e.blocks, e.wires).looped.size, 0, id);
    for (const b of e.blocks) for (const [key, , min, max] of BLOCKS[b.type].params) assert.ok(b.params[key] >= min && b.params[key] <= max, `${id} ${b.id} ${key}`);
  }
});

test("no game starts won, and each can be won", () => {
  const set = (g, changes) => g.blocks.map((b) => ({ ...b, params: { ...b.params, ...changes[b.id] } }));
  const wins = {
    rescue: { f: { fc: 7 } },
    square: { b: { f: 6, a: 0.4 }, c: { f: 10, a: 0.25 } },
    chord: { a: { f: 3 }, b: { f: 11, a: 0.5 } },
    alias: { h: { fs: 100 }, f: { fc: 20 } },
  };
  for (const [id, g] of Object.entries(GAMES)) {
    const score = (changes) => match(run(set(g, changes), g.wires).out.get(g.probe), g.target()).score;
    assert.ok(score({}) < g.need - 0.03, `${id} starts at ${score({})}`);
    assert.ok(score(wins[id]) >= g.need, `${id} solved scores ${score(wins[id])}`);
  }
});

test("two sines are not enough for the square", () => {
  const g = GAMES.square;
  const blocks = g.blocks.map((b) => (b.id === "b" ? { ...b, params: { ...b.params, f: 6, a: 0.45 } } : b));
  assert.ok(match(run(blocks, g.wires).out.get(g.probe), g.target()).score < g.need);
});

test("a delayed copy still matches", () => {
  const y = GAMES.rescue.target();
  const late = y.map((_, i) => y[(i - 512 + y.length) % y.length]);
  assert.ok(match(late, y).score > 0.99);
});
