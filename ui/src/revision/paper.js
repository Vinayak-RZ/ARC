/** Which questions make up a practice paper. The same number always gives the same paper, so friends can share one. */
export const LENGTH = 6;
export const newNumber = () => 1000 + Math.floor(Math.random() * 9000);

/** A small repeatable source of random numbers (mulberry32). */
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kinds of question that belong to a course. Fewer than four is too few for a paper. */
export function kindsFor(forms, concepts, subjectId) {
  const topics = new Set(concepts.filter((c) => c.subject === subjectId).map((c) => c.id));
  return forms.filter((f) => f.practice && topics.has(f.topic)).map((f) => f.id).sort();
}
export const enough = (kinds) => kinds.length >= 4;

/** [{ id, seed }]: every kind once before any comes twice, and each with its own numbers. */
export function questions(kinds, number) {
  const roll = dice(number);
  const mix = (list) => { const l = [...list]; for (let i = l.length - 1; i > 0; i -= 1) { const j = Math.floor(roll() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  return [...mix(kinds), ...mix(kinds)].slice(0, LENGTH).map((id, i) => ({ id, seed: number * 10 + i }));
}

/** "eec-204:1234" in the address. Anything else after the course gives no number. */
export function readFocus(focus) {
  const [subjectId, n] = String(focus || "").split(":");
  return { subjectId, number: /^\d{1,6}$/.test(n || "") ? Number(n) : null };
}
