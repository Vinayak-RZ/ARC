import { LAMP_W, ringing } from "./live.js";
import { brief } from "../bench/fields.js";
import { battery, capacitor, coil, dot, drawing, ground, resistor } from "./presets.js";

const last = (y) => y[y.length - 1];
const show = (v, unit) => brief(Number(v.toPrecision(3)), unit);
const GONE = { says: "A part this game needs is gone. Undo brings it back." };
export const BREAKS_W = 1.5;
export const NOTE_HZ = 440;

/**
 * Games: a circuit that is not right yet, and a goal reached by changing its parts. `judge` reads only the
 * simulator's answer and returns { won, broke, says }.
 * turn: the part to change first. watch: the part whose voltage is the point.
 */
export const GAMES = [
  {
    id: "lamp", name: "Light the lamp", turn: "r1", watch: "lamp",
    goal: `Give the lamp ${LAMP_W} W. Past ${BREAKS_W} W it breaks.`,
    graph: drawing(
      [battery(12), resistor("r1", "R1", 1000, 72, 34), resistor("lamp", "Lamp", 47, 200, 64, 90), dot("j1", 22, 176), ground()],
      ["vin.n1", "r1.n1"], ["r1.n2", "lamp.n1"], ["lamp.n2", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
    ),
    judge(a) {
      const p = a.parts.lamp;
      if (!p?.v || !p.i) return GONE;
      const watts = last(p.v) * last(p.i);
      const most = p.v.reduce((m, v, j) => Math.max(m, v * p.i[j]), 0);
      if (most > BREAKS_W) return { broke: true, says: `${show(most, "W")} was too much. The lamp broke.` };
      if (Math.abs(watts / LAMP_W - 1) <= 0.1) return { won: true, says: `${show(watts, "W")}. The lamp is lit.` };
      return { says: `It gets ${show(watts, "W")}. ${watts < LAMP_W ? "Too little. Let more current through." : "Too much. Hold some current back."}` };
    },
  },
  {
    id: "half", name: "Exactly half", turn: "r2", watch: "load",
    goal: "Give the load exactly half of the supply.",
    graph: drawing(
      [battery(10), resistor("r1", "R1", 1000, 64, 34), dot("j2", 184, 48), resistor("r2", "R2", 1000, 170, 64, 90), resistor("load", "Load", 2000, 282, 64, 90), dot("j3", 184, 176), dot("j1", 22, 176), ground()],
      ["vin.n1", "r1.n1"], ["r1.n2", "j2.w"], ["j2.s", "r2.n1"], ["j2.e", "load.n1"], ["r2.n2", "j3.n"], ["load.n2", "j3.e"], ["j3.w", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
    ),
    judge(a) {
      const [load, supply] = [a.parts.load, a.parts.vin];
      if (!load?.v || !supply?.v) return GONE;
      const out = last(load.v), all = last(supply.v);
      if (Math.abs(out / all - 0.5) <= 0.005) {
        const [r1, r2] = [a.parts.r1?.value, a.parts.r2?.value];
        const why = Math.abs(1 / (1 / r2 + 1 / load.value) / r1 - 1) < 0.02 ? " R2 and the load, side by side, now match R1." : "";
        return { won: true, says: `${show(out, "V")} of ${show(all, "V")}.${why}` };
      }
      return { says: `The load gets ${show(out, "V")} of ${show(all, "V")}. ${out < all / 2 ? "Too low: the load drags it down." : "Too high."}` };
    },
  },
  {
    id: "ring", name: "Ring an A", turn: "r1", watch: "c1", sound: true,
    goal: `Make it ring at ${NOTE_HZ} Hz, the note A, and swing past 15 V.`,
    graph: drawing(
      [battery(10), resistor("r1", "R1", 470, 64, 34), coil("l1", "L1", 0.1, 176, 34), capacitor("c1", "C1", 1e-5, 288, 70), dot("j1", 22, 176), ground()],
      ["vin.n1", "r1.n1"], ["r1.n2", "l1.n1"], ["l1.n2", "c1.n1"], ["c1.n2", "j1.e"], ["vin.n2", "j1.n"], ["j1.s", "gnd.n1"],
    ),
    judge(a) {
      const c = a.parts.c1;
      if (!c?.v) return GONE;
      const ring = ringing(a, c.v);
      if (!ring) return { says: "It hardly rings. Turn R1 down, then tap C1 to tune the note." };
      const near = Math.abs(ring.hz / NOTE_HZ - 1) <= 0.025;
      if (near && ring.peak > 15) return { won: true, says: `${show(ring.hz, "")} Hz, swinging to ${show(ring.peak, "V")}. Listen to it.` };
      if (near) return { says: `${show(ring.hz, "")} Hz is the note, but it fades fast. Turn R1 down.` };
      return { says: `It rings at ${show(ring.hz, "")} Hz. ${ring.hz < NOTE_HZ ? "Too low: a smaller C1 is quicker." : "Too high: a larger C1 is slower."}` };
    },
  },
];
