/* Ready drawings. Parts sit so that every wire is straight or turns once: a battery on the left with its
   middle at x 22, the top rail at y 48, the return at y 176. Sizes are in slots/canvas/nodes.jsx. */
export const battery = (value) => ({ id: "vin", type: "source_v", refdes: "V1", value, unit: "V", x: 0, y: 72, rot: 90 });
export const ground = () => ({ id: "gnd", type: "ground", refdes: "Gnd", value: 0, unit: "", x: 4, y: 197, rot: 0 });
export const dot = (id, x, y) => ({ id, type: "junction", refdes: "", value: 0, unit: "", x: x - 5, y: y - 5, rot: 0 });
export const resistor = (id, refdes, value, x, y, rot = 0) => ({ id, type: "resistor", refdes, value, unit: "ohm", x, y, rot });
export const coil = (id, refdes, value, x, y) => ({ id, type: "inductor", refdes, value, unit: "H", x, y, rot: 0 });
export const capacitor = (id, refdes, value, x, y, rot = 90) => ({ id, type: "capacitor", refdes, value, unit: "F", x, y, rot });
export const drawing = (nodes, ...ends) => ({ schema: "arc.circuit.v1", nodes, edges: ends.map(([from, to], k) => ({ id: `e${k + 1}`, from, to })) });

export const SERIES_RLC = drawing(
  [battery(10), resistor("r1", "R1", 10, 64, 34), coil("l1", "L1", 0.01, 176, 34), capacitor("c1", "C1", 0.0001, 288, 70), dot("j1", 22, 176), ground()],
  ["vin.n1", "r1.n1"], ["r1.n2", "l1.n1"], ["l1.n2", "c1.n1"], ["c1.n2", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
);

const RC_LOWPASS = drawing(
  [battery(5), resistor("r1", "R1", 1000, 88, 34), capacitor("c1", "C1", 1e-6, 232, 70), dot("j1", 22, 176), ground()],
  ["vin.n1", "r1.n1"], ["r1.n2", "c1.n1"], ["c1.n2", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
);

const PARALLEL_RC = drawing(
  [battery(10), dot("j2", 158, 48), resistor("r1", "R1", 1000, 144, 64, 90), capacitor("c1", "C1", 1e-6, 272, 70), dot("j3", 158, 176), dot("j1", 22, 176), ground()],
  ["vin.n1", "j2.w"], ["j2.s", "r1.n1"], ["j2.e", "c1.n1"], ["r1.n2", "j3.n"], ["c1.n2", "j3.e"], ["j3.w", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
);

const DIVIDER = drawing(
  [battery(10), resistor("r1", "R1", 1000, 88, 34), resistor("r2", "R2", 1000, 232, 64, 90), dot("j1", 22, 176), ground()],
  ["vin.n1", "r1.n1"], ["r1.n2", "r2.n1"], ["r2.n2", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
);

const TWO_LAMPS = drawing(
  [
    battery(10), dot("j2", 126, 48), resistor("lamp1", "Lamp1", 100, 112, 64, 90),
    { id: "s1", type: "switch", refdes: "S1", value: 1, unit: "", x: 176, y: 34, rot: 0 }, resistor("lamp2", "Lamp2", 150, 272, 64, 90),
    dot("j3", 126, 176), dot("j1", 22, 176), ground(),
  ],
  ["vin.n1", "j2.w"], ["j2.s", "lamp1.n1"], ["j2.e", "s1.n1"], ["s1.n2", "lamp2.n1"], ["lamp1.n2", "j3.n"], ["lamp2.n2", "j3.e"], ["j3.w", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
);

const FADING_LAMP = drawing(
  [battery(12), capacitor("c1", "C1", 4.7e-5, 96, 32, 0), resistor("lamp", "Lamp", 100, 232, 64, 90), dot("j1", 22, 176), ground()],
  ["vin.n1", "c1.n1"], ["c1.n2", "lamp.n1"], ["lamp.n2", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
);

export const EXAMPLES = [
  ["rlc", "Series RLC", SERIES_RLC],
  ["lamps", "Two lamps and a switch", TWO_LAMPS],
  ["fade", "Lamp that fades", FADING_LAMP],
  ["divider", "Load divider", DIVIDER],
  ["rc", "RC low-pass", RC_LOWPASS],
  ["prc", "Parallel RC", PARALLEL_RC],
];
