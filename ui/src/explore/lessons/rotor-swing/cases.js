// The starting numbers, control ranges and goals of each step, kept apart from the pictures so the tests can check them.
import { critical, startAngle, deg } from "./maths.js";

const MACHINE = { H: 4, Pm: 0.9, Pmax: 1.8, f: 50 };

/** Every value a slider can take. */
export const range = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => +(min + i * step).toFixed(4));

export const GRIP = {
  ...MACHINE,
  start: { Pm: 0.9 },
  controls: { Pm: { min: 0.2, max: 2, step: 0.05 } },
  done: ({ Pm }) => { const a = startAngle({ ...MACHINE, Pm }); return a != null && deg(a) > 89; },
};

const lastMoment = (m) => ({ clear }) => clear <= critical(m).time && clear + 0.01 > critical(m).time;

export const SWING = {
  ...MACHINE,
  start: { clear: 0.15 },
  controls: { clear: { min: 0.02, max: 0.34, step: 0.01 } },
  done: lastMoment(MACHINE),
};

export const BUY = {
  ...MACHINE,
  start: { H: 4, Pm: 0.9 },
  controls: { H: { min: 2, max: 8, step: 0.5 }, Pm: { min: 0.4, max: 1.5, step: 0.05 } },
  done: ({ H, Pm }) => critical({ ...MACHINE, H, Pm }).time >= 0.35,
};

// Two equal lines, 0.4 each, behind 0.3 in the generator: 0.5 in all. With one line gone, 0.7.
const ONE_LINE = { ...MACHINE, Ppost: (1.8 * 0.5) / 0.7 };
export const LINE = {
  ...ONE_LINE,
  start: { clear: 0.2 },
  controls: { clear: { min: 0.02, max: 0.3, step: 0.01 } },
  done: lastMoment(ONE_LINE),
};
