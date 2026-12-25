import test from "node:test";
import assert from "node:assert/strict";
import { documentsFrom, excerpt, fileProblem, titleFrom } from "./documents.js";

test("chunks of one file are one document, own files first", () => {
  const docs = documentsFrom([
    { path: "seed/ohm.md", book_id: "oer", title: "Ohm's Law" },
    { source: "C:\\corpus\\L19\\L19_OpAmp.pdf", path: "a-0.txt", book_id: "L19_OpAmp", domain_tag: "electronics" },
    { source: "C:\\corpus\\L19\\L19_OpAmp.pdf", path: "a-1.txt", book_id: "L19_OpAmp", domain_tag: "electronics" },
  ]);
  assert.deepEqual(docs.map((d) => [d.title, d.type, d.included]), [["L19 OpAmp", "PDF", false], ["Ohm's Law", "MD", true]]);
});

test("a title keeps dots inside the name", () => {
  assert.equal(titleFrom("Module 3.1_array.pdf"), "Module 3.1 array");
});

test("a file that cannot be added says why", () => {
  const docs = documentsFrom([{ source: "/c/x/tut.pdf", path: "p" }]);
  assert.match(fileProblem({ name: "a.pptx", size: 5 }, docs), /PDF/);
  assert.match(fileProblem({ name: "a.pdf", size: 21 * 1024 * 1024 }, docs), /20 MB/);
  assert.match(fileProblem({ name: "tut.pdf", size: 5 }, docs), /Already/);
  assert.equal(fileProblem({ name: "b.PDF", size: 5 }, docs), "");
});

test("an excerpt marks matches and gives the real page", () => {
  const text = "tail of page four [page 5]\nFilters use op amps.\n[page 6]\nOther";
  const hit = excerpt(text, "op amps filter");
  assert.equal(hit.page, 5);
  assert.deepEqual(hit.parts.filter((p) => p.match).map((p) => p.text), ["Filters", "amps"]);
  assert.ok(!hit.parts.some((p) => p.text.includes("[page")));
  assert.equal(excerpt(text, "tail").page, 4);
  assert.equal(excerpt("no pages here", "pages").page, null);
  assert.equal(excerpt(text, "transformer"), null);
  assert.equal(excerpt("a camp site", "amp"), null);
  assert.equal(excerpt(text, "?!"), null);
});

test("an excerpt shows the page with the most search words, in whole words", () => {
  const text = `[page 1]\nAn amp is a device. ${"filler words here ".repeat(30)}\n[page 2]\nThe ideal amp has infinite gain.`;
  const hit = excerpt(text, "ideal amp gain");
  assert.equal(hit.page, 2);
  assert.equal(hit.parts.map((p) => p.text).join(""), "The ideal amp has infinite gain.");
  assert.match(excerpt(text, "device").parts.map((p) => p.text).join(""), /(filler|words|here) …$/);
});
