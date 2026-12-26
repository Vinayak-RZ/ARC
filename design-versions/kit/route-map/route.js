// Pure geometry for the route: one wire that winds down the page, with a stop in every cell.
export const CELL = 136;
export const ROW = 134;
export const STOP_Y = 40; // the wire runs this far below the top of a row

export const columnsFor = (width) => Math.max(3, Math.min(8, Math.floor(width / CELL)));

/** Every stop in riding order: each area's own stop, then its topics. */
export const stopsOf = (stages) =>
  stages.flatMap((stage) => [{ key: `area-${stage.lane}`, stage }, ...stage.topics.map((topic) => ({ key: topic.id, stage, topic }))]);

/** Centre of stop `t`. Every second row runs right to left. A fraction lies between two stops. */
export function pointAt(t, cols, cw) {
  const row = Math.floor(t / cols);
  const along = t - row * cols;
  const x = (c) => ((row % 2 ? cols - 1 - c : c) + 0.5) * cw;
  if (along <= cols - 1) return { x: x(along), y: row * ROW + STOP_Y };
  // round the bend: out, down, and back in
  const f = along - (cols - 1);
  const edge = row % 2 ? 6 : cols * cw - 6;
  const end = x(cols - 1);
  const out = f < 0.25 ? f / 0.25 : f > 0.75 ? (1 - f) / 0.25 : 1;
  return { x: end + (edge - end) * out, y: (row + Math.max(0, Math.min(1, (f - 0.25) / 0.5))) * ROW + STOP_Y };
}

/** The wire from stop `a` to stop `b`, as an SVG path with rounded bends. */
export function wire(a, b, cols, cw) {
  const R = 22;
  const p = pointAt(a, cols, cw);
  let d = `M${p.x} ${p.y}`;
  for (let row = Math.floor(a / cols); ; row += 1) {
    const last = row * cols + cols - 1;
    if (b <= last) {
      const q = pointAt(b, cols, cw);
      return `${d}H${q.x}`;
    }
    const left = row % 2 === 1;
    const edge = left ? 6 : cols * cw - 6;
    const s = left ? 1 : -1;
    const y = row * ROW + STOP_Y;
    d += `H${edge + s * R}Q${edge} ${y} ${edge} ${y + R}V${y + ROW - R}Q${edge} ${y + ROW} ${edge + s * R} ${y + ROW}`;
  }
}

/** The place on the wire nearest to a point, as a stop number with a fraction. */
export function nearest(x, y, cols, cw, count) {
  const row = Math.max(0, Math.min(Math.ceil(count / cols) - 1, Math.round((y - STOP_Y) / ROW)));
  const c = Math.max(0, Math.min(cols - 1, x / cw - 0.5));
  return Math.min(count - 1, row * cols + (row % 2 ? cols - 1 - c : c));
}
