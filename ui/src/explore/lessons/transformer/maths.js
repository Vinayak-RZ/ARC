export const AMP = { volts: 40, ohms: 800, speaker: 8 };
/** An amplifier drives a speaker through an ideal transformer with `ratio` primary turns for each secondary turn. */
export function matched(ratio, { volts, ohms, speaker } = AMP) {
  const seen = ratio ** 2 * speaker; // what the amplifier feels
  const amps = volts / (ohms + seen);
  return { seen, watts: amps ** 2 * seen, vOut: (amps * seen) / ratio, iOut: amps * ratio, best: volts ** 2 / (4 * ohms) };
}

/** Peak flux density in tesla. The core is wound to reach `rated` at 230 V and 60 Hz. */
export const CORE = { volts: 230, hz: 60, rated: 1.5 };
export const flux = (volts, hz, c = CORE) => c.rated * (volts / c.volts) * (c.hz / hz);
/** Current the core draws at flux density `b`, in amps: gentle at first, then the iron is full. */
export const coreAmps = (b, { rated } = CORE) => 0.1 * (b / rated) + 0.1 * Math.sign(b) * Math.abs(b / rated) ** 13;

/** Losses in watts of a 100 kVA transformer at a share `x` of full load, unity power factor. */
export const UNIT = { va: 100_000, core: 400, copper: 1600 };
export const copper = (x, u = UNIT) => u.copper * x * x;
export const efficiency = (x, u = UNIT) => (x * u.va) / (x * u.va + u.core + copper(x, u));
export const bestLoad = (u = UNIT) => Math.sqrt(u.core / u.copper);
