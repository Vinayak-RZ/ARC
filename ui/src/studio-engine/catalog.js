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
  {
    id: "dcdc",
    title: "DC–DC converters",
    blurb: "Buck, boost, and buck-boost. Volt-second balance, ripple, and CCM or DCM.",
    tab: "dcdc",
  },
  {
    id: "rectifier",
    title: "Rectifiers",
    blurb: "Half, semi, and full converters. Firing angle, overlap, and device conduction.",
    tab: "rectifier",
  },
  {
    id: "inverter",
    title: "Inverters",
    blurb: "Six-step and SPWM waveforms and harmonics. ma above 1 stays unchecked.",
    tab: "inverter",
  },
  {
    id: "machine",
    title: "Machines",
    blurb: "Transformer tests, torque–slip, synchronous phasor, and DC shunt speed.",
    tab: "machine",
  },
  {
    id: "power",
    title: "Power one-line",
    blurb: "Two-bus load flow. Voltages move when the load changes.",
    tab: "power",
  },
  {
    id: "signals",
    title: "Signals",
    blurb: "Convolution, Fourier partial sums, and sampling with the alias drawn on top.",
    tab: "signals",
  },
  {
    id: "smith",
    title: "Smith chart",
    blurb: "Load reflection coefficient and VSWR. scikit-rf when it is installed.",
    tab: "smith",
  },
  {
    id: "bridge",
    title: "Measurements",
    blurb: "Wheatstone, Kelvin, Maxwell, Hay, and Schering balance.",
    tab: "bridge",
  },
  {
    id: "circuit-study",
    title: "Circuit studies",
    blurb: "Thevenin equivalent, a diode load line, and an AC phasor.",
    tab: "circuit",
  },
  {
    id: "digital-timing",
    title: "Gate timing",
    blurb: "A short AND, OR, NOT chain and its timing strip, beside Digital Studio.",
    tab: "timing",
  },
  {
    id: "meter",
    title: "Meter extension",
    blurb: "Ammeter shunt and voltmeter multiplier.",
    tab: "meter",
  },
];

/** Course labs now live on the syllabus studio cards. */
export const LAB_CATEGORIES = [];
