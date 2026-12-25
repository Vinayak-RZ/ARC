/* The wire: a list of pieces, each in the colours of what it crosses, with beads that keep their spacing from one piece to the next. */
const ground = (parent, x, y, k, colour) => BC.svg("path", { class: "w", stroke: colour, d: `M${x} ${y - 6}V${y}M${x - 24 * k} ${y}h${48 * k}M${x - 15 * k} ${y + 13 * k}h${30 * k}M${x - 6 * k} ${y + 26 * k}h${12 * k}` }, parent);
const WIRE = (root) => {
  let beads = [], lines = [], gap = 40;
  return {
    clear() { root.replaceChildren(); beads = []; lines = []; },
    lay(pieces, small) {
      gap = small ? 44 : 70; let gone = 0; const g = BC.svg("g", {}); root.prepend(g);
      for (const [d, c] of pieces) {
        lines.push(BC.svg("path", { class: "w", stroke: c.line, d }, g));
        const b = BC.svg("path", { class: "beads", stroke: c.bead, "stroke-dasharray": `0 ${gap}`, d }, g); beads.push([b, gone % gap]); gone += b.getTotalLength();
      }
    },
    set(i, d) { lines[i]?.setAttribute("d", d); beads[i]?.[0].setAttribute("d", d); },
    run(px) { for (const [b, off] of beads) b.setAttribute("stroke-dashoffset", (off - px).toFixed(1)); },
  };
};
