// Physics and waveform generators for the Big colour + Live wire Home page.
// Zero dependencies so unit tests can import and verify physics directly.

export const VS = 5;
export const STEP = 1 / 120;
export const SPAN = 7.2;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const mix = (k, a, b) => a + (b - a) * k;

/** Normalized natural angular frequency used for readable on-screen motion. */
export function rlcW0(L_mH, C_uF) {
  return 1 / Math.sqrt(L_mH * 1e-3 * C_uF * 1e-6) / 2500;
}

/** Critical damping resistance 2*sqrt(L/C) in ohms. */
export function rlcEdge(L_mH, C_uF) {
  return 2 * Math.sqrt((L_mH * 1e-3) / (C_uF * 1e-6));
}

/** Damping ratio zeta = R / (2*sqrt(L/C)). */
export function rlcZeta(R, L_mH, C_uF) {
  return R / rlcEdge(L_mH, C_uF);
}

/** Peak capacitor voltage on a 0 -> VS step (or trough on VS -> 0 drop when up=false). */
export function rlcPeak(R, L_mH, C_uF, up = true) {
  const z = rlcZeta(R, L_mH, C_uF);
  if (z >= 1) return up ? VS : 0;
  const overshoot = VS * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z));
  return up ? VS + overshoot : -overshoot;
}

/** Exact analytical step response y(t) for 0 -> 1 step with damping ratio z and normalized omega_n * t = tau. */
export function stepResponse(z, tau) {
  if (tau <= 0) return 0;
  if (z < 0.999) {
    const w = Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * tau) * (Math.cos(w * tau) + (z / w) * Math.sin(w * tau));
  }
  if (z <= 1.001) {
    return 1 - Math.exp(-tau) * (1 + tau);
  }
  const s = Math.sqrt(z * z - 1);
  const a = z - s;
  const b = z + s;
  return 1 - (b * Math.exp(-a * tau) - a * Math.exp(-b * tau)) / (b - a);
}

/** Compute the settled transient trail for reduced-motion or instant jump. */
export function settledTrail(R, L_mH, C_uF, up) {
  const w = rlcW0(L_mH, C_uF);
  const n = Math.round(SPAN / STEP);
  const lead = Math.round(0.45 / STEP);
  const target = up ? VS : 0;
  const start = up ? 0 : VS;
  const z = rlcZeta(R, L_mH, C_uF);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i < lead) {
      out[i] = start;
    } else {
      const dt = (i - lead) * STEP;
      const s = stepResponse(z, w * dt);
      out[i] = start + (target - start) * s;
    }
  }
  return out;
}

/** Human-readable physics summary covering both switch-up and switch-down states. */
export function rlcReadout(R, L_mH, C_uF, up, currentV) {
  const rText = Math.round(R);
  const z = rlcZeta(R, L_mH, C_uF);
  const ext = rlcPeak(R, L_mH, C_uF, up);
  const cur = Number.isFinite(currentV) ? currentV.toFixed(1) : (up ? "5.0" : "0.0");
  if (up) {
    if (z < 0.98) {
      return `Switch up (currently ${cur} V): at ${rText} Ω it swings up to ${ext.toFixed(1)} V before settling at 5 V. Drag the resistor, coil or capacitor.`;
    }
    return `Switch up (currently ${cur} V): at ${rText} Ω it climbs smoothly to 5 V and stays there. Drag the resistor, coil or capacitor.`;
  }
  if (z < 0.98) {
    return `Switch down (currently ${cur} V): at ${rText} Ω it swings down to ${ext.toFixed(1)} V before settling at 0 V. Drag the resistor, coil or capacitor.`;
  }
  return `Switch down (currently ${cur} V): at ${rText} Ω it drops smoothly back to 0 V and stays there. Drag the resistor, coil or capacitor.`;
}

/** Random RLC quiz item guaranteed to be clearly underdamped or clearly overdamped. */
export function makeRingQuestion() {
  const Ls = [1, 2, 4, 10, 20, 40];
  const Cs = [0.1, 0.22, 0.47, 1, 2.2, 4.7];
  const L = Ls[Math.floor(Math.random() * Ls.length)];
  const C = Cs[Math.floor(Math.random() * Cs.length)];
  const edge = rlcEdge(L, C);
  const rings = Math.random() < 0.5;
  const factor = rings ? mix(Math.random(), 0.14, 0.62) : mix(Math.random(), 1.35, 3.2);
  const R = Math.max(5, Math.round(edge * factor));
  return { R, L, C, edge, rings };
}

/** Convert polyline points [[x,y]...] to an SVG path string. */
export function ptsToPath(pts) {
  if (!pts.length) return "";
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
  }
  return d;
}

/** Normalized [0..1] x [-1..1] subject shapes for the interactive subject tiles. */
const S = Math.sin;
const PI = Math.PI;
const mid = (u, a = 0.12) => clamp((u - a) / (1 - 2 * a), 0, 1);

export const SUBJECT_SHAPES = {
  circuits: {
    area: "Circuits",
    at: 0.5,
    say: (k) => `${(1 + Math.round(k * 4)) * 10} Ω resistor`,
    path: (k, w, h) => {
      const n = (1 + Math.round(k * 4)) * 2;
      const cy = h * 0.58;
      const amp = h * 0.24;
      const pts = [[0, cy], [w * 0.14, cy]];
      for (let i = 0; i < n; i++) {
        pts.push([w * (0.14 + (0.72 * (i + 0.5)) / n), cy + (i % 2 ? amp : -amp)]);
      }
      pts.push([w * 0.86, cy], [w, cy]);
      return ptsToPath(pts);
    },
  },
  power: {
    area: "Power systems",
    at: 0.45,
    say: (k) => `Phase shift ${Math.round(mix(k, 0, 90))}°`,
    path: (k, w, h) => {
      const shift = mix(k, 0, PI / 2);
      const cy = h * 0.56;
      const amp = h * 0.28;
      const pts = Array.from({ length: 100 }, (_, i) => {
        const u = i / 99;
        return [u * w, cy - Math.sin(u * 4 * PI - shift) * amp];
      });
      return ptsToPath(pts);
    },
  },
  electronics: {
    area: "Electronics",
    at: 0.35,
    say: (k) => (k < 0.12 ? "No filter cap" : k < 0.55 ? "Small cap" : "Large cap"),
    path: (k, w, h) => {
      const base = h * 0.78;
      const amp = h * 0.48;
      let v = 0;
      const pts = Array.from({ length: 120 }, (_, i) => {
        const u = i / 119;
        const r = Math.abs(Math.sin(u * 3 * PI));
        v = Math.max(r, v * (k < 0.12 ? 0 : 1 - 0.1 * (1 - k) ** 2 - 0.006));
        return [u * w, base - v * amp];
      });
      return ptsToPath(pts);
    },
  },
  signals: {
    area: "Signals",
    at: 0.5,
    say: (k) => `Duty ${Math.round(mix(k, 15, 85))}%`,
    path: (k, w, h) => {
      const d = mix(k, 0.15, 0.85) * 0.38;
      const cy = h * 0.58;
      const amp = h * 0.24;
      const pts = [[0, cy], [w * 0.12, cy]];
      for (const s of [0.12, 0.5]) {
        pts.push(
          [w * s, cy - amp],
          [w * (s + d), cy - amp],
          [w * (s + d), cy + amp],
          [w * (s + 0.38), cy + amp],
        );
      }
      pts.push([w * 0.88, cy], [w, cy]);
      return ptsToPath(pts);
    },
  },
  control: {
    area: "Control",
    at: 0.18,
    say: (k) => `Damping ${mix(k, 0.08, 0.92).toFixed(2)}`,
    path: (k, w, h) => {
      const z = mix(k, 0.08, 0.92);
      const base = h * 0.8;
      const amp = h * 0.34;
      const pts = Array.from({ length: 100 }, (_, i) => {
        const u = i / 99;
        const t = mid(u, 0.08) * 14;
        return [u * w, base - stepResponse(z, t) * amp];
      });
      return ptsToPath(pts);
    },
  },
  machines: {
    area: "Machines",
    at: 0.45,
    say: (k) => `${2 + Math.round(k * 5)} turns`,
    path: (k, w, h) => {
      const n = 2 + Math.round(k * 5);
      const cy = h * 0.58;
      const rx = w * 0.05;
      const ry = h * 0.24;
      const pts = Array.from({ length: 140 }, (_, i) => {
        const t = i / 139;
        const a = t * n * 2 * PI;
        return [w * (0.1 + 0.8 * t) - Math.sin(a) * rx, cy - Math.cos(a) * ry];
      });
      return ptsToPath(pts);
    },
  },
  pe: {
    area: "Power electronics",
    at: 0.65,
    say: (k) => `Modulation ${mix(k, 0.15, 0.95).toFixed(2)}`,
    path: (k, w, h) => {
      const m = mix(k, 0.15, 0.95);
      const base = h * 0.76;
      const hi = h * 0.34;
      const n = 7;
      const pts = [[0, base]];
      for (let i = 0; i < n; i++) {
        const c = 0.08 + (0.84 * (i + 0.5)) / n;
        const pw = (0.84 / n) * (0.2 + 0.68 * m * S((PI * (i + 0.5)) / n));
        pts.push([w * (c - pw / 2), base], [w * (c - pw / 2), hi], [w * (c + pw / 2), hi], [w * (c + pw / 2), base]);
      }
      pts.push([w, base]);
      return ptsToPath(pts);
    },
  },
  measure: {
    area: "Measurements",
    at: 0.5,
    say: (k) => `Ratio ${mix(k, 0.6, 1.4).toFixed(2)}`,
    path: (k, w, h) => {
      const off = (k - 0.5) * h * 0.3;
      const cy = h * 0.58;
      const pts = [[0, cy], [w * 0.25, cy], [w * 0.5, cy - h * 0.24 + off * 0.4], [w * 0.75, cy], [w * 0.5, cy + h * 0.24 + off * 0.4], [w * 0.25, cy]];
      return ptsToPath(pts) + `M${(w * 0.75).toFixed(1)} ${cy.toFixed(1)}H${w.toFixed(1)}`;
    },
  },
  maths: {
    area: "Maths",
    at: 0.4,
    say: (k) => `Exponent ${mix(k, 0.4, 2.2).toFixed(1)}`,
    path: (k, w, h) => {
      const p = mix(k, 0.4, 2.2);
      const base = h * 0.8;
      const amp = h * 0.46;
      const pts = Array.from({ length: 80 }, (_, i) => {
        const u = i / 79;
        return [u * w, base - Math.pow(u, p) * amp];
      });
      return ptsToPath(pts);
    },
  },
  comms: {
    area: "Communication",
    at: 0.6,
    say: (k) => `Depth ${Math.round(k * 100)}%`,
    path: (k, w, h) => {
      const cy = h * 0.58;
      const amp = h * 0.28;
      const pts = Array.from({ length: 140 }, (_, i) => {
        const u = i / 139;
        const env = 0.28 + 0.72 * (1 - k + k * (0.5 + 0.5 * Math.cos(u * 2 * PI)));
        return [u * w, cy - env * Math.sin(u * 14 * PI) * amp];
      });
      return ptsToPath(pts);
    },
  },
  ml: {
    area: "Machine learning",
    at: 0.4,
    say: (k) => `Step ${mix(k, 0.01, 0.1).toFixed(2)}`,
    path: (k, w, h) => {
      const base = h * 0.78;
      const amp = h * 0.48;
      const pts = Array.from({ length: 90 }, (_, i) => {
        const u = i / 89;
        const decay = Math.exp(-u * mix(k, 1.4, 6.2));
        const osc = k > 0.6 ? Math.cos(u * 18) * (k - 0.6) * 0.65 * decay : 0;
        return [u * w, base - clamp(decay + osc, 0, 1.05) * amp];
      });
      return ptsToPath(pts);
    },
  },
};
