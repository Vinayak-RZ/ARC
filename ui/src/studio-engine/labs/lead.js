import { cDiv } from "../math/complex.js";

export function alphaFromPhi(phiDeg) {
  const s = Math.sin((phiDeg * Math.PI) / 180);
  return (1 + s) / (1 - s);
}

/** Plant G = K / (s (s+a) [(s+b)]) at w (rad/s). b=0 means K/(s(s+a)). */
export function plantGainPhase(K, a, b, w) {
  const s = [0, w];
  let den = cDiv([1, 0], [1, 0]); // identity placeholder
  den = [s[0], s[1]];
  const p2 = [a, w];
  den = [den[0] * p2[0] - den[1] * p2[1], den[0] * p2[1] + den[1] * p2[0]];
  if (b > 0) {
    const p3 = [b, w];
    den = [den[0] * p3[0] - den[1] * p3[1], den[0] * p3[1] + den[1] * p3[0]];
  }
  const g = cDiv([K, 0], den);
  const mag = Math.hypot(g[0], g[1]);
  // Sum the pole angles: atan2 of the product wraps past -180° and turns a negative margin into 331°.
  const lag = Math.PI / 2 + Math.atan2(w, a) + (b > 0 ? Math.atan2(w, b) : 0);
  const phase = (-lag * 180) / Math.PI;
  return { mag, phase, magDb: 20 * Math.log10(Math.max(mag, 1e-30)) };
}

/** Compensator D = (α τ s + 1) / (τ s + 1). */
export function leadGainPhase(alpha, tau, w) {
  const num = [1, alpha * tau * w];
  const den = [1, tau * w];
  const g = cDiv(num, den);
  const mag = Math.hypot(g[0], g[1]);
  const phase = (Math.atan2(g[1], g[0]) * 180) / Math.PI;
  return { mag, phase, magDb: 20 * Math.log10(Math.max(mag, 1e-30)) };
}

/** Frequency where a falling magnitude curve (dB) reaches targetDb, by bisection on log ω; null if it never does. */
function crossover(magDbAt, targetDb) {
  let lo = -9;
  let hi = 9;
  if (!(magDbAt(10 ** lo) > targetDb && magDbAt(10 ** hi) <= targetDb)) return null;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (magDbAt(10 ** mid) > targetDb) lo = mid;
    else hi = mid;
  }
  return 10 ** hi;
}

export function findPhaseMargin(K, a, b, alpha = 1, tau = 0) {
  const at = (w) => {
    const p = plantGainPhase(K, a, b, w);
    if (!(tau > 0 && alpha !== 1)) return p;
    const d = leadGainPhase(alpha, tau, w);
    return { magDb: p.magDb + d.magDb, phase: p.phase + d.phase };
  };
  const wgc = crossover((w) => at(w).magDb, 0);
  return { pm: wgc == null ? null : 180 + at(wgc).phase, wgc };
}

/** One lead section adds 0 < φm < 90°. Outside that `feasible` is false and there is no design. */
export function leadDesign({ K = 10, a = 1, b = 0, pmTarget = 50, epsilon = 8, pmUnc = null }) {
  const unc = pmUnc ?? findPhaseMargin(K, a, b).pm;
  const phiM = pmTarget - unc + epsilon;
  if (unc == null || !(phiM > 0 && phiM < 90)) {
    return { feasible: false, alpha: NaN, tau: NaN, wm: NaN, phiM, pmUnc: unc, pmComp: null, targetDb: NaN, networkGain: NaN };
  }
  const alpha = alphaFromPhi(phiM);
  const targetDb = -10 * Math.log10(alpha);
  const wm = crossover((w) => plantGainPhase(K, a, b, w).magDb, targetDb);
  const tau = 1 / (wm * Math.sqrt(alpha));
  const { pm: pmComp } = findPhaseMargin(K, a, b, alpha, tau);
  return { feasible: true, alpha, tau, wm, phiM, pmUnc: unc, pmComp, targetDb, networkGain: 1 / alpha };
}

export function bodeSeries(K, a, b, alpha, tau, n = 80) {
  const magUnc = [];
  const phUnc = [];
  const magComp = [];
  const phComp = [];
  for (let i = 0; i < n; i += 1) {
    const w = 10 ** (-1 + (3 * i) / (n - 1));
    const p = plantGainPhase(K, a, b, w);
    magUnc.push([w, p.magDb]);
    phUnc.push([w, p.phase]);
    if (tau > 0) {
      const d = leadGainPhase(alpha, tau, w);
      magComp.push([w, p.magDb + d.magDb]);
      phComp.push([w, p.phase + d.phase]);
    }
  }
  return { magUnc, phUnc, magComp, phComp };
}
