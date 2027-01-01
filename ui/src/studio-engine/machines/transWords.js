import { START, at, share } from "./transformer.js";
import { fix, trim } from "./numbers.js";

const percent = (x) => fix(100 * x);
/** Small losses keep their decimals: "0 W" always means none. */
export const watts = (w) => trim(w, w < 1 ? 3 : w < 20 ? 1 : 0);

/** Where this load is on the curve. "top": as good as the best load, to the last digit shown. "near": hardly worse, with losses that are nearly the same. */
function rank(t, a) {
  const apart = Math.abs(a.copper / a.iron - 1);
  if (apart < 0.25 && at(t, a.best).efficiency - a.efficiency < 0.05) return apart < 0.03 && percent(a.x) === percent(a.best) ? "top" : "near";
  return a.copper > a.iron ? "right" : "left";
}

/** What it loses now, and what to try. */
export function sentence(t, a) {
  if (a.x < 1e-9) return `Nothing is connected, and still ${watts(a.iron)} W turn into heat in the iron. Switch a house on.`;
  const both = `${watts(a.copper)} W in the copper, ${watts(a.iron)} W in the iron.`, where = rank(t, a);
  if (a.x > 1.0005) return `${both} That is ${trim(100 * a.x)}% of what it is built for, so in time it would overheat.`;
  if (a.given <= 0) return `${both} With a power factor of 0 no power gets through, whatever the load.`;
  if (where === "top") return `Balanced. ${both} It does not get better than this.`;
  if (where === "near") return `Nearly balanced. ${both} It hardly gets better than this.`;
  if (where === "right") return `${both} Take some load off to balance the scales.`;
  return `${both} ${a.best > 1 ? "Even fully loaded the copper would lose less than the iron." : "It can carry more before the copper catches up."}`;
}

export function curveSentence(t, a) {
  if (a.x < 1e-9) return "With nothing connected, all it takes in is lost.";
  if (a.given <= 0) return "With a power factor of 0 the curve lies flat at the bottom. Nothing useful gets through.";
  const where = rank(t, a), best = percent(a.best);
  if (where === "top") return `This is the top of the curve: ${fix(a.efficiency, 1)}% at ${percent(a.x)}% load.`;
  if (where === "near") return `Almost the top, which is at ${best}% load. Here the curve is nearly flat.`;
  return `The top is at ${best}% load. ${where === "right" ? "Right of it the copper loses more: twice the load loses four times as much." : "Left of it the iron's loss stays the same while less is delivered."}`;
}

/** What better or worse parts do to the best load, compared with the parts it opened with. */
export function partSentence(t, a) {
  const was = percent(at({ ...t, oc_p: START.oc_p, sc_p: START.sc_p }).best), is = percent(a.best), lost = `${trim(100 - a.efficiency)}% is lost now.`;
  if (was === is) return `The top stays at ${is}% load, because the two losses changed alike. ${lost}`;
  return `The top moves from ${was}% to ${is}% load. ${a.best < Number(was) / 100 ? "Compared with the copper, the iron loses less than before, so light loads do better." : "Compared with the iron, the copper loses less than before, so heavy loads do better."} ${lost}`;
}
