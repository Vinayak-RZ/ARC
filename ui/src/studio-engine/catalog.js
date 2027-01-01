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
    blurb: "Turn a DC voltage down or up. See the ripple, and when the current stops between pulses.",
    tab: "dcdc",
    preview: "/studio-previews/dcdc.png",
  },
  {
    id: "rectifier",
    title: "Rectifiers",
    blurb: "Turn AC into DC. Move the firing angle and watch the output change shape.",
    tab: "rectifier",
    preview: "/studio-previews/rectifier.png",
  },
  {
    id: "inverter",
    title: "Inverters",
    blurb: "Make AC from DC with a square wave or pulse-width switching, and see the harmonics.",
    tab: "inverter",
    preview: "/studio-previews/inverter.png",
  },
  {
    id: "machine",
    title: "Machines",
    blurb: "Hang things on a motor until it stalls, then swap its rotor. Also a transformer, a generator and a DC motor.",
    tab: "machine",
    preview: "/studio-previews/machine.png",
  },
  {
    id: "power",
    title: "Power one-line",
    blurb: "Feed a town over a line. Watch the voltage sag, and find where it collapses.",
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
    title: "Transmission lines",
    blurb: "Watch a wave run to its load and come back. Match it with a stub.",
    tab: "smith",
    preview: "/studio-previews/smith.png",
  },
  {
    id: "bridge",
    title: "Measurements",
    blurb: "Balance a bridge to find an unknown part: Wheatstone, Kelvin, Maxwell, Hay, Schering.",
    tab: "bridge",
    preview: "/studio-previews/bridge.png",
  },
  {
    id: "circuit-study",
    title: "Circuit studies",
    blurb: "Thevenin, a diode's load line, and voltage and current as arrows.",
    tab: "circuit",
    preview: "/studio-previews/circuit.png",
  },
  {
    id: "meter",
    title: "Meter extension",
    blurb: "Make a small meter read more amps or more volts with one resistor.",
    tab: "meter",
    preview: "/studio-previews/meter.png",
  },
];

/** Course labs now live on the syllabus studio cards. */
export const LAB_CATEGORIES = [];
