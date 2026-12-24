/** Plain helpers for Library > Your documents. */
export const MAX_BYTES = 20 * 1024 * 1024;

const baseName = (path) => String(path || "").split(/[\\/]/).pop();

export function titleFrom(filename) {
  return baseName(filename).replace(/\.[^.]+$/, "").replace(/[_\s]+/g, " ").trim();
}

/** The inventory has one row per chunk of text. A student thinks in files. */
export function documentsFrom(items) {
  const docs = new Map();
  for (const row of items || []) {
    const key = row.source || row.path;
    if (!key || docs.has(key)) continue;
    docs.set(key, {
      key,
      bookId: row.book_id || "",
      title: row.title || titleFrom(key),
      type: (baseName(key).split(".").pop() || "").toUpperCase(),
      subject: row.domain_tag || "",
      included: !row.source,
      unreadable: Boolean(row.low_confidence),
    });
  }
  return [...docs.values()].sort((a, b) => a.included - b.included || a.title.localeCompare(b.title, undefined, { numeric: true }));
}

/** Why a file cannot be added, or "" when it can. */
export function fileProblem(file, docs) {
  if (!/\.(pdf|md|txt)$/i.test(file.name)) return "Use a PDF, Markdown or text file.";
  if (!file.size) return "This file is empty.";
  if (file.size > MAX_BYTES) return "Larger than 20 MB.";
  if (docs.some((d) => !d.included && baseName(d.key) === file.name)) return "Already in your documents.";
  return "";
}

/** The search words without a plural "s", so "filter" and "filters" find each other. */
function stemsOf(query) {
  const words = String(query).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const long = words.filter((w) => w.length > 2);
  return [...new Set((long.length ? long : words).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w)))];
}

/**
 * The part of a passage that has the most search words, split so matches can be marked. The parser
 * leaves "[page N]" lines in PDF text: they give the real page, and an excerpt stays on one page.
 * Null when no search word is in the passage.
 */
export function excerpt(text, query, size = 320) {
  const stems = stemsOf(query);
  if (!stems.length) return null;
  const word = `(?<![\\p{L}\\p{N}])(?:${stems.join("|")})[\\p{L}\\p{N}]*`;
  const markers = [...text.matchAll(/\[page (\d+)\]/g)];
  const hits = [...text.matchAll(new RegExp(word, "giu"))].map((m) => ({
    at: m.index,
    stem: stems.find((s) => m[0].toLowerCase().startsWith(s)),
    page: markers.filter((p) => p.index < m.index).length,
  }));
  if (!hits.length) return null;

  const found = (hit) => new Set(hits.filter((h) => h.page === hit.page && h.at >= hit.at && h.at < hit.at + size - 80).map((h) => h.stem)).size;
  const best = hits.reduce((a, b) => (found(b) > found(a) ? b : a));
  const before = markers[best.page - 1];
  const pageStart = before ? before.index + before[0].length : 0;
  const pageEnd = markers[best.page]?.index ?? text.length;
  const page = before ? Number(before[1]) : markers.length ? Math.max(1, Number(markers[0][1]) - 1) : null;

  let from = Math.max(pageStart, best.at - 60);
  let to = Math.min(pageEnd, from + size);
  if (from > pageStart) from += text.slice(from, best.at).search(/\s|$/);
  if (to < pageEnd) to = Math.max(best.at + 1, from + text.slice(from, to).search(/\s\S*$/));
  const body = text.slice(from, to).replace(/\s+/g, " ").trim();
  const parts = `${from > pageStart ? "… " : ""}${body}${to < pageEnd ? " …" : ""}`.split(new RegExp(`(${word})`, "giu"));
  // Splitting on a captured group puts the matches at the odd places.
  return { page, parts: parts.map((t, i) => ({ text: t, match: i % 2 === 1 })) };
}
