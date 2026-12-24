/** Cells are numbered 0 to 15, with A as the 8s bit, then B, C and D. */
export const NAMES = ["A", "B", "C", "D"];
export const GRAY = [0, 1, 3, 2];
/** Cell numbers in the order a K-map draws them: rows are AB, columns are CD. */
export const ORDER = GRAY.flatMap((ab) => GRAY.map((cd) => ab * 4 + cd));
const bitsIn = (n) => n.toString(2).replace(/0/g, "").length;

/**
 * Do these cells make a group? A group is every cell that shares some inputs.
 * Returns { ok, term } with term as [name, value] pairs, or { ok: false, why }.
 */
export function group(cells) {
  const set = [...new Set(cells)];
  if (!set.length) return { ok: false, why: "empty" };
  const all = set.reduce((a, b) => a & b);
  const free = set.reduce((a, b) => a | b) ^ all;
  if (bitsIn(set.length) !== 1) return { ok: false, why: "count" };
  if (set.length !== 2 ** bitsIn(free)) return { ok: false, why: "shape" };
  return { ok: true, term: NAMES.map((n, i) => [n, (all >> (3 - i)) & 1, (free >> (3 - i)) & 1]).filter((x) => !x[2]).map(([n, v]) => [n, v]) };
}
/** Cells a term covers. */
export const covers = (term) => Array.from({ length: 16 }, (_, m) => m).filter((m) => term.every(([n, v]) => ((m >> (3 - NAMES.indexOf(n))) & 1) === v));
/** A term in plain words: "not B and D". */
export const words = (term) => (term.length ? term.map(([n, v]) => (v ? n : `not ${n}`)).join(" and ") : "always on");

/** The cheapest cover of `ones`, using `any` cells freely: `cost` gives each term's price, by default one per group. */
export function fewest(ones, any = [], cost = () => 1) {
  const allowed = new Set([...ones, ...any]);
  const terms = [];
  for (let i = 0; i < 81; i += 1) {
    const term = NAMES.map((n, k) => [n, Math.floor(i / 3 ** k) % 3]).filter(([, v]) => v < 2);
    const cells = covers(term);
    if (cells.every((c) => allowed.has(c))) terms.push({ cells, price: cost(term) });
  }
  let best = Infinity;
  const search = (left, spent) => {
    if (spent >= best) return;
    if (!left.length) { best = spent; return; }
    for (const t of terms) if (t.cells.includes(left[0])) search(left.filter((m) => !t.cells.includes(m)), spent + t.price);
  };
  search(ones, 0);
  return best;
}
/** Wires into the gates that make a term. */
export const wires = (term) => term.length;

export const CORNERS = [0, 2, 8, 10];
export const MIXED = [0, 2, 4, 5, 7, 8, 10, 13, 15];
/** Digits that light the bottom left bar of a seven-segment display, and the inputs that never happen. */
export const BAR = [0, 2, 6, 8];
export const NEVER = [10, 11, 12, 13, 14, 15];
