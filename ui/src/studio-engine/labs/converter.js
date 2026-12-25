export function converterMetrics(p) {
  const { topology, vin, d, l, c, fs, r } = p;
  let Vo;
  let deltaIl;
  let deltaVo;
  let Lcrit;
  if (topology === "buck") {
    Vo = d * vin;
    deltaIl = ((vin - Vo) * d) / (l * fs);
    deltaVo = deltaIl / (8 * c * fs);
    Lcrit = ((1 - d) * r) / (2 * fs);
  } else if (topology === "boost") {
    Vo = vin / (1 - d);
    deltaIl = (vin * d) / (l * fs);
    const Io = Vo / r;
    deltaVo = (Io * d) / (c * fs);
    Lcrit = (d * (1 - d) ** 2 * r) / (2 * fs);
  } else {
    // buck-boost
    Vo = (-vin * d) / (1 - d);
    deltaIl = (vin * d) / (l * fs);
    const Io = Math.abs(Vo) / r;
    deltaVo = (Io * d) / (c * fs);
    Lcrit = ((1 - d) ** 2 * r) / (2 * fs);
  }
  const ccm = l >= Lcrit;
  let d2 = 1 - d; // share of the cycle in which the diode carries the current
  if (!ccm) {
    // The current stops before the cycle ends, and the output rises. Same formulas as simulators/dcdc.py.
    const k = (2 * l * fs) / r;
    if (topology === "buck") {
      Vo = (2 * vin) / (1 + Math.sqrt(1 + (4 * k) / d ** 2));
      deltaIl = ((vin - Vo) * d) / (l * fs);
      d2 = (d * (vin - Vo)) / Vo;
    } else if (topology === "boost") {
      Vo = (vin * (1 + Math.sqrt(1 + (4 * d ** 2) / k))) / 2;
      d2 = (d * vin) / (Vo - vin);
    } else {
      Vo = (-vin * d) / Math.sqrt(k);
      d2 = (d * vin) / Math.abs(Vo);
    }
    const fed = topology === "buck" ? d + d2 : d2;
    deltaVo = (((deltaIl - Math.abs(Vo) / r) ** 2 / deltaIl) * fed) / (2 * c * fs);
  }
  const mean = Math.abs(Vo) / r / (topology === "buck" ? 1 : 1 - d);
  return { Vo, deltaIl, deltaVo, Lcrit, ccm, d2, low: ccm ? mean - deltaIl / 2 : 0 };
}

/** Inductor current over a few cycles, as [cycles, amps]. `low` is where it starts from. */
export function currentWave({ deltaIl, d2, low }, d, cycles = 3) {
  const one = [[0, low], [d, low + deltaIl], [Math.min(1, d + d2), low], [1, low]];
  return Array.from({ length: cycles }, (_, n) => one.map(([t, y]) => [t + n, y])).flat();
}

/** Output voltage over a few cycles: the capacitor keeps what the inductor feeds in, less what the load takes. */
export function voltageWave({ Vo, deltaIl, d2, low }, { topology, d, c, fs, r }, cycles = 3, n = 240) {
  const io = Math.abs(Vo) / r;
  const fed = (t) => {
    if (t < d) return topology === "buck" ? low + (deltaIl * t) / d : 0;
    return t < d + d2 ? low + deltaIl * (1 - (t - d) / d2) : low * (topology === "buck" ? 1 : 0);
  };
  let q = 0;
  const one = Array.from({ length: n }, (_, k) => {
    const v = q / (c * fs);
    q += (fed((k + 0.5) / n) - io) / n;
    return v;
  });
  const mean = one.reduce((a, b) => a + b, 0) / n;
  const sign = Vo < 0 ? -1 : 1;
  return Array.from({ length: cycles * n + 1 }, (_, k) => [k / n, Vo + sign * (one[k % n] - mean)]);
}
