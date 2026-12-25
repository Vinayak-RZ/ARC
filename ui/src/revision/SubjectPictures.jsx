import { useState } from "react";
import { clamp, ptsToPath, stepResponse } from "../pages/homeWire.js";

/** Large (>=200px tall on desktop) live interactive Big colour subject picture for each Roadmap band.
 *  Every picture uses pure SVG + real math so it looks sharp at any size and works offline. */
export function SubjectPicture({ lane }) {
  const [k, setK] = useState(0.45);
  const [active, setActive] = useState(false);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width) return;
    setActive(true);
    setK(clamp((e.clientX - r.left) / r.width, 0, 1));
  };
  const onLeave = () => {
    setActive(false);
    setK(0.45);
  };

  let caption = "";
  let art = null;

  if (lane === "maths") {
    const stretch = 0.7 + k * 0.9;
    caption = active ? `Eigenvalue λ₁ = ${(stretch * 2).toFixed(1)}` : "Matrices & differential equations";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <ellipse cx="180" cy="108" rx={78 * stretch} ry="56" transform="rotate(-24 180 108)" fill="rgba(255,255,255,0.18)" stroke="#ffffff" strokeWidth="5" />
        <ellipse cx="180" cy="108" rx={48 * stretch} ry="34" transform="rotate(-24 180 108)" fill="none" stroke="#ffd77a" strokeWidth="4" opacity="0.7" />
        <line x1="180" y1="108" x2={180 + 70 * stretch} y2={108 - 32 * stretch} stroke="#ffffff" strokeWidth="8" strokeLinecap="round" />
        <circle cx={180 + 70 * stretch} cy={108 - 32 * stretch} r="8" fill="#ffd77a" />
        <line x1="180" y1="108" x2="156" y2="56" stroke="#ffd77a" strokeWidth="7" strokeLinecap="round" />
        <circle cx="156" cy="56" r="7" fill="#ffd77a" />
      </svg>
    );
  } else if (lane === "electronics") {
    const smooth = k;
    let v = 0;
    const pts = Array.from({ length: 120 }, (_, i) => {
      const u = i / 119;
      const r = Math.abs(Math.sin(u * 4 * Math.PI));
      v = Math.max(r, v * (smooth < 0.08 ? 0 : 1 - 0.1 * (1 - smooth) ** 2 - 0.006));
      return [24 + u * 312, 168 - v * 116];
    });
    caption = active ? (smooth < 0.1 ? "No smoothing cap" : `Filter cap ${Math.round(smooth * 100)}%`) : "Diodes, op-amps & digital";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <line x1="24" y1="168" x2="336" y2="168" stroke="rgba(255,255,255,0.4)" strokeWidth="4" />
        <path d={ptsToPath(pts)} fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="28" y="28" width="60" height="36" fill="#125a59" stroke="#ffe08a" strokeWidth="5" />
        <circle cx="58" cy="46" r="9" fill="#ffe08a" />
      </svg>
    );
  } else if (lane === "signals") {
    const n = 1 + Math.round(k * 6);
    const pts = Array.from({ length: 140 }, (_, i) => {
      const u = i / 139;
      let y = 0;
      for (let j = 0; j < n; j++) y += Math.sin((2 * j + 1) * 4 * Math.PI * u) / (2 * j + 1);
      return [24 + u * 312, 108 - (y * 4 / Math.PI) * 58];
    });
    caption = active ? `${n} Fourier harmonics` : "Sampling, Laplace & Fourier";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <path d="M24 50H102V166H180V50H258V166H336" fill="none" stroke="#1b2430" strokeWidth="5" opacity="0.4" />
        <path d={ptsToPath(pts)} fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  } else if (lane === "circuits") {
    const lag = k * 75;
    const rad = (lag * Math.PI) / 180;
    const wave1 = Array.from({ length: 90 }, (_, i) => [154 + (i / 89) * 184, 108 - Math.sin((i / 89) * 2 * Math.PI) * 62]);
    const wave2 = Array.from({ length: 90 }, (_, i) => [154 + (i / 89) * 184, 108 - Math.sin((i / 89) * 2 * Math.PI - rad) * 48]);
    caption = active ? `Current lags ${Math.round(lag)}°` : "Phasors, mesh & RLC";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <circle cx="76" cy="108" r="54" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="6" />
        <line x1="76" y1="108" x2="128" y2="108" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" />
        <line x1="76" y1="108" x2={76 + Math.cos(rad) * 42} y2={108 + Math.sin(rad) * 42} stroke="#ffd77a" strokeWidth="8" strokeLinecap="round" />
        <path d={ptsToPath(wave1)} fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
        <path d={ptsToPath(wave2)} fill="none" stroke="#ffd77a" strokeWidth="7" strokeLinecap="round" />
      </svg>
    );
  } else if (lane === "control") {
    const z = 0.08 + k * 0.85;
    const pts = Array.from({ length: 120 }, (_, i) => [24 + (i / 119) * 312, 166 - stepResponse(z, (i / 119) * 20) * 84]);
    caption = active ? `Damping ζ = ${z.toFixed(2)}` : "Step response, Bode & PID";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <line x1="24" y1="82" x2="336" y2="82" stroke="#ffffff" strokeWidth="4" strokeDasharray="3 10" opacity="0.55" />
        <line x1="24" y1="166" x2="336" y2="166" stroke="#ffffff" strokeWidth="4" opacity="0.4" />
        <path d={ptsToPath(pts)} fill="none" stroke="#ffd9a0" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  } else if (lane === "machines") {
    const load = 0.2 + k * 0.65;
    const pts = Array.from({ length: 90 }, (_, i) => {
      const s = 0.01 + (i / 89) * 0.99;
      const t = (2 * s * 0.22) / (s * s + 0.22 * 0.22);
      return [24 + (1 - s) * 312, 174 - t * 124];
    });
    const dotX = 24 + (1 - load) * 312;
    const dotT = (2 * load * 0.22) / (load * load + 0.22 * 0.22);
    caption = active ? `Slip ${Math.round(load * 100)}%` : "Transformers & motor drives";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <line x1="24" y1={174 - dotT * 124} x2="336" y2={174 - dotT * 124} stroke="rgba(255,255,255,0.45)" strokeWidth="4" />
        <path d={ptsToPath(pts)} fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={dotX} cy={174 - dotT * 124} r="12" fill="#ffe27a" />
      </svg>
    );
  } else if (lane === "measure") {
    const offset = (k - 0.5) * 44;
    caption = active ? `Balance ${((k - 0.5) * 20).toFixed(1)} Ω` : "Bridges, meters & error";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <path d="M180 30L292 108L180 186L68 108Z" fill="none" stroke="#ffffff" strokeWidth="8" strokeLinejoin="round" />
        <line x1="68" y1="108" x2="292" y2="108" stroke="#8fd4ff" strokeWidth="6" strokeDasharray="4 10" />
        <circle cx="180" cy="108" r="24" fill="#3b4756" stroke="#8fd4ff" strokeWidth="6" />
        <line x1="180" y1="108" x2={180 + offset * 0.45} y2="90" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" />
      </svg>
    );
  } else if (lane === "power") {
    const angle = (k * 60 * Math.PI) / 180;
    const ptsA = Array.from({ length: 100 }, (_, i) => [20 + (i / 99) * 320, 108 - Math.sin((i / 99) * 4 * Math.PI + angle) * 56]);
    const ptsB = Array.from({ length: 100 }, (_, i) => [20 + (i / 99) * 320, 108 - Math.sin((i / 99) * 4 * Math.PI + angle + (2 * Math.PI) / 3) * 56]);
    const ptsC = Array.from({ length: 100 }, (_, i) => [20 + (i / 99) * 320, 108 - Math.sin((i / 99) * 4 * Math.PI + angle + (4 * Math.PI) / 3) * 56]);
    caption = active ? `Angle ${Math.round(k * 60)}°` : "Load flow, faults & protection";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <path d={ptsToPath(ptsA)} fill="none" stroke="#1b2430" strokeWidth="7" strokeLinecap="round" />
        <path d={ptsToPath(ptsB)} fill="none" stroke="#8f1f1a" strokeWidth="7" strokeLinecap="round" />
        <path d={ptsToPath(ptsC)} fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
      </svg>
    );
  } else {
    // Power electronics: PWM pulses
    const duty = 0.2 + k * 0.6;
    const n = 5;
    const cellW = 312 / n;
    const pts = [[24, 152]];
    for (let i = 0; i < n; i++) {
      const x = 24 + i * cellW;
      const pw = cellW * duty;
      pts.push([x, 152], [x, 54], [x + pw, 54], [x + pw, 152]);
    }
    pts.push([336, 152]);
    caption = active ? `Duty ${Math.round(duty * 100)}%` : "Rectifiers, DC-DC & inverters";
    art = (
      <svg viewBox="0 0 360 210" aria-hidden="true">
        <rect x="24" y="152" width="312" height="10" fill="rgba(255,255,255,0.22)" />
        <path d={ptsToPath(pts)} fill="none" stroke="#ffcf8a" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <div className="rd-bc-pic" onPointerMove={onMove} onPointerLeave={onLeave}>
      {art}
      <span className="rd-bc-pic-cap">{caption}</span>
    </div>
  );
}
