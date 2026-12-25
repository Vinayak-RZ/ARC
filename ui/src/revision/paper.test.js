import test from "node:test";
import assert from "node:assert/strict";
import { LENGTH, enough, kindsFor, newNumber, questions, readFocus } from "./paper.js";

const TEN = "abcdefghij".split("");

test("one number is one paper, and another number is another", () => {
  assert.deepEqual(questions(TEN, 1234), questions(TEN, 1234));
  const papers = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(questions(TEN, 1000 + i).map((q) => q.id))));
  assert.ok(papers.size > 45);
});

test("no kind comes twice while another has not come once", () => {
  for (let n = 1000; n < 1100; n += 1) {
    assert.equal(new Set(questions(TEN, n).map((q) => q.id)).size, LENGTH);
    const four = questions(["a", "b", "c", "d"], n);
    assert.equal(four.length, LENGTH);
    assert.equal(new Set(four.slice(0, 4).map((q) => q.id)).size, 4);
    assert.equal(new Set(four.map((q) => q.seed)).size, LENGTH);
  }
});

test("every kind gets its turn", () => {
  const seen = new Set();
  for (let n = 1000; n < 1040; n += 1) for (const q of questions(TEN, n)) seen.add(q.id);
  assert.equal(seen.size, TEN.length);
});

test("a course offers the kinds of its own topics", () => {
  const concepts = [{ id: "bode", subject: "eec-204" }, { id: "slip", subject: "eec-206" }];
  const forms = [{ id: "x", topic: "bode", practice: true }, { id: "y", topic: "slip", practice: true }, { id: "z", topic: "bode", practice: false }];
  assert.deepEqual(kindsFor(forms, concepts, "eec-204"), ["x"]);
  assert.ok(!enough(["x"]) && enough(["a", "b", "c", "d"]));
});

test("the address holds the course and the number", () => {
  assert.deepEqual(readFocus("eec-204:1234"), { subjectId: "eec-204", number: 1234 });
  for (const odd of ["eec-204", "eec-204:", "eec-204:abc", "eec-204:-1", "eec-204:1e9"]) assert.equal(readFocus(odd).number, null);
  for (let i = 0; i < 100; i += 1) assert.match(String(newNumber()), /^\d{4}$/);
});
