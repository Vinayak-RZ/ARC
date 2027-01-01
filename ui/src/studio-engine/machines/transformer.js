/**
 * The page's own small model of a transformer known by its two tests, so that a switch or a drag answers at once.
 * Arc's Python model gives the checked numbers; transformer.test.js holds this to it. Keys are the ones Arc's model uses:
 * oc is the test with nothing connected (low side), sc the test with the output shorted (high side).
 */
/** What can be connected, in kVA. The first four together are the 10 kVA it is built for. */
export const LOADS = [
  { id: "house1", name: "first house", kva: 2 },
  { id: "house2", name: "second house", kva: 2 },
  { id: "house3", name: "third house", kva: 2 },
  { id: "shop", name: "workshop", kva: 4 },
  { id: "car", name: "car charger", kva: 5 },
];
const TESTS = { kva: 10, v_lv: 230, v_hv: 2300, oc_v: 230, oc_i: 2, oc_p: 200, sc_v: 120, sc_i: 4, sc_p: 300 };
/** `own`: kVA set by hand, on top of what is switched on. */
export const START = { ...TESTS, pf: 0.8, on: ["house1", "house2", "house3", "shop"], own: 0 };
export const LIMITS = { kva: [0.1, 1000000], v_hv: [10, 1000000], oc_p: [0.1, 1000000], sc_p: [0.1, 1000000], pf: [0, 1], load: [0, 1000] };
export const MOST = 1.5; // the slider goes to half as much again as the rating

export const connected = (t) => Math.max(0, t.own + LOADS.filter((l) => t.on.includes(l.id)).reduce((a, l) => a + l.kva, 0));
export const share = (t) => connected(t) / t.kva;

/** Everything at this share of the rated load. */
export function at(t, x = share(t)) {
  const full = t.sc_p * ((t.kva * 1000) / t.v_hv / t.sc_i) ** 2; // the short-circuit test, moved to the rated current
  const copper = x * x * full, iron = t.oc_p, given = x * t.kva * 1000 * t.pf, taken = given + copper + iron;
  return { x, full, copper, iron, lost: copper + iron, given, taken, efficiency: (100 * given) / taken, best: Math.sqrt(iron / full) };
}

/** The circuit behind the two tests. */
export function inside(t) {
  const iw = t.oc_p / t.oc_v, im = Math.sqrt(Math.max(0, t.oc_i ** 2 - iw ** 2)), req = t.sc_p / t.sc_i ** 2;
  return { r0: t.oc_v ** 2 / t.oc_p, x0: im > 1e-15 ? t.oc_v / im : Infinity, req, xeq: Math.sqrt(Math.max(0, (t.sc_v / t.sc_i) ** 2 - req ** 2)) };
}
/** Watts can never be more than volts times amps. */
export const top = (t) => ({ oc_p: t.oc_v * t.oc_i, sc_p: t.sc_v * t.sc_i });

/** What Arc's model is asked. */
export const question = (t) => ({ kind: "transformer", ...Object.fromEntries(Object.keys(TESTS).map((k) => [k, t[k]])), pf: t.pf, load_frac: share(t) });

/** Values another page sent, on top of the usual ones. */
export function sentTransformer(values = {}) {
  const read = (key, usual, [lo, hi]) => { const v = values[key], n = Number(v); return v === undefined || v === null || v === "" || !Number.isFinite(n) ? usual : Math.min(hi, Math.max(lo, n)); };
  const t = { ...START, on: [] };
  for (const key of Object.keys(TESTS)) t[key] = read(key, TESTS[key], [1e-6, 1e9]);
  t.pf = read("pf", 0.8, LIMITS.pf);
  const x = read("load_frac", 1, [0, 1000]);
  return x === 1 && t.kva === START.kva ? { ...t, on: START.on } : { ...t, own: x * t.kva };
}
