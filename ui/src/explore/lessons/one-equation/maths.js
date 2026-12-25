/** Step response of m x'' + b x' + k x = k u, from rest, for u = 1. The same function serves the car and the circuit. */
export function settle({ m, b, k }, t) {
  const w = Math.sqrt(k / m);
  const z = b / (2 * Math.sqrt(k * m));
  if (Math.abs(z - 1) < 1e-6) return 1 - (1 + w * t) * Math.exp(-w * t);
  if (z < 1) {
    const d = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
  }
  const r = w * Math.sqrt(z * z - 1);
  const [p, q] = [z * w - r, z * w + r];
  return 1 - (q * Math.exp(-p * t) - p * Math.exp(-q * t)) / (q - p);
}
/** One corner of a car: 300 kg on a 20 000 N/m spring, with a damper. And a circuit: 0.3 H, 50 mF, and a resistor. */
export const CAR = { m: 300, b: 1500, k: 20000 };
export const circuit = (ohms) => ({ m: 0.3, b: ohms, k: 1 / 0.05 });
export const mismatch = (ohms) => Math.max(...Array.from({ length: 151 }, (_, i) => Math.abs(settle(CAR, i / 100) - settle(circuit(ohms), i / 100))));

/** A pendulum let go at `deg`: its true period as a multiple of the straight-line answer (arithmetic-geometric mean). */
export function slower(deg) {
  let [a, g] = [1, Math.cos((deg * Math.PI) / 360)];
  for (let i = 0; i < 20; i += 1) [a, g] = [(a + g) / 2, Math.sqrt(a * g)];
  return 1 / a;
}
export const pull = (deg) => Math.sin((deg * Math.PI) / 180);
export const straight = (deg) => (deg * Math.PI) / 180;

/** A motor given 12 V. What it did, and what a first-order block says it does. */
export const MOTOR = { volts: 12, gain: 25, tau: 0.4 };
export const speed = (gain, tau, t) => MOTOR.volts * gain * (1 - Math.exp(-t / tau));
export const READINGS = [0.1, 0.3, 0.5, 0.8, 1.2, 1.6, 2].map((t) => [t, Math.round(speed(MOTOR.gain, MOTOR.tau, t))]);
export const miss = (gain, tau) => Math.max(...READINGS.map(([t, v]) => Math.abs(v - speed(gain, tau, t))));

/** An amplifier of gain g with one hundredth of its output fed back. */
export const closed = (g) => g / (1 + g / 100);
export const drop = (g) => 100 * (1 - closed(g / 2) / closed(g)); // percent lost when the amplifier loses half its gain
