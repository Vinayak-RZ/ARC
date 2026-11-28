/** Studio landing cards — workspaces + links into registered simulation labs. */

export const STUDIO_WORKSPACES = [
  {
    id: "control",
    title: "Control block diagrams",
    blurb: "Wire summing junctions, PID, and plant blocks. Simulate step, Bode, and margins.",
    tab: "control",
  },
  {
    id: "digital",
    title: "Digital — FSM & logic",
    blurb: "State diagrams, transition tables, truth tables, and K-maps with sequence simulate.",
    tab: "digital",
  },
  {
    id: "circuits",
    title: "Circuit diagrams",
    blurb: "Place parts and wires on the canvas. Use a problem’s Diagram tab to confirm topology.",
    tab: "circuits",
  },
  {
    id: "diagrams",
    title: "Problem diagrams",
    blurb: "Read-only multi-panel diagrams from solved runs (schematic, block, waveforms).",
    tab: "diagrams",
  },
];