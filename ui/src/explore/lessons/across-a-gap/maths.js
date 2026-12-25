/** Two equal coils facing each other. The share of the field that reaches the second falls with the gap, as it does on the axis of a round coil. */
export const PAD = { volts: 12, touching: 0.6, radius: 20 };
export const coupling = (mm) => PAD.touching / (1 + (mm / PAD.radius) ** 2) ** 1.5;
export const received = (mm) => coupling(mm) * PAD.volts;

/** Two coils of 100 µH joined end to end. way is +1 when their fields help, -1 when they fight. */
export const COIL = 100;
export const joined = (k, way) => 2 * COIL + way * 2 * k * COIL;

/** The phone's side: 4 V picked up at 150 kHz, a 10 µH coil, 2 ohms of load, and a capacitor in series (nF). */
export const RX = { volts: 4, w: 2 * Math.PI * 150e3, l: 10e-6, load: 2 };
export const left = (nf) => RX.w * RX.l - 1 / (RX.w * nf * 1e-9);
export const power = (x) => (RX.volts ** 2 * RX.load) / (RX.load ** 2 + x ** 2);
export const BARE = power(RX.w * RX.l);
export const BEST = power(0);
