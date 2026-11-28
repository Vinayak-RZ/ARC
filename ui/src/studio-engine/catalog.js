/** Studio landing cards — workspaces + generalized simulation lab categories. */

export const STUDIO_WORKSPACES = [
  {
    id: "control",
    title: "Control Studio",
    blurb: "Wire summing junctions, PID, and plant blocks. Simulate step, Bode, and margins.",
    tab: "control",
    preview: "/studio-previews/control.png",
  },
  {
    id: "digital",
    title: "Digital Studio",
    blurb: "State diagrams, transition tables, truth tables, and K-maps with sequence simulate.",
    tab: "digital",
    preview: "/studio-previews/digital.png",
  },
  {
    id: "circuits",
    title: "Circuit Studio",
    blurb: "Place parts and wires on the canvas. Use a problem’s Diagram tab to confirm topology.",
    tab: "circuits",
    preview: "/studio-previews/circuits.png",
  },
  {
    id: "diagrams",
    title: "Problem diagrams",
    blurb: "Read-only multi-panel diagrams from solved runs (schematic, block, waveforms).",
    tab: "diagrams",
    preview: "/studio-previews/diagrams.png",
  },
];

/** Generalized laboratory families — each opens one multi-topology lab. */
export const LAB_CATEGORIES = [
  {
    id: "rectifiers",
    title: "Rectifiers",
    blurb: "Half-, semi-, and full-wave; single- and three-phase. Sweep α, load type, and source inductance.",
    labId: "rectifier",
    preview: "/studio-previews/lab-rectifiers.png",
    tag: "Power electronics",
  },
  {
    id: "converters",
    title: "DC–DC converters",
    blurb: "Buck, boost, and buck-boost CCM waveforms with duty cycle and Lcrit checks.",
    labId: "converter",
    preview: "/studio-previews/lab-converters.png",
    tag: "Power electronics",
  },
  {
    id: "protection",
    title: "Protection & relays",
    blurb: "IDMT curves, CTI coordination, and relay grading for feeder protection studies.",
    labId: "idmt",
    preview: "/studio-previews/lab-protection.png",
    tag: "Power systems",
  },
  {
    id: "compensators",
    title: "Compensators",
    blurb: "Lead compensator Bode design against phase-margin targets — plant vs compensated.",
    labId: "lead",
    preview: "/studio-previews/lab-compensators.png",
    tag: "Control",
  },
];
