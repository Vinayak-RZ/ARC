const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tight = (s) => plain(s).replaceAll(" ", "");

/** Does this lesson have every word of `find`? "op amp", "op-amp" and "opamp" all mean the same. */
export function matches(lesson, find) {
  const all = plain([lesson.title, lesson.question, lesson.covers, lesson.area, ...lesson.courses].join(" "));
  return plain(find).split(" ").every((w) => all.includes(w)) || (tight(find).length > 2 && tight(all).includes(tight(find)));
}
