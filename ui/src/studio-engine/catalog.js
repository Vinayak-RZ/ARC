/** Studio landing cards — workspaces + generalized simulation lab categories. */

export const STUDIO_WORKSPACES = [
  {
    id: "control",
    title: "Control Studio",
    blurb: "Wire a loop from summing junctions, PID and plant blocks. Read the step response, Bode plot and stability margins.",
    tab: "control",
    preview: "/studio-previews/control.png",
  },
  {
    id: "digital",
    title: "Digital Studio",
    blurb: "Draw a state machine, fill its tables, minimise with a K-map and simulate an input sequence.",
    tab: "digital",
    preview: "/studio-previews/digital.png",
  },
  {
    id: "circuits",
    title: "Circuit Studio",
    blurb: "Draw a circuit, run a transient or AC sweep and read the waveforms.",
    tab: "circuits",
    preview: "/studio-previews/circuits.png",
  },
  {
    id: "dcdc",
    title: "DC–DC converters",
    blurb: "Buck, boost, and buck-boost. Volt-second balance, ripple, and CCM or DCM.",
    tab: "dcdc",
    preview: "/studio-previews/dcdc.png",
  },
  {
    id: "rectifier",
    title: "Rectifiers",
    blurb: "Half, semi, and full converters. Firing angle, overlap, and device conduction.",
    tab: "rectifier",
    preview: "/studio-previews/rectifier.png",
  },
  {
    id: "inverter",
    title: "Inverters",
    blurb: "Six-step and SPWM waveforms and harmonics. ma above 1 stays unchecked.",
    tab: "inverter",
    preview: "/studio-previews/inverter.png",
  },
  {
    id: "machine",
    title: "Machines",
    blurb: "Transformer tests, torque–slip, synchronous phasor, and DC shunt speed.",
    tab: "machine",
    preview: "/studio-previews/machine.png",
  },
  {
    id: "power",
    title: "Power one-line",
    blurb: "Two-bus load flow. Voltages move when the load changes.",
    tab: "power",
    preview: "/studio-previews/power.png",
  },
  {
    id: "signals",
    title: "Signals Studio",
    blurb: "Slide a convolution, build a Fourier series, drag poles on the s-plane, and watch a sample alias.",
    tab: "signals",
    preview: "/studio-previews/signals.png",
  },
  {
    id: "smith",
    title: "Smith chart",
    blurb: "Load reflection coefficient and VSWR on the chart.",
    tab: "smith",
    preview: "/studio-previews/smith.png",
  },
  {
    id: "bridge",
    title: "Measurements",
    blurb: "Wheatstone, Kelvin, Maxwell, Hay, and Schering balance.",
    tab: "bridge",
    preview: "/studio-previews/bridge.png",
  },
  {
    id: "circuit-study",
    title: "Circuit studies",
    blurb: "Thevenin equivalent, a diode load line, and an AC phasor.",
    tab: "circuit",
    preview: "/studio-previews/circuit.png",
  },
  {
    id: "digital-timing",
    title: "Gate timing",
    blurb: "A short AND, OR, NOT chain and its timing strip, beside Digital Studio.",
    tab: "timing",
    preview: "/studio-previews/timing.png",
  },
  {
    id: "meter",
    title: "Meter extension",
    blurb: "Ammeter shunt and voltmeter multiplier.",
    tab: "meter",
    preview: "/studio-previews/meter.png",
  },
];

/** Course labs now live on the syllabus studio cards. */
export const LAB_CATEGORIES = [];
