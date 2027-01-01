import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { bcSubject } from "../bcSubject.js";
import { cleanProfile, EMPTY, homeLesson, isYours, SEMESTER_SUBJECTS, SUBJECTS, suggestLesson, yoursFirst } from "./profile.js";

const repo = new URL("../../../", import.meta.url);
const text = (path) => readFileSync(new URL(path, repo), "utf8");
const me = (patch) => ({ ...EMPTY, ...patch });
const same = (x) => x;

const dir = "ui/src/explore/lessons/";
const lessons = await Promise.all(
  readdirSync(new URL(dir, repo)).map(async (id) => ({ id, ...(await import(new URL(`${dir}${id}/meta.js`, repo))).default })),
);

test("saved answers that are damaged or unknown are left out, one at a time", () => {
  for (const raw of [null, undefined, "x", 3, []]) assert.equal(cleanProfile(raw), null);
  assert.deepEqual(cleanProfile({}), EMPTY);
  assert.deepEqual(cleanProfile({ name: "  Asha ", semester: 9, favourites: ["power", "power", "cooking", 4] }), { name: "Asha", semester: null, favourites: ["power"] });
  assert.deepEqual(cleanProfile({ name: 4, semester: "3", favourites: "power" }), EMPTY);
  assert.equal(cleanProfile({ name: "a".repeat(90) }).name.length, 40);
});

test("favourites come first in the order picked, then the semester, and the rest keep their order", () => {
  const list = ["circuits", "signals", "control", "power", "pe", "ml", "maths"];
  assert.deepEqual(yoursFirst(list, same, EMPTY), list);
  assert.deepEqual(yoursFirst(list, same, me({ favourites: ["maths", "control"], semester: 5 })), ["maths", "control", "pe", "power", "ml", "circuits", "signals"]);
  assert.deepEqual(yoursFirst(list, same, me({ semester: 8 })), list);
  assert.equal(isYours("power", me({ semester: 5 })), true);
  assert.equal(isYours("power", me({ semester: 1 })), false);
});

test("the suggested lesson fits the answers and has not been finished", () => {
  const two = [
    { id: "a", area: "Circuits" },
    { id: "b", area: "Power systems" },
    { id: "c", area: "Power systems" },
  ];
  assert.equal(suggestLesson(two, {}, EMPTY), null);
  assert.equal(suggestLesson(two, {}, me({ favourites: ["power"] })).id, "b");
  const done = { b: { steps: [0], total: 1 } };
  assert.equal(suggestLesson(two, done, me({ favourites: ["power"] })).id, "c");
  assert.equal(suggestLesson(two, done, me({ favourites: ["ml"] })), null);
  for (const [key] of SUBJECTS) assert.ok(suggestLesson(lessons, {}, me({ favourites: [key] })), `${key} has a lesson`);
});

test("Home keeps a lesson that is half done, and otherwise offers one that fits", () => {
  const two = [{ id: "a", area: "Circuits" }, { id: "b", area: "Power systems" }];
  const fan = me({ favourites: ["power"] });
  assert.equal(homeLesson(two, {}, two[0], EMPTY).id, "a");
  assert.equal(homeLesson(two, {}, two[0], fan).id, "b");
  assert.equal(homeLesson(two, { a: { steps: [0], total: 3 } }, two[0], fan).id, "a");
  assert.equal(homeLesson(two, { a: { steps: [0], total: 1 } }, two[0], fan).id, "b");
});

test("each semester's subjects have a lesson for one of its courses", () => {
  const parts = text("src/electrical_engineer/learn/curriculum.yaml").split(/^ *- n: /m).slice(1);
  assert.equal(parts.length, 8);
  for (const part of parts) {
    const n = parseInt(part, 10);
    const codes = [...part.matchAll(/code: *"?([A-Z]{3}-\d{3})/g)].map((m) => m[1]);
    for (const subject of SEMESTER_SUBJECTS[n] || []) {
      assert.ok(lessons.some((l) => bcSubject(l.area) === subject && l.courses.some((c) => codes.includes(c))), `semester ${n}: ${subject}`);
    }
  }
});

test("the page and the server know the same subjects", () => {
  const line = text("src/electrical_engineer/learn/profile.py").match(/^SUBJECTS = \((.*)\)/m)[1];
  assert.deepEqual([...line.matchAll(/"(\w+)"/g)].map((m) => m[1]), SUBJECTS.map(([key]) => key));
});
