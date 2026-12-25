import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExampleThumb } from "../components/ExampleThumb.jsx";
import { SetupGuide } from "../components/SetupGuide.jsx";
import { engineSummary } from "../lib/engineHelp.js";
import { startedLessons, stepsDone, useDone } from "../explore/progress.js";
import { LESSONS, lessonById } from "../explore/registry.js";
import { useAgain } from "../solve/again.js";
import { relativeTime } from "../units/format.js";
import { displayTitle, subjectTag } from "../runDisplay.js";
import { bcSubject } from "../bcSubject.js";
import {
  clamp,
  makeRingQuestion,
  mix,
  ptsToPath,
  rlcEdge,
  rlcReadout,
  rlcW0,
  rlcZeta,
  settledTrail,
  SPAN,
  STEP,
  stepResponse,
  SUBJECT_SHAPES,
  VS,
} from "./homeWire.js";
import "./home-bc.css";

const SETUP_KEY = "arc-setup-done";

function readSetupDone() {
  try {
    return localStorage.getItem(SETUP_KEY) === "1";
  } catch {
    return false;
  }
}

function prefersReducedMotion() {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.motion === "reduced") return true;
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

const SUBJECT_ORDER = [
  { key: "circuits", label: "Circuits", large: true, route: { view: "studio", tab: "circuits" } },
  { key: "electronics", label: "Electronics", large: false, route: { view: "studio", tab: "circuits" } },
  { key: "signals", label: "Signals", large: false, route: { view: "studio", tab: "signals" } },
  { key: "control", label: "Control", large: false, route: { view: "studio", tab: "control" } },
  { key: "machines", label: "Machines", large: false, route: { view: "studio", tab: "machine" } },
  { key: "power", label: "Power systems", large: true, route: { view: "studio", tab: "power" } },
  { key: "pe", label: "Power electronics", large: false, route: { view: "studio", tab: "dcdc" } },
  { key: "measure", label: "Measurements", large: false, route: { view: "studio", tab: "bridge" } },
  { key: "maths", label: "Maths", large: false, route: { view: "learn" } },
  { key: "comms", label: "Communication", large: false, route: { view: "studio", tab: "smith" } },
  { key: "ml", label: "Machine learning", large: true, route: { view: "learn", tab: "explore" } },
];

const AREA_COUNTS = LESSONS.reduce((acc, l) => {
  acc[l.area] = (acc[l.area] || 0) + 1;
  return acc;
}, {});

/** Build SVG coil path with proportional turn count. */
function coilPath(x0, x1, y, turns, r) {
  const n = Math.max(2, Math.round(turns));
  const w = (x1 - x0) / n;
  let d = `M${x0.toFixed(1)} ${y}`;
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * w;
    d += `C${(cx - w * 0.45).toFixed(1)} ${y - r},${(cx + w * 0.45).toFixed(1)} ${y - r},${(x0 + (i + 1) * w).toFixed(1)} ${y}`;
  }
  return d;
}

/** Build full solid resistor body with yellow wiper showing active resistance fraction. */
function resistorPaths(x0, x1, y, R) {
  const frac = clamp((R - 10) / 390, 0.12, 1);
  const span = x1 - x0;
  const peaks = 6;
  const fullPts = [[x0, y]];
  for (let i = 0; i < peaks; i++) {
    const px = x0 + ((i + 0.5) / peaks) * span;
    fullPts.push([px, y + (i % 2 ? 22 : -22)]);
  }
  fullPts.push([x1, y]);
  const wiperX = x0 + span * frac;
  return {
    activeD: ptsToPath(fullPts),
    stubD: `M${x0.toFixed(1)} ${y - 34}H${wiperX.toFixed(1)}V${y - 20}`,
    wiperX,
  };
}

function HeroCircuit({ R, L, C, up, vCap, trail, beadOffset, onToggleSwitch, onChangeR, onChangeL, onChangeC }) {
  const dragRef = useRef(null);

  const startDrag = (kind) => (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startVal = kind === "R" ? R : kind === "L" ? L : C;
    dragRef.current = { kind, startX, startVal };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    if (d.kind === "R") onChangeR(clamp(Math.round(d.startVal + dx * 1.4), 10, 400));
    if (d.kind === "L") onChangeL(clamp(Math.round((d.startVal + dx * 0.16) * 2) / 2, 2, 40));
    if (d.kind === "C") onChangeC(clamp(Math.round((d.startVal + dx * 0.02) * 20) / 20, 0.4, 4));
  };
  const endDrag = () => {
    dragRef.current = null;
  };
  const onKeyAdjust = (kind) => (e) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    if (kind === "R") onChangeR(clamp(R + step * 10, 10, 400));
    if (kind === "L") onChangeL(clamp(Math.round((L + step * 2) * 2) / 2, 2, 40));
    if (kind === "C") onChangeC(clamp(Math.round((C + step * 0.2) * 20) / 20, 0.4, 4));
  };

  // Layout inside 1120x420 viewBox: hero capacitor dominates the right side (~260px tall!).
  const rInfo = resistorPaths(305, 505, 76, R);
  const coilTurns = 2 + Math.round(((L - 2) / 38) * 6);
  const coilD = coilPath(575, 770, 76, coilTurns, 30);

  // Hero capacitor: thick plates, width scales with C, yellow charge fills gap between plates.
  const capCenterX = 955;
  const plateHalfW = 54 + ((C - 0.4) / 3.6) * 56;
  const plateTopY = 128;
  const plateBotY = 368; // 240px gap + thick plates = ~270px tall hero object!
  const plateGap = plateBotY - plateTopY;
  // Map voltage [-3V..+9V] inside the trace and charge level clamped visually inside plates.
  const chargeFrac = clamp(vCap / 8, 0.04, 1);
  const chargeH = Math.max(18, chargeFrac * (plateGap - 24));
  const chargeY = plateBotY - 12 - chargeH;

  // Trace trailing left from the hero capacitor gap.
  const traceX0 = 168;
  const traceX1 = capCenterX - plateHalfW - 14;
  const zeroY = 326;
  const voltToY = (v) => zeroY - v * 20; // 5V -> 226, 0V -> 326, -2.5V -> 376
  const tracePts = trail.map((v, i) => [
    traceX0 + (i / Math.max(1, trail.length - 1)) * (traceX1 - traceX0),
    clamp(voltToY(v), 124, 398),
  ]);
  const traceD = ptsToPath(tracePts);

  const wireLeadD = `M82 100V76H145 M218 76H305 M505 76H575 M770 76H${capCenterX}V${plateTopY} M${capCenterX} ${plateBotY}V404H1068`;
  const beads = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ((i * 12.5 + beadOffset) % 100));

  return (
    <div className="bc-circuit-wrap" onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <svg
        className="bc-circuit-svg"
        viewBox="0 0 1120 420"
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={`Interactive RLC circuit: ${R} ohm resistor, ${L} millihenry coil, ${C.toFixed(1)} microfarad capacitor, switch ${up ? "up to 5 volts" : "down to ground"}`}
      >
        {/* Dotted 5 V reference and solid 0 V line, labels >=14px away */}
        <line x1={traceX0} y1={voltToY(5)} x2={traceX1} y2={voltToY(5)} stroke="#ffffff" strokeWidth="3" strokeDasharray="3 12" opacity="0.5" />
        <text x={traceX0 - 14} y={voltToY(5) + 6} textAnchor="end" fill="#ffffff" opacity="0.9">5 V</text>
        <line x1={traceX0} y1={zeroY} x2={traceX1} y2={zeroY} stroke="#ffffff" strokeWidth="3" opacity="0.32" />
        <text x={traceX0 - 14} y={zeroY + 6} textAnchor="end" fill="#ffffff" opacity="0.9">0 V</text>

        {/* Shrunk battery + ground on left */}
        <circle cx="82" cy="128" r="28" fill="#ffffff" />
        <text x="82" y="134" textAnchor="middle" fill="#1b2430">5 V</text>
        <path d="M82 156V184 M64 184H100 M71 196H93 M78 208H86" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" fill="none" />

        {/* Lower switch rail to ground */}
        <path d="M145 112H108V168" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" fill="none" />

        {/* Main lead wires */}
        <path d={wireLeadD} stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />

        {/* Live beads flowing along main top lead wire */}
        <path id="bc-hero-bead-path" d={`M218 76H${capCenterX}V${plateTopY}`} fill="none" stroke="none" />
        {beads.map((pct, i) => {
          const xStart = 228;
          const xEnd = capCenterX;
          const pos = (pct / 100) * (xEnd - xStart);
          const bx = xStart + pos;
          if (bx > xEnd - 12 || (bx > 300 && bx < 510) || (bx > 570 && bx < 775)) return null;
          return <circle key={i} cx={bx} cy="76" r="6" fill="#ffd77a" />;
        })}

        {/* Switch (clickable + Enter/Space) */}
        <g
          className="bc-circuit-switch"
          role="button"
          tabIndex={0}
          aria-label={`Toggle switch (currently ${up ? "up to 5 volts" : "down to ground"})`}
          onClick={onToggleSwitch}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onToggleSwitch();
            }
          }}
        >
          <rect x="132" y="54" width="98" height="78" fill="transparent" />
          <circle className="bc-grip-ring" cx="145" cy="76" r="14" fill="none" stroke="#ffd77a" strokeWidth="4" strokeOpacity="0" />
          <circle cx="145" cy="76" r="7" fill="#ffffff" />
          <circle cx="145" cy="112" r="7" fill="#ffffff" />
          <line
            x1="218"
            y1="76"
            x2="145"
            y2={up ? 76 : 112}
            stroke="#ffd77a"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <circle cx="218" cy="76" r="9" fill="#ffd77a" />
        </g>

        {/* Solid Variable Resistor + short unused stub */}
        <g
          className="bc-circuit-grip"
          role="slider"
          tabIndex={0}
          aria-label="Resistance"
          aria-valuemin={10}
          aria-valuemax={400}
          aria-valuenow={R}
          onPointerDown={startDrag("R")}
          onKeyDown={onKeyAdjust("R")}
        >
          <rect x="292" y="32" width="228" height="94" fill="transparent" />
          <path d={rInfo.activeD} stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d={rInfo.stubD} stroke="#ffd77a" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="bc-grip-ring" cx={rInfo.wiperX} cy="42" r="15" fill="none" stroke="#ffd77a" strokeWidth="4" strokeOpacity="0" />
          <circle cx={rInfo.wiperX} cy="42" r="9" fill="#ffd77a" />
          <text x="405" y="132" textAnchor="middle" fill="#ffffff">{R} Ω</text>
        </g>

        {/* Coil / Inductor */}
        <g
          className="bc-circuit-grip"
          role="slider"
          tabIndex={0}
          aria-label="Inductance"
          aria-valuemin={2}
          aria-valuemax={40}
          aria-valuenow={L}
          onPointerDown={startDrag("L")}
          onKeyDown={onKeyAdjust("L")}
        >
          <rect x="560" y="28" width="224" height="94" fill="transparent" />
          <path d={coilD} stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle className="bc-grip-ring" cx="672" cy="76" r="16" fill="none" stroke="#ffd77a" strokeWidth="4" strokeOpacity="0" />
          <circle cx="770" cy="76" r="9" fill="#ffd77a" />
          <text x="672" y="132" textAnchor="middle" fill="#ffffff">{L} mH</text>
        </g>

        {/* HERO CAPACITOR: big, thick plates, yellow charge bar filling the gap */}
        <g
          className="bc-circuit-grip"
          role="slider"
          tabIndex={0}
          aria-label="Capacitance"
          aria-valuemin={0.4}
          aria-valuemax={4}
          aria-valuenow={C}
          onPointerDown={startDrag("C")}
          onKeyDown={onKeyAdjust("C")}
        >
          <rect x={capCenterX - plateHalfW - 24} y={plateTopY - 22} width={(plateHalfW + 24) * 2} height={plateGap + 44} fill="transparent" />
          {/* Top plate */}
          <rect x={capCenterX - plateHalfW} y={plateTopY - 12} width={plateHalfW * 2} height="16" fill="#ffffff" />
          {/* Recessed plate interior */}
          <rect x={capCenterX - plateHalfW + 10} y={plateTopY + 12} width={plateHalfW * 2 - 20} height={plateGap - 24} fill="#204c9e" />
          {/* Live yellow charge bar */}
          <rect x={capCenterX - plateHalfW + 10} y={chargeY} width={plateHalfW * 2 - 20} height={chargeH} fill="#ffd77a" />
          {/* Big live voltage reading inside capacitor */}
          <text
            x={capCenterX}
            y={chargeH > 54 ? chargeY + chargeH / 2 + 12 : plateTopY + plateGap / 2 + 12}
            textAnchor="middle"
            fill={chargeH > 54 ? "#1b2430" : "#ffffff"}
            style={{ fontSize: "34px", fontWeight: 800, letterSpacing: "-0.04em" }}
          >
            {vCap.toFixed(1)} V
          </text>
          {/* Bottom plate */}
          <rect x={capCenterX - plateHalfW} y={plateBotY - 4} width={plateHalfW * 2} height="16" fill="#ffffff" />
          {/* Grab handle on right edge */}
          <circle className="bc-grip-ring" cx={capCenterX + plateHalfW} cy={plateTopY - 4} r="15" fill="none" stroke="#ffd77a" strokeWidth="4" strokeOpacity="0" />
          <circle cx={capCenterX + plateHalfW} cy={plateTopY - 4} r="9" fill="#ffd77a" />
          <text x={capCenterX - plateHalfW - 18} y={plateBotY + 10} textAnchor="end" fill="#ffffff">{C.toFixed(1)} µF</text>
        </g>

        {/* Live voltage trace feeding into hero capacitor */}
        {traceD ? (
          <path d={traceD} fill="none" stroke="#ffd77a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
      </svg>
    </div>
  );
}

/** Interactive yellow "Will it ring?" block with dark-red beads & first-rise preview. */
function RingQuiz({ onPractise }) {
  const [q, setQ] = useState(() => makeRingQuestion());
  const [guess, setGuess] = useState(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (guess === null) {
      setProgress(0);
      return undefined;
    }
    if (prefersReducedMotion()) {
      setProgress(1);
      return undefined;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now) => {
      const p = clamp((now - t0) / 1100, 0, 1);
      setProgress(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [guess, q]);

  const answer = (said) => setGuess(said);
  const next = () => {
    setGuess(null);
    setQ(makeRingQuestion());
  };

  // Plot geometry: 0 V sits on the bottom wire with dark red beads (#8f1f1a) for >=5:1 contrast.
  const W = 720;
  const H = 260;
  const x0 = 16;
  const x1 = W - 24;
  const base = 224;
  const y5 = 112;
  const scaleY = base - y5;
  const z = q.R / q.edge;

  // Before answering: show the FIRST RISE stopped right before it would overshoot (about tau = 0..1.35)
  // so the student is predicting something they can see, never an empty yellow block.
  const maxTau = 26;
  const previewTau = 1.45;
  const drawFraction = guess === null ? previewTau / maxTau : clamp(previewTau / maxTau + (1 - previewTau / maxTau) * progress, 0.05, 1);
  const drawX1 = x0 + (x1 - x0) * drawFraction;
  const steps = Math.max(16, Math.round(140 * drawFraction));
  const curvePts = Array.from({ length: steps + 1 }, (_, i) => {
    const px = x0 + ((drawX1 - x0) * i) / steps;
    const tau = ((px - x0) / (x1 - x0)) * maxTau;
    return [px, clamp(base - stepResponse(z, tau) * scaleY, 18, base + 12)];
  });
  const endPt = curvePts[curvePts.length - 1];
  const ok = guess === q.rings;
  const beadPositions = [0.06, 0.17, 0.28, 0.39, 0.5, 0.61, 0.72, 0.83, 0.94];

  return (
    <section className="bc-ring" id="ring" data-subject="power" aria-labelledby="bc-ring-h2">
      <div className="bc-home-in">
        <div className="bc-ring-grid">
          <h2 id="bc-ring-h2" className="bc-ring-h2">Will it ring?</h2>
          <div>
            <div className="bc-ring-vals">
              <div><b>{q.R} Ω</b><span>resistor</span></div>
              <div><b>{q.L} mH</b><span>coil</span></div>
              <div><b>{q.C} µF</b><span>capacitor</span></div>
            </div>
            <div className="bc-ring-acts">
              {guess === null ? (
                <>
                  <button type="button" className="bc-btn" onClick={() => answer(true)}>It rings</button>
                  <button type="button" className="bc-btn" onClick={() => answer(false)}>It just settles</button>
                </>
              ) : (
                <button type="button" className="bc-btn" onClick={next}>Another one</button>
              )}
            </div>
            <p className="bc-ring-ans" aria-live="polite">
              {guess === null
                ? "The curve has started rising. Does it overshoot 5 V, or settle smoothly?"
                : `${ok ? "Yes." : "Not this time."} The boundary is 2√(L/C) = ${Math.round(q.edge).toLocaleString("en")} Ω. ${q.R} Ω is ${q.rings ? "below it, so it rings" : "above it, so it just settles"}.`}
            </p>
            <button type="button" className="bc-ring-link" onClick={onPractise}>
              All practice questions
            </button>
          </div>
          <div className="bc-ring-plot-wrap">
            <svg className="bc-ring-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={guess === null ? "First rise of step response awaiting prediction" : "Complete RLC step response curve"}>
              {/* 5 V dashed line and label with >=14px gap */}
              <line x1={x0} y1={y5} x2={x1} y2={y5} stroke="#1b2430" strokeWidth="4" strokeDasharray="3 12" opacity="0.55" />
              <text x={x1} y={y5 - 16} textAnchor="end">5 V</text>
              {/* 0 V live wire with HIGH-CONTRAST dark red beads (#8f1f1a on #ffc53d) */}
              <line x1="0" y1={base} x2={W} y2={base} stroke="#1b2430" strokeWidth="8" strokeLinecap="round" />
              {beadPositions.map((p, i) => (
                <circle key={i} cx={p * W} cy={base} r="6.5" fill="#8f1f1a" />
              ))}
              <text x={x1} y={base - 18} textAnchor="end">0 V</text>
              {/* Real step response curve */}
              <path d={ptsToPath(curvePts)} fill="none" stroke="#1b2430" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              {guess === null && endPt ? (
                <circle cx={endPt[0]} cy={endPt[1]} r="9" fill="#8f1f1a" />
              ) : null}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Playable subject tile with live SVG waveform (no cluttered beads). */
function SubjectTile({ item, count, onOpen }) {
  const shape = SUBJECT_SHAPES[item.key];
  const [val, setVal] = useState(shape.at);
  const [active, setActive] = useState(false);

  const onPointerMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width) return;
    setActive(true);
    setVal(clamp((e.clientX - r.left) / r.width, 0, 1));
  };
  const onLeave = () => {
    setActive(false);
    setVal(shape.at);
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActive(true);
      setVal((v) => clamp(v + 0.08, 0, 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActive(true);
      setVal((v) => clamp(v - 0.08, 0, 1));
    }
  };

  const W = item.large ? 520 : 280;
  const H = 132;
  const d = shape.path(val, W, H);
  const countLabel = active ? shape.say(val) : `${count} ${count === 1 ? "lesson" : "lessons"}`;

  return (
    <button
      type="button"
      className={`bc-sub-tile${item.large ? " is-large" : ""}`}
      data-subject={item.key}
      onClick={() => onOpen(item.route)}
      onPointerMove={onPointerMove}
      onPointerLeave={onLeave}
      onKeyDown={onKeyDown}
    >
      <span className="bc-sub-meta">
        <span className="bc-sub-name">{item.label}</span>
        <span className="bc-sub-count">{countLabel}</span>
      </span>
      <svg className="bc-sub-art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={d} fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** Playable studio showcase tile. */
function StudioTile({ kind, title, subject, tab, onOpen }) {
  const [val, setVal] = useState(0.45);
  const [active, setActive] = useState(false);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width) return;
    setActive(true);
    setVal(clamp((e.clientX - r.left) / r.width, 0, 1));
  };
  const onLeave = () => {
    setActive(false);
    setVal(0.45);
  };

  let label = "";
  let art = null;
  if (kind === "circuit") {
    const volts = (val * 5).toFixed(1);
    label = active ? `${volts} V` : "Draw & simulate";
    const fillH = clamp(val, 0.1, 0.95) * 140;
    art = (
      <svg className="bc-studio-svg" viewBox="0 0 360 280" aria-hidden="true">
        <path d="M56 130V54H130l12-20 22 40 22-40 22 40 12-20H296V110 M296 196V240H56V180" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="242" y={190 - fillH * 0.45} width="108" height={fillH * 0.45} fill="#ffd77a" />
        <line x1="234" y1="110" x2="358" y2="110" stroke="currentColor" strokeWidth="10" strokeLinecap="round" />
        <line x1="234" y1="196" x2="358" y2="196" stroke="currentColor" strokeWidth="10" strokeLinecap="round" />
        <circle cx="56" cy="155" r="24" fill="currentColor" />
      </svg>
    );
  } else if (kind === "control") {
    const z = mix(val, 0.08, 0.92);
    label = active ? `ζ = ${z.toFixed(2)}` : "Step & Bode";
    const pts = Array.from({ length: 120 }, (_, i) => {
      const u = i / 119;
      return [u * 600, 148 - stepResponse(z, u * 22) * 86];
    });
    art = (
      <svg className="bc-studio-svg" viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="62" x2="600" y2="62" stroke="currentColor" strokeWidth="4" strokeDasharray="3 12" opacity="0.55" />
        <path d={ptsToPath(pts)} fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  } else if (kind === "digital") {
    const st = Math.min(3, Math.floor(val * 4));
    label = active ? `State S${st}` : "FSM & K-maps";
    const nodes = [66, 150, 234, 318];
    art = (
      <svg className="bc-studio-svg" viewBox="0 0 384 160" aria-hidden="true">
        <line x1="66" y1="80" x2="318" y2="80" stroke="currentColor" strokeWidth="7" />
        {nodes.map((x, i) => (
          <circle key={i} cx={x} cy="80" r={i === st ? 28 : 20} fill={i === st ? "#ffe08a" : "#125a59"} stroke="currentColor" strokeWidth="6" />
        ))}
      </svg>
    );
  } else {
    const n = 1 + Math.round(val * 6);
    label = active ? `${n} harmonics` : "Fourier & s-plane";
    const pts = Array.from({ length: 160 }, (_, i) => {
      const u = i / 159;
      let y = 0;
      for (let k = 0; k < n; k++) y += Math.sin((2 * k + 1) * 4 * Math.PI * u) / (2 * k + 1);
      return [u * 384, 82 - (y * 4 / Math.PI) * 50];
    });
    art = (
      <svg className="bc-studio-svg" viewBox="0 0 384 160" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 32H96V132H192V32H288V132H384" fill="none" stroke="#1b2430" strokeWidth="4" opacity="0.4" />
        <path d={ptsToPath(pts)} fill="none" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <button
      type="button"
      className="bc-studio-tile"
      data-subject={subject}
      onClick={() => onOpen({ view: "studio", tab })}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <span className="bc-studio-head">
        <b>{title}</b>
        <small>{label}</small>
      </span>
      {art}
    </button>
  );
}

export function HomePage({ runs = [], onRunsChange, onOpenProblem, onNavigate }) {
  const [R, setR] = useState(40);
  const [L, setL] = useState(10);
  const [C, setC] = useState(1);
  const [up, setUp] = useState(1);
  const [sim, setSim] = useState(() => {
    const initialTrail = settledTrail(40, 10, 1, 1);
    return { x: initialTrail[initialTrail.length - 1], dx: 0, trail: initialTrail, bead: 0 };
  });

  const simRef = useRef({ R: 40, L: 10, C: 1, up: 1, x: VS, dx: 0, trail: settledTrail(40, 10, 1, 1), bead: 0 });
  useEffect(() => {
    simRef.current.R = R;
    simRef.current.L = L;
    simRef.current.C = C;
    simRef.current.up = up;
  }, [R, L, C, up]);

  // Physics loop (paused cleanly when reduced motion is active).
  useEffect(() => {
    if (prefersReducedMotion()) {
      const tr = settledTrail(R, L, C, up);
      const vEnd = tr[tr.length - 1];
      simRef.current.x = vEnd;
      simRef.current.dx = 0;
      simRef.current.trail = tr;
      setSim({ x: vEnd, dx: 0, trail: tr, bead: 0 });
      return undefined;
    }
    let last = performance.now();
    let owed = 0;
    let frame = 0;
    let uiTick = 0;
    const tick = (now) => {
      if (!document.hidden) {
        owed += Math.min(0.05, (now - last) / 1000);
        const s = simRef.current;
        const w = rlcW0(s.L, s.C);
        const z = rlcZeta(s.R, s.L, s.C);
        const target = s.up ? VS : 0;
        let stepped = false;
        while (owed >= STEP) {
          s.dx += (target - s.x - 2 * z * s.dx) * w * STEP;
          s.x += s.dx * w * STEP;
          s.trail.push(s.x);
          if (s.trail.length > Math.round(SPAN / STEP)) s.trail.shift();
          s.bead = (s.bead + Math.max(0.02, Math.abs(s.dx) * 0.25) * 60 * STEP) % 100;
          owed -= STEP;
          stepped = true;
        }
        uiTick += 1;
        if (stepped && uiTick % 2 === 0) {
          setSim({ x: s.x, dx: s.dx, trail: s.trail.slice(), bead: s.bead });
        }
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [R, L, C, up]);

  // Design bug fix: with reduced motion on, toggling the switch jumps straight to the settled state!
  const toggleSwitch = useCallback(() => {
    setUp((prev) => {
      const next = prev ? 0 : 1;
      if (prefersReducedMotion()) {
        const tr = settledTrail(simRef.current.R, simRef.current.L, simRef.current.C, next);
        const settledV = next ? VS : 0;
        simRef.current.x = settledV;
        simRef.current.dx = 0;
        simRef.current.trail = tr;
        setSim({ x: settledV, dx: 0, trail: tr, bead: 0 });
      }
      return next;
    });
  }, []);

  // Real December app data: setup guide, engines, examples, started lessons, due practice, recent runs.
  const [examples, setExamples] = useState([]);
  const [engines, setEngines] = useState(null);
  const [checking, setChecking] = useState(false);
  const [setupDone, setSetupDone] = useState(readSetupDone);
  const [setupOpen, setSetupOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/examples").then((r) => r.json()).then((d) => setExamples(d.examples || [])).catch(() => setExamples([]));
  }, []);

  const checkEngines = useCallback(() => {
    setChecking(true);
    return fetch("/api/engines")
      .then((r) => r.json())
      .then((d) => setEngines(d.engines || []))
      .catch(() => setEngines([]))
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    checkEngines();
  }, [checkEngines]);

  async function solveExample(id) {
    setBusy(true);
    try {
      const r = await fetch(`/api/examples/${id}/run`, { method: "POST" });
      const body = await r.json();
      if (body.run_id) {
        onRunsChange?.();
        onOpenProblem?.(body.run_id);
      }
    } finally {
      setBusy(false);
    }
  }

  function finishSetup() {
    try {
      localStorage.setItem(SETUP_KEY, "1");
    } catch {
      /* ignore */
    }
    setSetupDone(true);
    setSetupOpen(false);
  }

  function startWith(choice) {
    finishSetup();
    if (choice === "learn") onNavigate?.({ view: "learn" });
    else if (choice === "build") onNavigate?.({ view: "studio", tab: "circuits" });
    else if (examples.length) solveExample((examples.find((e) => e.id === "rlc-step") || examples[0]).id);
    else onNavigate?.({ view: "problems" });
  }

  const lessonsDone = useDone();
  const started = startedLessons(lessonsDone).map(lessonById).filter(Boolean).slice(0, 2);
  const again = useAgain();
  const recent = useMemo(() => {
    const sorted = [...runs].sort((a, b) => Number(b.modified_at || 0) - Number(a.modified_at || 0));
    const seen = new Set();
    const out = [];
    for (const run of sorted) {
      const key = displayTitle(run).trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(run);
      if (out.length === 4) break;
    }
    return out;
  }, [runs]);

  const { ready, total } = engineSummary(engines);
  const engineText = total ? `${ready} of ${total} engines ready` : "Runs on this machine";
  const continueLabel = started.length
    ? `Continue: ${started[0].title}`
    : recent.length
      ? `Continue: ${displayTitle(recent[0])}`
      : "Explore lessons";
  const continueAction = () => {
    if (started.length) onNavigate?.({ view: "learn", tab: "explore", focus: started[0].id });
    else if (recent.length) onOpenProblem?.(recent[0].id);
    else onNavigate?.({ view: "learn", tab: "explore" });
  };

  return (
    <div className="bc-home">
      {/* Blue opening stage with live RLC circuit */}
      <section className="bc-hero-stage" data-subject="circuits" aria-label="Interactive RLC circuit">
        <HeroCircuit
          R={R}
          L={L}
          C={C}
          up={up}
          vCap={sim.x}
          trail={sim.trail}
          beadOffset={sim.bead}
          onToggleSwitch={toggleSwitch}
          onChangeR={setR}
          onChangeL={setL}
          onChangeC={setC}
        />
        <div className="bc-hero-tell bc-home-in">
          <div>
            <h1 className="bc-hero-title">Electrical engineering you can touch.</h1>
          </div>
          <p className="bc-hero-say" aria-live="polite">
            {rlcReadout(R, L, C, up, sim.x)}
          </p>
          <div className="bc-hero-actions">
            <button type="button" className="bc-btn is-white bc-hero-primary" onClick={continueAction}>
              {continueLabel}
            </button>
            <button
              type="button"
              className="bc-btn is-sun"
              onClick={() => onNavigate?.({ view: "solve", focus: "practice" })}
            >
              Practise
            </button>
            <button
              type="button"
              className="bc-btn is-deep"
              onClick={() => onNavigate?.({ view: "solve" })}
            >
              Your own numbers
            </button>
          </div>
        </div>
      </section>

      {setupOpen ? (
        <div className="bc-home-in" style={{ paddingBlock: 24 }}>
          <SetupGuide
            engines={engines}
            checking={checking}
            busy={busy}
            onRecheck={checkEngines}
            onStart={startWith}
            onSkip={finishSetup}
            onClose={() => setSetupOpen(false)}
          />
        </div>
      ) : null}

      {/* Yellow "Will it ring?" block */}
      <RingQuiz onPractise={() => onNavigate?.({ view: "solve", focus: "practice" })} />

      {/* White band: Continue working + Worked examples */}
      <section className="bc-work-band" aria-labelledby="continue-heading">
        <div className="bc-margin-wire" aria-hidden="true" />
        <div className="bc-home-in bc-work-grid">
          <div>
            <div className="bc-section-head">
              <h2 id="continue-heading">Continue working</h2>
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "problems" })}>
                All problems
              </button>
            </div>
            {started.length || again.length || recent.length ? (
              <ul className="bc-work-rows">
                {started.map((lesson) => {
                  const prog = stepsDone(lessonsDone, lesson.id);
                  return (
                    <li key={`lesson-${lesson.id}`}>
                      <button
                        type="button"
                        className="bc-work-row"
                        onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: lesson.id })}
                      >
                        <span className="bc-work-row-main">
                          <strong>{lesson.title}</strong>
                          <span className="bc-work-row-meta">{lesson.area} · {prog.done} of {prog.total} steps</span>
                        </span>
                        <span className="bc-work-badge" data-subject={bcSubject(lesson.area)}>Lesson</span>
                      </button>
                    </li>
                  );
                })}
                {again.slice(0, 2).map((item) => (
                  <li key={`again-${item.id || item.kind}`}>
                    <button
                      type="button"
                      className="bc-work-row"
                      onClick={() => onNavigate?.({ view: "solve", focus: `practice:${item.kind || ""}` })}
                    >
                      <span className="bc-work-row-main">
                        <strong>{item.title || item.label || "Practice question"}</strong>
                        <span className="bc-work-row-meta">Due for another try</span>
                      </span>
                      <span className="bc-work-badge" data-subject="power">Retry</span>
                    </button>
                  </li>
                ))}
                {recent.map((run) => (
                  <li key={run.id}>
                    <button type="button" className="bc-work-row" onClick={() => onOpenProblem?.(run.id)}>
                      <span className="bc-work-row-main">
                        <strong>{displayTitle(run)}</strong>
                        <span className="bc-work-row-meta">
                          {subjectTag(run) || "Problem"} · {relativeTime(run.modified_at)}
                        </span>
                      </span>
                      <span className="bc-work-badge" data-subject={bcSubject(subjectTag(run))}>Run</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rv-empty">No recent runs yet. Try a worked example beside this, or start a lesson below.</p>
            )}
          </div>

          <div>
            <div className="bc-section-head">
              <h2>Try a worked example</h2>
              <button type="button" className="rv-link" onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>
                Open roadmap
              </button>
            </div>
            {examples.length ? (
              <div className="bc-examples-grid">
                {examples.slice(0, 4).map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    className="bc-example-tile"
                    disabled={busy}
                    onClick={() => solveExample(ex.id)}
                  >
                    <span className="bc-example-thumb">
                      <ExampleThumb id={ex.id} />
                    </span>
                    <span className="bc-example-copy">
                      <strong>{ex.title}</strong>
                      <span>{ex.subject}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="rv-empty">Worked examples load from the local solver server.</p>
            )}
          </div>
        </div>
      </section>

      {/* Pick a subject: mixed-size tiles with large live interactive pictures */}
      <section aria-labelledby="bc-subs-h2">
        <div className="bc-subs-head bc-home-in">
          <h2 id="bc-subs-h2">Pick a subject.</h2>
          <p>Move across any tile to bend its waveform. Click to open it.</p>
        </div>
        <div className="bc-subs-grid">
          {SUBJECT_ORDER.map((item) => {
            const areaName = SUBJECT_SHAPES[item.key]?.area || item.label;
            const count = AREA_COUNTS[areaName] || 0;
            return (
              <SubjectTile
                key={item.key}
                item={item}
                count={count}
                onOpen={(route) => onNavigate?.(route)}
              />
            );
          })}
          <button
            type="button"
            className="bc-sub-tile is-large is-all"
            onClick={() => onNavigate?.({ view: "learn", tab: "explore" })}
          >
            <span className="bc-sub-meta">
              <span className="bc-sub-name">All {LESSONS.length} lessons</span>
              <span className="bc-sub-count">One interactive lesson after another</span>
            </span>
          </button>
        </div>
      </section>

      {/* Studios asymmetric colour showcase */}
      <section aria-label="Interactive studios">
        <div className="bc-studios-grid">
          <StudioTile kind="circuit" title="Circuit Studio" subject="circuits" tab="circuits" onOpen={onNavigate} />
          <StudioTile kind="control" title="Control Studio" subject="control" tab="control" onOpen={onNavigate} />
          <StudioTile kind="digital" title="Digital Studio" subject="electronics" tab="digital" onOpen={onNavigate} />
          <StudioTile kind="signals" title="Signals Studio" subject="signals" tab="signals" onOpen={onNavigate} />
        </div>
      </section>

      {/* White ending terminating in ground symbol */}
      <footer className="bc-home-end">
        <div className="bc-home-in bc-home-end-inner">
          <div className="bc-home-end-links">
            <button type="button" onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>Roadmap</button>
            <button type="button" onClick={() => onNavigate?.({ view: "solve", focus: "practice" })}>Practise</button>
            <button type="button" onClick={() => onNavigate?.({ view: "studio" })}>All studios</button>
            <button type="button" onClick={() => onNavigate?.({ view: "library" })}>Library</button>
            <button
              type="button"
              className="bc-home-setup"
              aria-label={
                setupDone
                  ? total
                    ? `${ready} of ${total} engines ready on this machine. Open setup`
                    : "Setup. Check the engines on this machine"
                  : "Get started"
              }
              aria-expanded={setupOpen}
              onClick={() => setSetupOpen((o) => !o)}
            >
              {setupDone ? engineText : "Get started"}
            </button>
          </div>
          <svg className="bc-home-ground" width="84" height="58" viewBox="0 0 84 58" aria-label="Ground">
            <line x1="42" y1="0" x2="42" y2="26" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
            <circle cx="42" cy="10" r="6" fill="#ffd77a" />
            <line x1="12" y1="26" x2="72" y2="26" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
            <line x1="22" y1="40" x2="62" y2="40" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
            <line x1="33" y1="53" x2="51" y2="53" stroke="#285fc5" strokeWidth="8" strokeLinecap="round" />
          </svg>
        </div>
      </footer>
    </div>
  );
}
