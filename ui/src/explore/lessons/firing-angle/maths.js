// Thyristor rectifiers on a 230 V, 50 Hz supply. Angles are in degrees, thyristors are ideal.
export const VRMS = 230;
export const VM = VRMS * Math.SQRT2;
export const HZ = 50;
const RAD = Math.PI / 180;
export const supply = (deg) => VM * Math.sin(deg * RAD);

/** Average output of one thyristor that conducts from `a` to `b`. With a resistor, b = 180. */
export const halfWaveAverage = (a, b = 180) => (VM / (2 * Math.PI)) * (Math.cos(a * RAD) - Math.cos(b * RAD));

/** Average output of the four-thyristor bridge while the load current never stops. */
export const bridgeAverage = (a) => ((2 * VM) / Math.PI) * Math.cos(a * RAD);

/** What one thyristor is doing at an angle: "early", "waiting", "on" or "reverse". */
export function thyristorState(deg, a, b = 180) {
  if (a < 180 && deg >= a && deg < b) return "on";
  if (deg >= 180) return "reverse";
  return "waiting";
}

/** Current through R in series with L (ohm, henry) at angle `deg`, after firing at `a` from rest. */
export function loadCurrent(deg, a, R, L) {
  const X = 2 * Math.PI * HZ * L;
  const Z = Math.hypot(R, X);
  const lag = Math.atan2(X, R);
  const fade = X > 1e-9 ? Math.exp((-(deg - a) * RAD * R) / X) : 0;
  return (VM / Z) * (Math.sin(deg * RAD - lag) - Math.sin(a * RAD - lag) * fade);
}

/** The angle at which that current falls back to zero, which is when the thyristor turns off. */
export function currentStops(a, R, L) {
  if (L <= 0 || a >= 180) return Math.max(a, 180);
  let lo = 180; // the current is still positive when the voltage crosses zero
  let hi = 360;
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2;
    if (loadCurrent(mid, a, R, L) > 0) lo = mid; else hi = mid;
  }
  return lo;
}

/** Bridge: true while T1 and T2 carry the current, false while T3 and T4 do. */
export const firstPairOn = (deg, a) => deg >= a && deg < a + 180;
export const bridgeOut = (deg, a) => (firstPairOn(deg, a) ? supply(deg) : -supply(deg));

/** Points of f on each [from, to] piece, so jumps between pieces are drawn as upright lines. */
export const pieces = (list, n = 90) => list.filter(([a, b]) => b > a).flatMap(([a, b, f]) => Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, f(x)]; }));
