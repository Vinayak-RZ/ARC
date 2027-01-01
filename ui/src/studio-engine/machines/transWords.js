import { share } from "./transformer.js";
import { fix, trim } from "./numbers.js";

/** What it loses now, and what to try. */
export function sentence(t, a) {
  const x = share(t), both = `${fix(a.copper)} W in the copper, ${fix(a.iron)} W in the iron.`;
  if (x < 1e-9) return `Nothing is connected, and still ${fix(a.iron)} W turn into heat in the iron. Switch a house on.`;
  if (Math.abs(a.copper / a.iron - 1) < 0.15) return `Balanced. Copper and iron each lose about ${fix((a.copper + a.iron) / 2)} W, and it does not get better than this.`;
  if (x > 1.0001) return `${both} That is ${fix(x * 100)}% of what it is built for, so in time it would overheat.`;
  return a.copper > a.iron ? `${both} Switch something off to balance the scales.` : `${both} It can carry more before the copper catches up.`;
}

export function curveSentence(t, a) {
  const best = a.best * 100;
  if (share(t) < 1e-9) return "With nothing connected, all it takes in is lost.";
  if (Math.abs(a.copper / a.iron - 1) < 0.15) return `This is the top of the curve: ${fix(a.efficiency, 1)}% at ${fix(a.x * 100)}% load.`;
  return `The top is at ${fix(best)}% load. ${a.copper > a.iron ? "Right of it the copper loses more: twice the load loses four times as much." : "Left of it the iron's loss stays the same while less is delivered."}`;
}

/** What better parts would do. */
export const partSentence = (t, a, home) => `The top moves to ${fix(a.best * 100)}% load. ${t.oc_p !== home.oc_p ? "Less iron loss moves it to light loads." : "Less copper loss moves it to heavy loads."} ${trim(100 - a.efficiency)}% is lost now.`;
