// A moving-coil meter that needs `im` amps for full scale and has resistance `rm`.

/** Resistor across the meter so that `total` amps gives full scale. */
export const shunt = ({ im, rm, total }) => (im * rm) / (total - im);
/** Resistor in line with the meter so that `volts` gives full scale. */
export const multiplier = ({ im, rm, volts }) => volts / im - rm;
/** How `total` amps splits between the meter and a shunt resistor. */
export const split = ({ rm, rs, total }) => ({ meter: (total * rs) / (rm + rs), shunt: (total * rm) / (rm + rs) });
const parallel = (a, b) => (a * b) / (a + b);
/** Voltage across the lower of two equal resistors, before and while a voltmeter of resistance `rv` is connected. */
export const loaded = ({ volts, r, rv }) => ({ real: volts / 2, read: (volts * parallel(r, rv)) / (r + parallel(r, rv)) });
