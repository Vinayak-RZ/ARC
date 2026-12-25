/** A signal that fades as e^(-0.5t), and the probe e^(-st) that the transform multiplies it by. */
export const FADE = 0.5;
export const product = (s, t) => Math.exp(-(FADE + s) * t);
/** The area under signal × probe, for ever. That is F(s). */
export const area = (s) => (s > -FADE + 1e-9 ? 1 / (s + FADE) : Infinity);

/** F(s) = (s + z) / ((s + 1)(s + 4)) is a slow part and a fast part. */
export const amounts = (z) => ({ slow: (z - 1) / 3, fast: (4 - z) / 3 });
export const parts = (z, t) => { const { slow, fast } = amounts(z); return [slow * Math.exp(-t), fast * Math.exp(-4 * t)]; };
export const whole = (z, t) => { const [a, b] = parts(z, t); return a + b; };

/** Y(s) = 1 / (s(s - p)), which starts at 0. The rule says it ends at the limit of sY(s) as s goes to 0. */
export const output = (p, t) => (Math.abs(p) < 1e-9 ? t : (Math.exp(p * t) - 1) / p);
export const rule = (p) => -1 / p;
