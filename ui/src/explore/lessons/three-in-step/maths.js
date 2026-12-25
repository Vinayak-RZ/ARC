const rad = (deg) => (deg * Math.PI) / 180;

/** Voltage between the tips of two 230 V arrows, `apart` degrees from each other. */
export const PHASE = 230;
export const between = (apart) => 2 * PHASE * Math.sin(rad(apart) / 2);

/** Two 400 V transformers side by side, each with 5% impedance. The first is Dyn11: its output runs 30 degrees ahead. */
export const Z = 0.05;
export const GROUPS = { Dyn11: 30, Yyn0: 0, Dyn1: -30 };
/** Gap between the two outputs as a share of 400 V. `extra` is how much higher the second is set, in percent. */
export const gap = (group, extra) => Math.hypot(1 - (1 + extra / 100) * Math.cos(rad(30 - GROUPS[group])), (1 + extra / 100) * Math.sin(rad(30 - GROUPS[group])));
/** The current that runs round between them with nothing connected, in times full load. */
export const around = (group, extra) => gap(group, extra) / (2 * Z);

/** Three single-phase units in delta, or two in open delta. Load as a percent of what all three can carry together. */
export const each = (units, load) => (units === 3 ? load : load * Math.sqrt(3));
