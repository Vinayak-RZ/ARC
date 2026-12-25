import { matches } from "./find.js";
import { lazy } from "react";

// Each folder in ./lessons is one lesson: meta.js says what it is, index.jsx is the lesson itself.
const metas = import.meta.glob("./lessons/*/meta.js", { eager: true, import: "default" });
const pages = import.meta.glob("./lessons/*/index.jsx");

const AREAS = ["Circuits", "Electronics", "Signals", "Control", "Machines", "Power electronics", "Power systems", "Communication", "Measurements", "Machine learning", "Maths"];
const rank = (area) => (AREAS.indexOf(area) + 1 || AREAS.length + 1);

/** Every Explore lesson, by area and then by its `order`. */
export const LESSONS = Object.entries(metas)
  .map(([path, meta]) => {
    const id = path.split("/")[2];
    return { ...meta, id, Component: lazy(pages[`./lessons/${id}/index.jsx`]) };
  })
  .sort((a, b) => rank(a.area) - rank(b.area) || a.order - b.order);

export const lessonById = (id) => LESSONS.find((l) => l.id === id) || null;
export const lessonsForCourse = (code) => LESSONS.filter((l) => l.courses.includes(code));
export const lessonsForTopic = (id) => LESSONS.filter((l) => l.topics?.includes(id));
/** Lessons by area. With `find`, only those where every word appears in the title, question, textbook names, area or course code. */
export function lessonAreas(find = "") {
  const list = LESSONS.filter((l) => matches(l, find));
  return [...new Set(list.map((l) => l.area))].map((area) => ({ area, lessons: list.filter((l) => l.area === area) }));
}

/** Lessons to show on Home. They change each day, and each comes from a different area. */
export function todaysLessons(day = Math.floor(Date.now() / 86_400_000), count = 4) {
  const areas = [...new Set(LESSONS.map((l) => l.area))];
  return Array.from({ length: Math.min(count, areas.length) }, (_, i) => {
    const mine = LESSONS.filter((l) => l.area === areas[(day + i * 3) % areas.length]);
    return mine[day % mine.length];
  }).filter((l, i, all) => all.indexOf(l) === i);
}
