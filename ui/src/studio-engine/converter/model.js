/** What the converter is doing at one instant, read off the simulator's two switching periods. */

export const TOPOLOGIES = [["buck", "Buck"], ["boost", "Boost"], ["buck-boost", "Buck-boost"]];

/** "on": the switch conducts. "off": the diode does. "idle": neither, the inductor is empty. */
export const stateOf = (gate, diode) => (gate > 0.5 ? "on" : diode > 0.5 ? "off" : "idle");

export const SAYS = {
  buck: { on: "Switch closed. The supply pushes current through the inductor into the load.", off: "Switch open. The inductor keeps the current going, round through the diode.", idle: "Both off. The capacitor alone feeds the load." },
  boost: { on: "Switch closed. The supply charges the inductor, and the capacitor feeds the load.", off: "Switch open. The inductor adds its voltage to the supply, through the diode.", idle: "Both off. The capacitor alone feeds the load." },
  "buck-boost": { on: "Switch closed. The supply charges the inductor, and the capacitor feeds the load.", off: "Switch open. The inductor empties into the output, which comes out negative.", idle: "Both off. The capacitor alone feeds the load." },
};

/** The formulas take the output as steady within a period. Past 20% ripple that is no longer near enough. */
export const roughFor = (out) => out.delta_vo_v > 0.2 * Math.abs(out.vo_v);

/** The figures of a reply as plain arrays. */
export function traces(out) {
  const [devices, vl, il] = out.figures;
  return { t: devices.x, gate: devices.series[0].y, diode: devices.series[1].y, vl: vl.y, il: il.y };
}

/** The sample nearest a position from 0 (start) to 1 (end of the second period). */
export const indexAt = (traced, at) => Math.round(Math.min(1, Math.max(0, at)) * (traced.t.length - 1));
