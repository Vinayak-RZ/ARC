/** Geometry for "select a region". Boxes are {left, top, right, bottom} in CSS pixels. */

export function boxFrom(a, b) {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    right: Math.max(a.x, b.x),
    bottom: Math.max(a.y, b.y),
  };
}

/** Text whose centre is inside the box, in reading order. New lines follow the page's own lines. */
export function textInBox(items, box) {
  let text = "";
  let last = null;
  for (const it of items) {
    const x = (it.left + it.right) / 2;
    const y = (it.top + it.bottom) / 2;
    if (!it.text.trim() || x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
    if (last) text += Math.abs(y - last.y) > (it.bottom - it.top) / 2 ? "\n" : it.left - last.right > 1 ? " " : "";
    text += it.text;
    last = { y, right: it.right };
  }
  return text.trim();
}

/** The box as fractions of the page, so it means the same at any zoom. */
export function asFractions(box, width, height) {
  const f = (v, size) => Math.round(Math.min(1, Math.max(0, v / size)) * 1e4) / 1e4;
  return [f(box.left, width), f(box.top, height), f(box.right, width), f(box.bottom, height)];
}
