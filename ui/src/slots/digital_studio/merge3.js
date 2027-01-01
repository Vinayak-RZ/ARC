const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** An object's fields, or a list's rows by their id (a state table's rows by state and input); null for anything else. */
function parts(v) {
  if (!v || typeof v !== "object") return null;
  if (!Array.isArray(v)) return new Map(Object.entries(v));
  const key = (r) => r?.id ?? (r?.state != null ? `${r.state}/${r.input}` : null);
  const out = new Map(v.map((r) => [key(r), r]));
  return out.size === v.length && !out.has(null) ? out : null;
}

/**
 * Two edits of the same diagram, both kept: `mine` and `theirs` each started from `base`.
 * Where both changed the same value, mine stays: it is what the student is looking at.
 */
export function merge3(base, mine, theirs) {
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  const [b, m, t] = [base, mine, theirs].map(parts);
  if (!m || !t || Array.isArray(mine) !== Array.isArray(theirs)) return mine;
  const out = new Map();
  for (const k of new Set([...t.keys(), ...m.keys()])) {
    const v = merge3(b?.get(k), m.get(k), t.get(k));
    if (v !== undefined) out.set(k, v);
  }
  return Array.isArray(mine) ? [...out.values()] : Object.fromEntries(out);
}

/**
 * An edit waiting its turn to be saved. make() builds the diagram from what is on screen; `base` is what was last saved.
 * If another session has come on screen by then, make() would read that one, so the edit as it was made
 * goes on top of the edited session's own stored copy instead.
 */
export function holdEdit(make, base) {
  const asEdited = make();
  return (stillOpen, stored) => (stillOpen ? make() : merge3(base, asEdited, stored));
}
