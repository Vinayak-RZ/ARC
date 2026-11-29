/** Starter graphs on the Circuit Studio canvas.
 * One wire per port. n1 is the diode anode and the source +. Rotation is clockwise. */

const S = "arc.circuit.v1";

function g(nodes, edges) {
  return { schema: S, nodes, edges };
}

const GND = { id: "gnd", type: "ground", refdes: "GND", value: 0, unit: "", x: 40, y: 300, rot: 0 };

export const BUCK = g(
  [
    { id: "vin", type: "source_v", refdes: "Vin", value: 12, unit: "V", x: 40, y: 120, rot: 0 },
    { id: "sw", type: "switch", refdes: "S", value: 1, unit: "", x: 180, y: 48, rot: 0 },
    { id: "j1", type: "junction", refdes: "", value: 0, unit: "", x: 340, y: 64, rot: 0 },
    { id: "d", type: "diode", refdes: "D", value: 1, unit: "", x: 300, y: 160, rot: 270 },
    { id: "l", type: "inductor", refdes: "L", value: 0.0001, unit: "H", x: 440, y: 48, rot: 0 },
    { id: "j2", type: "junction", refdes: "", value: 0, unit: "", x: 580, y: 64, rot: 0 },
    { id: "c", type: "capacitor", refdes: "C", value: 0.0001, unit: "F", x: 560, y: 160, rot: 90 },
    { id: "r", type: "resistor", refdes: "R", value: 10, unit: "ohm", x: 700, y: 160, rot: 90 },
    GND,
  ],
  [
    { id: "e1", from: "vin.n1", to: "sw.n1" },
    { id: "e2", from: "sw.n2", to: "j1.w" },
    { id: "e3", from: "j1.s", to: "d.n2" },
    { id: "e4", from: "d.n1", to: "gnd.n1" },
    { id: "e5", from: "j1.e", to: "l.n1" },
    { id: "e6", from: "l.n2", to: "j2.w" },
    { id: "e7", from: "j2.s", to: "c.n1" },
    { id: "e8", from: "j2.e", to: "r.n1" },
    { id: "e9", from: "c.n2", to: "gnd.n1" },
    { id: "e10", from: "r.n2", to: "gnd.n1" },
    { id: "e11", from: "vin.n2", to: "gnd.n1" },
  ],
);

export const BOOST = g(
  [
    { id: "vin", type: "source_v", refdes: "Vin", value: 12, unit: "V", x: 40, y: 120, rot: 0 },
    { id: "l", type: "inductor", refdes: "L", value: 0.0001, unit: "H", x: 180, y: 48, rot: 0 },
    { id: "j1", type: "junction", refdes: "", value: 0, unit: "", x: 340, y: 64, rot: 0 },
    { id: "sw", type: "switch", refdes: "S", value: 1, unit: "", x: 300, y: 160, rot: 90 },
    { id: "d", type: "diode", refdes: "D", value: 1, unit: "", x: 440, y: 48, rot: 0 },
    { id: "j2", type: "junction", refdes: "", value: 0, unit: "", x: 600, y: 64, rot: 0 },
    { id: "c", type: "capacitor", refdes: "C", value: 0.0001, unit: "F", x: 580, y: 160, rot: 90 },
    { id: "r", type: "resistor", refdes: "R", value: 10, unit: "ohm", x: 720, y: 160, rot: 90 },
    GND,
  ],
  [
    { id: "e1", from: "vin.n1", to: "l.n1" },
    { id: "e2", from: "l.n2", to: "j1.w" },
    { id: "e3", from: "j1.s", to: "sw.n1" },
    { id: "e4", from: "sw.n2", to: "gnd.n1" },
    { id: "e5", from: "j1.e", to: "d.n1" },
    { id: "e6", from: "d.n2", to: "j2.w" },
    { id: "e7", from: "j2.s", to: "c.n1" },
    { id: "e8", from: "j2.e", to: "r.n1" },
    { id: "e9", from: "c.n2", to: "gnd.n1" },
    { id: "e10", from: "r.n2", to: "gnd.n1" },
    { id: "e11", from: "vin.n2", to: "gnd.n1" },
  ],
);

export const BUCK_BOOST = g(
  [
    { id: "vin", type: "source_v", refdes: "Vin", value: 12, unit: "V", x: 40, y: 120, rot: 0 },
    { id: "sw", type: "switch", refdes: "S", value: 1, unit: "", x: 180, y: 48, rot: 0 },
    { id: "j1", type: "junction", refdes: "", value: 0, unit: "", x: 340, y: 64, rot: 0 },
    { id: "l", type: "inductor", refdes: "L", value: 0.0001, unit: "H", x: 300, y: 170, rot: 90 },
    { id: "d", type: "diode", refdes: "D", value: 1, unit: "", x: 440, y: 48, rot: 180 },
    { id: "j2", type: "junction", refdes: "", value: 0, unit: "", x: 600, y: 64, rot: 0 },
    { id: "c", type: "capacitor", refdes: "C", value: 0.0001, unit: "F", x: 580, y: 170, rot: 90 },
    { id: "r", type: "resistor", refdes: "R", value: 10, unit: "ohm", x: 720, y: 170, rot: 90 },
    GND,
  ],
  [
    { id: "e1", from: "vin.n1", to: "sw.n1" },
    { id: "e2", from: "sw.n2", to: "j1.w" },
    { id: "e3", from: "j1.s", to: "l.n1" },
    { id: "e4", from: "l.n2", to: "gnd.n1" },
    { id: "e5", from: "j1.e", to: "d.n2" },
    { id: "e6", from: "d.n1", to: "j2.w" },
    { id: "e7", from: "j2.s", to: "c.n1" },
    { id: "e8", from: "j2.e", to: "r.n1" },
    { id: "e9", from: "c.n2", to: "gnd.n1" },
    { id: "e10", from: "r.n2", to: "gnd.n1" },
    { id: "e11", from: "vin.n2", to: "gnd.n1" },
  ],
);

export const RECT_FULL = g(
  [
    { id: "vac", type: "source_v", refdes: "Vac", value: 230, unit: "V", x: 24, y: 140, rot: 90 },
    { id: "ja", type: "junction", refdes: "", value: 0, unit: "", x: 200, y: 150, rot: 0 },
    { id: "jb", type: "junction", refdes: "", value: 0, unit: "", x: 400, y: 150, rot: 0 },
    { id: "d1", type: "diode", refdes: "D1", value: 1, unit: "", x: 180, y: 40, rot: 270 },
    { id: "d2", type: "diode", refdes: "D2", value: 1, unit: "", x: 380, y: 40, rot: 270 },
    { id: "d3", type: "diode", refdes: "D3", value: 1, unit: "", x: 180, y: 230, rot: 270 },
    { id: "d4", type: "diode", refdes: "D4", value: 1, unit: "", x: 380, y: 230, rot: 270 },
    { id: "jp", type: "junction", refdes: "", value: 0, unit: "", x: 500, y: 56, rot: 0 },
    { id: "jn", type: "junction", refdes: "", value: 0, unit: "", x: 500, y: 250, rot: 0 },
    { id: "r", type: "resistor", refdes: "R", value: 10, unit: "ohm", x: 620, y: 140, rot: 90 },
    GND,
  ],
  [
    { id: "e1", from: "vac.n1", to: "ja.w" },
    { id: "e2", from: "ja.n", to: "d1.n1" },
    { id: "e3", from: "ja.s", to: "d3.n2" },
    { id: "e4", from: "vac.n2", to: "jb.w" },
    { id: "e5", from: "jb.n", to: "d2.n1" },
    { id: "e6", from: "jb.s", to: "d4.n2" },
    { id: "e7", from: "d1.n2", to: "jp.w" },
    { id: "e8", from: "d2.n2", to: "jp.n" },
    { id: "e9", from: "jp.e", to: "r.n1" },
    { id: "e10", from: "d3.n1", to: "jn.w" },
    { id: "e11", from: "d4.n1", to: "jn.n" },
    { id: "e12", from: "jn.e", to: "r.n2" },
    { id: "e13", from: "jn.s", to: "gnd.n1" },
  ],
);

export const INVERTER_H = g(
  [
    { id: "vdc", type: "source_v", refdes: "Vdc", value: 100, unit: "V", x: 24, y: 140, rot: 90 },
    { id: "jp", type: "junction", refdes: "", value: 0, unit: "", x: 180, y: 48, rot: 0 },
    { id: "s1", type: "switch", refdes: "S1", value: 1, unit: "", x: 260, y: 40, rot: 90 },
    { id: "s2", type: "switch", refdes: "S2", value: 0, unit: "", x: 460, y: 40, rot: 90 },
    { id: "ja", type: "junction", refdes: "", value: 0, unit: "", x: 260, y: 150, rot: 0 },
    { id: "jb", type: "junction", refdes: "", value: 0, unit: "", x: 460, y: 150, rot: 0 },
    { id: "s3", type: "switch", refdes: "S3", value: 0, unit: "", x: 260, y: 220, rot: 90 },
    { id: "s4", type: "switch", refdes: "S4", value: 1, unit: "", x: 460, y: 220, rot: 90 },
    { id: "jn", type: "junction", refdes: "", value: 0, unit: "", x: 180, y: 300, rot: 0 },
    { id: "r", type: "resistor", refdes: "R", value: 10, unit: "ohm", x: 340, y: 140, rot: 0 },
    GND,
  ],
  [
    { id: "e1", from: "vdc.n1", to: "jp.w" },
    { id: "e2", from: "jp.e", to: "s1.n1" },
    { id: "e3", from: "jp.n", to: "s2.n1" },
    { id: "e4", from: "s1.n2", to: "ja.n" },
    { id: "e5", from: "ja.s", to: "s3.n1" },
    { id: "e6", from: "ja.e", to: "r.n1" },
    { id: "e7", from: "s2.n2", to: "jb.n" },
    { id: "e8", from: "jb.s", to: "s4.n1" },
    { id: "e9", from: "jb.w", to: "r.n2" },
    { id: "e10", from: "s3.n2", to: "jn.w" },
    { id: "e11", from: "s4.n2", to: "jn.e" },
    { id: "e12", from: "jn.s", to: "gnd.n1" },
    { id: "e13", from: "vdc.n2", to: "gnd.n1" },
  ],
);

export const DCDC_PRESETS = [
  ["buck", "Buck", BUCK],
  ["boost", "Boost", BOOST],
  ["buck-boost", "Buck-boost", BUCK_BOOST],
];

export const RECT_PRESETS = [["full1", "Single-phase full bridge", RECT_FULL]];

export const INV_PRESETS = [["six-step", "H-bridge", INVERTER_H]];
