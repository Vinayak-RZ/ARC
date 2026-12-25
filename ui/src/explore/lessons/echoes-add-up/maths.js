/** What the room does with one clap at t = 0: a sharp start that dies away. */
export const room = (t) => (t < 0 ? 0 : Math.exp(-t));
/** What you hear after three claps, `gap` seconds apart. */
export const heard = (gap, t) => room(t) + room(t - gap) + room(t - 2 * gap);
export const loudest = (gap) => 1 + Math.exp(-gap) + Math.exp(-2 * gap);

/** A push that lasts from 0 to 2 s, through the same room. */
export const PUSH = 2;
export const push = (t) => (t >= 0 && t <= PUSH ? 1 : 0);
/** The overlap at time `t`: the push against the room's response, flipped and slid to `t`. */
export const slid = (t, tau) => push(tau) * room(t - tau);
export const answer = (t) => (t <= 0 ? 0 : Math.exp(-Math.max(0, t - PUSH)) - Math.exp(-t));

/** A steady 1 V with 50 Hz hum on it, averaged over the last `ms` milliseconds. */
const W = 2 * Math.PI * 0.05; // radians in a millisecond
export const raw = (t) => 1 + 0.8 * Math.sin(W * t);
export const averaged = (ms, t) => 1 + (0.8 * (Math.cos(W * (t - ms)) - Math.cos(W * t))) / (W * ms);
export const humLeft = (ms) => Math.abs(Math.sin((W * ms) / 2) / ((W * ms) / 2));
