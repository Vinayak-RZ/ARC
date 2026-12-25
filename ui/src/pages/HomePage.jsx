import { useEffect, useMemo, useRef, useState } from "react";
import { LESSONS } from "../explore/registry.js";
import { useDone } from "../explore/progress.js";
import { useForms } from "../solve/useForms.js";
import { useStageTopBar } from "../bcSubject.js";
import "./home-bc.css";

/* Faithful React port of docs/design/colour-and-wire/home.html (arc-home.html).
   Big colour blocks + ONE continuous Live wire running from the battery at the top
   through the live RLC circuit, the "Will it ring?" plot, all 12 uniform subject tiles,
   the 4-tile Studio mosaic, and ending in ground at the bottom. */

const INK = "#1b2430";
const SUN = "#ffc53d";
const STEP = 1 / 120;
const SPAN = 7.2;
const VS = 5;
const S = Math.sin;
const PI = Math.PI;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (k, a, b) => a + (b - a) * k;
const win = (u, a = 0.12) => clamp(Math.min(u, 1 - u) / a, 0, 1);
const mid = (u, a = 0.16) => clamp((u - a) / (1 - 2 * a), 0, 1);
const svgEl = (tag, attrs = {}, parent) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
const curveD = (f, x0, x1, n = 240) => {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    d += `${i ? "L" : "M"}${x.toFixed(1)} ${f(x).toFixed(1)}`;
  }
  return d;
};
const drawGround = (parent, x, y, k, colour) =>
  svgEl(
    "path",
    {
      class: "w",
      stroke: colour,
      d: `M${x} ${y - 6}V${y}M${x - 24 * k} ${y}h${48 * k}M${x - 15 * k} ${y + 13 * k}h${30 * k}M${x - 6 * k} ${y + 26 * k}h${12 * k}`,
    },
    parent,
  );

const SUBJECT_NAMES = [
  ["circuits", "Circuits"],
  ["electronics", "Electronics"],
  ["signals", "Signals"],
  ["control", "Control"],
  ["machines", "Machines"],
  ["power", "Power systems"],
  ["pe", "Power electronics"],
  ["measure", "Measurements"],
  ["maths", "Maths"],
  ["ml", "Machine learning"],
  ["comms", "Communication"],
];

const zig = (k) => 1 + Math.round(k * 4);
const duty = (k) => mix(k, 0.15, 0.85);
const damp = (k) => mix(k, 0.04, 0.9);
const turns = (k) => 2 + Math.round(k * 5);
const volts = (k) => mix(k, 0.5, 1.3);
const modul = (k) => mix(k, 0.1, 1);
const wide = (k) => mix(k, 0.085, 0.2);
const depth = (k) => k;

const SHAPE = {
  circuits: {
    at: 0.5,
    say: (k) => `${zig(k) * 10} Ω`,
    pts: (k) => {
      const n = zig(k) * 2;
      const p = [[0, 0], [0.2, 0]];
      for (let i = 0; i < n; i++) p.push([0.2 + (0.6 * (i + 0.5)) / n, i % 2 ? -1 : 1]);
      return [...p, [0.8, 0], [1, 0]];
    },
  },
  electronics: {
    at: 0,
    say: (k) => (k < 0.05 ? "No smoothing" : k < 0.5 ? "Small capacitor" : "Large capacitor"),
    pts: (k) => {
      let v = 0;
      return Array.from({ length: 181 }, (_, i) => {
        const u = i / 180;
        const m = mid(u);
        const r = Math.max(0, S(m * 6 * PI)) * 1.25;
        v = m > 0.9 ? Math.max(r, v * 0.8) : Math.max(r, v * (k < 0.05 ? 0 : 1 - 0.09 * (1 - k) ** 2 - 0.004));
        return [u, u > 0.9 ? 0 : v];
      });
    },
  },
  signals: {
    at: 0.5,
    say: (k) => `On for ${Math.round(duty(k) * 100)} %`,
    pts: (k) => {
      const d = duty(k) * 0.36;
      const p = [[0, 0], [0.14, 0]];
      for (const s of [0.14, 0.5]) p.push([s, 1], [s + d, 1], [s + d, -1], [s + 0.36, -1]);
      return [...p, [0.86, 0], [1, 0]];
    },
  },
  control: {
    at: 0.12,
    say: (k) => `Damping ${damp(k).toFixed(2)}`,
    f: (u, k) => {
      const z = damp(k);
      const t = mid(u, 0.12) * 5;
      return 1.75 * Math.exp((-t * 5.2 * z) / Math.sqrt(1 - z * z)) * S(t * 5.2) * clamp((5 - t) * 2, 0, 1);
    },
  },
  machines: {
    at: 0.4,
    say: (k) => `${turns(k)} turns`,
    xy: (t, k) => {
      const n = turns(k);
      const a = t * n * 2 * PI;
      return [0.19 + 0.62 * t - 0.06 * S(a), 0.75 * (1 - Math.cos(a))];
    },
  },
  power: {
    at: 0.62,
    say: (k) => `${volts(k).toFixed(2)} per unit`,
    f: (u, k) => 1.15 * volts(k) * S(u * 4 * PI),
  },
  pe: {
    at: 0.72,
    say: (k) => `Modulation ${modul(k).toFixed(2)}`,
    pts: (k) => {
      const p = [[0, 0]];
      const n = 6;
      for (let i = 0; i < n; i++) {
        const c = 0.1 + (0.8 * (i + 0.5)) / n;
        const w = 0.133 * (0.18 + 0.74 * modul(k) * S((PI * (i + 0.5)) / n));
        p.push([c - w / 2, 0], [c - w / 2, 1.3], [c + w / 2, 1.3], [c + w / 2, 0]);
      }
      return [...p, [1, 0]];
    },
  },
  measure: {
    at: 0.68,
    say: (k) => `${Math.round(k * 100)} V`,
    xy: (t) => [0.5 - 0.3 * Math.cos(t * PI), 1.45 * S(t * PI)],
    needle: (k, a) => [-Math.cos(k * PI) * a * 1.13, -S(k * PI) * a * 1.13],
  },
  maths: {
    at: 0.4,
    say: (k) => `Spread ${(wide(k) * 10).toFixed(1)}`,
    f: (u, k) => (0.221 / wide(k)) * Math.exp(-(((u - 0.5) / wide(k)) ** 2)),
  },
  ml: {
    at: 0.4,
    say: (k) => `Learning rate ${mix(k, 0.01, 0.1).toFixed(2)}`,
    f: (u, k) => {
      const t = mid(u, 0.14);
      return t <= 0 || t >= 1
        ? 0
        : 1.6 * Math.min(1, t * 14) * Math.exp(-t * mix(k, 0.9, 7.6)) * (1 + mix(k, 0.06, 0.6) * S(t * 46)) * clamp((1 - t) * 6, 0, 1);
    },
  },
  comms: {
    at: 0.68,
    say: (k) => `Depth ${Math.round(k * 100)} %`,
    f: (u, k) => S(u * 26 * PI) * 0.775 * (1 - depth(k) * Math.cos(u * 4 * PI)) * win(u, 0.1),
  },
};

function makeRingQuestion(first = false) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const L = first ? 1e-3 : pick([1e-3, 2.2e-3, 4.7e-3, 10e-3, 22e-3]);
  const C = first ? 100e-9 : pick([10e-9, 47e-9, 100e-9, 220e-9, 1e-6]);
  const edgeVal = 2 * Math.sqrt(L / C);
  const rings = first || Math.random() < 0.5;
  const E = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  const want = edgeVal * (first ? 0.13 : rings ? pick([0.12, 0.2, 0.35]) : pick([1.6, 2.4, 3.5]));
  const dec = 10 ** Math.floor(Math.log10(want));
  const Rq = +(E.reduce((a, b) => (Math.abs(b * dec - want) < Math.abs(a * dec - want) ? b : a)) * dec).toPrecision(2);
  return { L, C, R: Rq, edge: edgeVal, rings: Rq < edgeVal };
}

function fmtUnit(q, u) {
  const [s, k] = q >= 1 ? ["", 1] : q >= 0.9e-3 ? ["m", 1e3] : q >= 0.9e-6 ? ["µ", 1e6] : ["n", 1e9];
  return `${+(q * k).toPrecision(3)} ${s}${u}`;
}

function attachPlayable(el, start, calmRef, set) {
  let k = start;
  let x0 = 0;
  let moved = false;
  let timer = 0;
  const put = (v) => {
    k = clamp(v, 0, 1);
    set(k, true);
  };
  const rest = () => {
    cancelAnimationFrame(timer);
    if (k === start) return set(null, false);
    const step = () => {
      k += (start - k) * 0.16;
      if (Math.abs(start - k) < 0.01 || calmRef.current) {
        k = start;
        set(null, false);
      } else {
        set(k, false);
        timer = requestAnimationFrame(step);
      }
    };
    timer = requestAnimationFrame(step);
  };
  const fromEvent = (e) => {
    cancelAnimationFrame(timer);
    const r = el.getBoundingClientRect();
    put(clamp(((e.clientX - r.left) / r.width) * 1.16 - 0.08, 0, 1));
  };
  const onDown = (e) => {
    x0 = e.clientX;
    moved = false;
  };
  const onMove = (e) => {
    if (e.buttons && Math.abs(e.clientX - x0) > 8) moved = true;
    if (e.pointerType === "mouse" || moved) fromEvent(e);
  };
  const onClick = (e) => {
    if (moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const onKey = (e) => {
    const by = { ArrowRight: 0.1, ArrowLeft: -0.1 }[e.key];
    if (by) {
      e.preventDefault();
      put(k + by);
    }
  };
  el.draggable = false;
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerleave", rest);
  el.addEventListener("pointercancel", rest);
  el.addEventListener("blur", rest);
  el.addEventListener("click", onClick, true);
  el.addEventListener("keydown", onKey);
  return () => {
    cancelAnimationFrame(timer);
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerleave", rest);
    el.removeEventListener("pointercancel", rest);
    el.removeEventListener("blur", rest);
    el.removeEventListener("click", onClick, true);
    el.removeEventListener("keydown", onKey);
  };
}

function attachGrip(parent, { label, min, max, step, get, set, toValue, text, done }) {
  const g = svgEl("g", { class: "bc-grip", tabindex: 0, role: "slider", "aria-label": label, "aria-valuemin": min, "aria-valuemax": max }, parent);
  svgEl("circle", { class: "hit", r: 40 }, g);
  svgEl("circle", { class: "ring", r: 30 }, g);
  svgEl("circle", { class: "knob", r: 23 }, g);
  const put = (v) => set(clamp(Math.round(v / step) * step, min, max));
  g.addEventListener("keydown", (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (by) {
      e.preventDefault();
      put(get() + by * step);
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      put(e.key === "Home" ? min : max);
    }
  });
  g.addEventListener("keyup", (e) => /^(Arrow|Page|Home|End)/.test(e.key) && done?.());
  g.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  g.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    g.focus({ preventScroll: true });
    g.setPointerCapture(e.pointerId);
  });
  g.addEventListener("pointermove", (e) => {
    if (!g.hasPointerCapture(e.pointerId)) return;
    const r = g.ownerSVGElement.getBoundingClientRect();
    put(toValue(e.clientX - r.left, e.clientY - r.top));
  });
  g.addEventListener("lostpointercapture", () => done?.());
  return (x, y) => {
    g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const v = get();
    g.setAttribute("aria-valuenow", String(v));
    g.setAttribute("aria-valuetext", text(v));
  };
}

export function HomePage({ onNavigate }) {
  const done = useDone();
  const { forms } = useForms();
  const pageRef = useRef(null);
  const picRef = useRef(null);
  const ringRef = useRef(null);
  const plotRef = useRef(null);
  const subsRef = useRef(null);
  const studiosRef = useRef(null);
  const endRef = useRef(null);
  const wireRef = useRef(null);
  const sayRef = useRef(null);

  const [ringQ, setRingQ] = useState(() => makeRingQuestion(true));
  const [ringDone, setRingDone] = useState(false);
  const [ringOk, setRingOk] = useState(false);
  const ringStateRef = useRef({ ...ringQ, done: false, t: 1 });
  const drawCurveRef = useRef(() => {});

  const syncBar = useStageTopBar("circuits");
  useEffect(() => syncBar(), [syncBar]);

  const practiceCount = useMemo(() => (forms || []).filter((f) => f.practice).length || 71, [forms]);
  const continueLesson = useMemo(() => {
    return LESSONS.find((l) => l.id === "charging-ringing") || LESSONS.find((l) => !(done || {})[l.id]) || LESSONS[0];
  }, [done]);

  const subjectCounts = useMemo(() => {
    const out = {};
    for (const [, name] of SUBJECT_NAMES) {
      out[name] = LESSONS.filter((l) => l.area === name).length;
    }
    return out;
  }, []);

  // Sync React ring state into the imperative SVG curve drawer
  useEffect(() => {
    ringStateRef.current = { ...ringQ, done: ringDone, t: ringDone ? 0 : 1 };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!ringDone || calm) {
      ringStateRef.current.t = 1;
      drawCurveRef.current();
      return undefined;
    }
    const t0 = performance.now();
    let raf = 0;
    const go = (now) => {
      ringStateRef.current.t = Math.min(1, (now - t0) / 1500);
      drawCurveRef.current();
      if (ringStateRef.current.t < 1) raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [ringQ, ringDone]);

  // Main continuous wire + live RLC circuit + interactive subject waveforms + studio mosaic
  useEffect(() => {
    const page = pageRef.current;
    const root = wireRef.current;
    const picEl = picRef.current;
    const ringEl = ringRef.current;
    const plotEl = plotRef.current;
    const subsEl = subsRef.current;
    const studiosEl = studiosRef.current;
    const endEl = endRef.current;
    if (!page || !root || !picEl || !ringEl || !plotEl || !subsEl || !studiosEl || !endEl) return undefined;

    const calmMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const calmRef = { current: calmMq.matches };
    const onCalm = () => {
      calmRef.current = calmMq.matches;
    };
    calmMq.addEventListener?.("change", onCalm);

    let R = 40;
    let L = 10;
    let C = 1;
    let up = 1;
    let x = 5;
    let dx = 0;
    let since = 0;
    let touched = false;
    let trail = [];

    const w0 = () => 1 / Math.sqrt(L * 1e-3 * C * 1e-6) / 2500;
    const edge = () => 2 * Math.sqrt((L * 1e-3) / (C * 1e-6));
    const hold = () => Math.max(5.4, 21.6 / w0());
    const advance = () => {
      const u = up ? VS : 0;
      const w = w0();
      dx += (u - x - 2 * (R / edge()) * dx) * w * STEP;
      x += dx * w * STEP;
      since += STEP;
      trail.push(x);
      if (trail.length > SPAN / STEP) trail.shift();
    };
    const flip = () => {
      up = up ? 0 : 1;
      since = 0;
    };
    const peak = () => {
      const z = R / edge();
      return z < 1 ? VS * (1 + Math.exp((-PI * z) / Math.sqrt(1 - z * z))) : VS;
    };
    const still = () => {
      trail = [];
      x = 0;
      dx = 0;
      up = 1;
      for (let i = 0; i < SPAN / STEP; i++) {
        if (i < 0.25 / STEP) trail.push(0);
        else advance();
      }
    };
    const seed = () => {
      up = 0;
      x = 5;
      dx = 0;
      for (let i = 0; i < SPAN / STEP; i++) {
        if (since > hold()) flip();
        advance();
      }
    };

    const setting = Object.fromEntries(Object.entries(SHAPE).map(([k, s]) => [k, s.at]));
    const redraw = {};
    const cleanups = [];

    const shapePts = (k, x0, w, y, a) => {
      const s = SHAPE[k];
      const q = setting[k];
      if (!s) return [[x0, y], [x0 + w, y]];
      const P = s.pts
        ? s.pts(q)
        : s.f
          ? Array.from({ length: 181 }, (_, i) => [i / 180, s.f(i / 180, q)])
          : [[0, 0], ...Array.from({ length: 161 }, (_, i) => s.xy(i / 160, q)), [1, 0]];
      return P.map(([u, v]) => [x0 + u * w, y - v * a]);
    };

    // Wire helper
    let beads = [];
    let lines = [];
    let gap = 70;
    const wireClear = () => {
      root.replaceChildren();
      beads = [];
      lines = [];
    };
    const wireLay = (pieces, small) => {
      gap = small ? 44 : 70;
      let gone = 0;
      const g = svgEl("g", {});
      root.prepend(g);
      for (const [d, c] of pieces) {
        lines.push(svgEl("path", { class: "w", stroke: c.line, d }, g));
        const b = svgEl("path", { class: "beads", stroke: c.bead, "stroke-dasharray": `0 ${gap}`, d }, g);
        beads.push([b, gone % gap]);
        gone += b.getTotalLength();
      }
    };
    const wireSet = (i, d) => {
      lines[i]?.setAttribute("d", d);
      beads[i]?.[0].setAttribute("d", d);
    };
    const wireRun = (px) => {
      for (const [b, off] of beads) b.setAttribute("stroke-dashoffset", (off - px).toFixed(1));
    };

    let W = 0;
    let H = 0;
    let liveFn = null;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      const p = page.getBoundingClientRect();
      return { l: r.left - p.left, t: r.top - p.top, r: r.right - p.left, b: r.bottom - p.top, w: r.width, h: r.height };
    };

    const updateSay = () => {
      if (!sayRef.current) return;
      const p = peak();
      sayRef.current.textContent = `${
        R < edge()
          ? p < 5.05
            ? `At ${R} Ω it only just swings past 5 V.`
            : `At ${R} Ω it swings up to ${p.toFixed(1)} V before it settles at 5.`
          : `At ${R} Ω it goes to 5 V and stays.`
      } ${touched ? `It rings below ${Math.round(edge())} Ω. Shown 2,500 times slower.` : "Drag the resistor, the coil or the capacitor."}`;
      liveFn?.();
    };

    const drawRingCurve = () => {
      const ask = ringStateRef.current;
      if (!ask || !W) return;
      root.querySelector("#cw-curve")?.remove();
      const g = svgEl("g", { id: "cw-curve" }, root);
      const pl = box(plotEl);
      const base = box(ringEl).b - 84;
      const sm = W <= 720;
      const x0 = pl.l;
      const x1 = W - (sm ? 14 : 25) - (sm ? 24 : 40);
      const h = (base - pl.t) / 1.95;
      const y5 = base - h;
      svgEl("path", { d: `M${x0} ${y5}H${x1}`, stroke: INK, "stroke-width": 4, "stroke-dasharray": "2 13", "stroke-linecap": "round", opacity: 0.6 }, g);
      for (const [t, y] of [["5 V", y5 - 12], ["0 V", base - 16]]) {
        svgEl("text", { x: x1, y, "text-anchor": "end", fill: INK }, g).textContent = t;
      }
      if (!ask.done) return;
      const z = ask.R / ask.edge;
      const f = (t) => {
        if (z < 1) {
          const w = Math.sqrt(1 - z * z);
          return 1 - Math.exp(-z * t) * (Math.cos(w * t) + (z / w) * S(w * t));
        }
        const s = Math.sqrt(z * z - 1);
        const a = z - s;
        const b = z + s;
        return 1 - (b * Math.exp(-a * t) - a * Math.exp(-b * t)) / (b - a);
      };
      svgEl(
        "path",
        {
          d: curveD((xx) => base - h * f(((xx - x0) / (x1 - x0)) * 30), x0, x0 + (x1 - 44 - x0) * Math.max(0.002, ask.t)),
          fill: "none",
          stroke: INK,
          "stroke-width": sm ? 7 : 11,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        },
        g,
      );
    };
    drawCurveRef.current = drawRingCurve;

    const build = () => {
      W = page.clientWidth;
      H = page.scrollHeight;
      if (W < 100) return;
      root.setAttribute("viewBox", `0 0 ${W} ${H}`);
      wireClear();

      const sm = W <= 720;
      const m = sm ? 14 : 25;
      const p = box(picEl);
      const k = sm ? 0.6 : 1;
      const rail = p.t + (sm ? 58 : 70);
      const blue = { line: "#fff", bead: SUN, bg: "#285fc5" };

      const X = (f) => m + (W - 2 * m) * f;
      const gx = sm ? 24 : 62;
      const bx = sm ? 58 : 132;
      const br = sm ? 20 : 34;
      const cA = [sm ? 98 : 226, rail - 26 * k];
      const cB = [cA[0], rail + 34 * k];
      const pv = [cA[0] + 62 * k, rail];

      const g = svgEl("g", {}, root);
      const ln = (d, o = {}) => svgEl("path", { class: "w", stroke: "#fff", d, ...o }, g);
      const gy = rail + 96 * k;
      ln(`M${bx - br} ${cA[1]}H${gx}V${gy}M${gx} ${cB[1]}H${cB[0]}M${bx + br} ${cA[1]}H${cA[0]}`);
      drawGround(g, gx, gy, k, "#fff");
      svgEl("circle", { cx: bx, cy: cA[1], r: br, fill: "#fff" }, g);
      svgEl("text", { x: bx, y: cA[1] + 6, "text-anchor": "middle", fill: "#1d47a3", style: sm ? "font-size:14px" : "" }, g).textContent = "5 V";

      const sw = svgEl("g", { class: "flip", role: "switch", tabindex: 0, "aria-label": "Switch the battery in or out" }, g);
      svgEl("rect", { class: "halo", x: cA[0] - 24, y: cA[1] - 22, width: pv[0] - cA[0] + 44, height: cB[1] - cA[1] + 44, rx: 14, fill: "transparent", stroke: "transparent", "stroke-width": 3 }, sw);
      for (const c of [cA, cB, pv]) svgEl("circle", { cx: c[0], cy: c[1], r: 9 * (sm ? 0.75 : 1), fill: "#fff" }, sw);
      const blade = svgEl("path", { class: "w", stroke: SUN, "stroke-width": sm ? 8 : 11 }, sw);
      const press = () => {
        touched = true;
        if (!calmRef.current) flip();
        updateSay();
      };
      sw.onclick = press;
      sw.onkeydown = (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          press();
        }
      };

      const r0 = X(sm ? 0.46 : W < 1180 ? 0.33 : 0.27);
      const r1 = X(sm ? 0.74 : 0.5);
      const amp = 27 * k;
      const zigPath = () => {
        const n = 9;
        let d = "";
        for (let i = 0; i <= n * 2; i++) {
          const u = i / (n * 2);
          const xx = r0 + (r1 - r0) * u;
          const yy = i === 0 || i === n * 2 ? rail : rail + (i % 2 ? -amp : amp);
          d += (i ? "L" : "M") + xx + " " + yy;
        }
        return d;
      };
      const rAt = (v) => r0 + ((r1 - r0) * (v - 10)) / 390;
      const over = rail - 64 * k;
      ln(zigPath(), { opacity: 0.4 });
      const clip = svgEl("clipPath", { id: "cw-used" }, g);
      const cr = svgEl("rect", { x: r0 - 10, y: rail - 80, height: 160 }, clip);
      ln(zigPath(), { "clip-path": "url(#cw-used)" });

      const tap = ln("");
      const coilW = ln("");
      const l0 = X(0.585);
      const lr = sm ? 9 : (X(0.74) - l0) / 10;
      const c0 = rail + 24;
      const nMax = sm ? 5 : Math.max(3, Math.min(9, Math.floor((W - 150 - 56 - l0) / lr / 2)));
      const lEnd = () => (sm ? [W - 62, c0 + L * lr] : [l0 + L * lr, rail]);
      const cx = W - (sm ? 62 : 150);
      const cw = sm ? 62 : 168;
      const plateR = cx + cw / 2;
      const plateL = () => plateR - cw * C;
      const top = p.t + (sm ? 228 : 158);
      const bot = p.b - (sm ? 26 : 34);
      const vMap = (q) => bot - 16 - ((q + 3.6) / 12.4) * (bot - top - 32);
      const right = W - m;

      const coilPath = () => {
        let d = sm ? `H${W - 62}V${c0}` : `H${l0}`;
        for (let i = 0; i < L / 2; i++) d += sm ? `a${lr * 1.25} ${lr} 0 0 0 0 ${2 * lr}` : `a${lr} ${lr * 1.25} 0 0 1 ${2 * lr} 0`;
        return d + (sm ? "" : `H${cx}`) + `V${top}`;
      };

      ln(`M${pv[0]} ${rail}H${r0}M${cx} ${bot}V${bot + 18}`);
      const plates = svgEl("path", { stroke: "#fff", "stroke-width": sm ? 9 : 14 }, g);
      svgEl("path", { d: `M0 ${vMap(0)}H${plateR}`, stroke: "#fff", "stroke-width": 3, opacity: 0.4 }, g);
      svgEl("path", { d: `M0 ${vMap(5)}H${plateR}`, stroke: "#fff", "stroke-width": 3, opacity: 0.4, "stroke-dasharray": "2 12", "stroke-linecap": "round" }, g);
      const flow = svgEl("path", { class: "beads", stroke: SUN, "stroke-dasharray": `0 ${sm ? 44 : 70}` }, g);
      const bar = svgEl("rect", { fill: SUN }, g);
      const trace = svgEl("path", { fill: "none", stroke: SUN, "stroke-width": sm ? 7 : 10, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
      const num = svgEl("text", { "text-anchor": "middle", style: `font-size:${sm ? 17 : 32}px;font-weight:700;letter-spacing:-.03em` }, g);
      const rt = svgEl("text", { "text-anchor": "middle", fill: "#fff" }, g);
      const lt = svgEl("text", { "text-anchor": "middle", fill: "#fff" }, g);
      const ct = svgEl("text", { "text-anchor": "middle", fill: "#fff" }, g);

      const change = (fn) => {
        const prevW = w0();
        fn();
        dx *= prevW / w0();
        touched = true;
        if (calmRef.current) still();
        else if (Math.abs(x - (up ? 5 : 0)) < 0.12 && since > 1) flip();
        updateSay();
      };
      const placeR = attachGrip(g, {
        label: "Resistor",
        min: 10,
        max: 400,
        step: 5,
        get: () => R,
        set: (q) => change(() => { R = q; }),
        toValue: (px) => 10 + ((px - r0) / (r1 - r0)) * 390,
        text: (q) => `${q} ohms`,
      });
      const placeL = attachGrip(g, {
        label: "Coil",
        min: 4,
        max: nMax * 2,
        step: 2,
        get: () => L,
        set: (q) => change(() => { L = q; }),
        toValue: (px, py) => (sm ? py - c0 : px - l0) / lr,
        text: (q) => `${q} millihenries`,
      });
      const cMin = sm ? 0.8 : 0.6;
      const placeC = attachGrip(g, {
        label: "Capacitor",
        min: cMin * 10,
        max: 16,
        step: 1,
        get: () => Math.round(C * 10),
        set: (q) => change(() => { C = q / 10; }),
        toValue: (px) => ((plateR - px) / cw) * 10,
        text: (q) => `${q / 10} microfarads`,
      });
      L = Math.min(L, nMax * 2);
      C = Math.max(C, cMin);
      g.append(rt);

      // Exit capacitor down right margin of yellow "Will it ring?" band
      const q = box(ringEl);
      const base = q.b - 84;
      const segs = [];
      const later = [];
      segs.push([`M${cx} ${bot + 18}Q${cx} ${bot + 30} ${cx + 12} ${bot + 30}H${right - 12}Q${right} ${bot + 30} ${right} ${bot + 42}V${q.t}`, blue]);
      const sun = { line: INK, bead: "#fff" };
      const white = { line: "#285fc5", bead: SUN };
      segs.push([`M${right} ${q.t}V${base - 14}Q${right} ${base} ${right - 14} ${base}H${m + 14}Q${m} ${base} ${m} ${base + 14}V${q.b}`, sun]);

      // Snake through all 12 uniform subject tiles
      const tiles = [...subsEl.children].map((el) => ({ el, k: el.dataset.subKey || "", ...box(el) }));
      const cols = Math.max(1, Math.round(W / tiles[0].w));
      const a = sm ? 24 : 42;
      segs.push([`M${m} ${q.b}V${tiles[0].t}`, white]);

      for (let row = 0; row < Math.ceil(tiles.length / cols); row++) {
        const back = row % 2 === 1;
        const line = tiles.slice(row * cols, row * cols + cols).sort((s, t) => (back ? t.l - s.l : s.l - t.l));
        const y = line[0].t + line[0].h * 0.67;
        line.forEach((t, i) => {
          const cs = getComputedStyle(t.el);
          const ink = {
            line: cs.getPropertyValue("--on").trim() || "#fff",
            bead: cs.getPropertyValue("--hi").trim() || SUN,
          };
          if (!t.k) Object.assign(ink, { line: "#fff", bead: SUN });
          const first = i === 0;
          const last = i === line.length - 1;
          const inX = back ? right : m;
          const outX = back ? m : right;
          const sx = first ? inX : back ? t.r : t.l;
          const ex = last ? outX : back ? t.l : t.r;
          const s0 = Math.min(sx, ex);
          const at = segs.length;
          const path = () => {
            const pts = shapePts(t.k, s0, Math.abs(ex - sx), y, a);
            if (back) pts.reverse();
            return (first ? `M${inX} ${t.t}V${y}` : `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`) +
              pts.map((pp) => `L${pp[0].toFixed(1)} ${pp[1].toFixed(1)}`).join("") +
              (last ? `V${t.b}` : "");
          };
          segs.push([path(), ink]);
          let needle = null;
          const nx = s0 + Math.abs(ex - sx) / 2;
          if (SHAPE[t.k]?.needle) {
            needle = svgEl("path", { class: "w", stroke: ink.bead }, g);
            svgEl("circle", { cx: nx, cy: y, r: 9, fill: ink.bead }, g);
          }
          if (t.k) {
            redraw[t.k] = () => {
              wireSet(at, path());
              needle?.setAttribute("d", `M${nx} ${y}l${SHAPE[t.k].needle(setting[t.k], a)}`);
            };
            later.push(redraw[t.k]);
          }
        });
      }

      // Past "Build something." down left margin into the Studio mosaic and ending in ground
      const st = box(studiosEl);
      const end = box(endEl);
      const lastX = Math.ceil(tiles.length / cols) % 2 ? right : m;
      const tb = tiles[tiles.length - 1].b;
      const y2 = st.t - 24;
      segs.push([
        lastX === m
          ? `M${m} ${tb}V${st.t}`
          : `M${right} ${tb}V${y2 - 14}Q${right} ${y2} ${right - 14} ${y2}H${m + 8}Q${m} ${y2} ${m} ${y2 + 14}V${st.t}`,
        white,
      ]);
      segs.push([`M${m} ${st.t}V${st.b}`, sm ? white : blue]);
      const gy2 = end.t + 74;
      segs.push([`M${m} ${end.t}V${gy2}`, white]);
      wireLay(segs, sm);
      later.forEach((fn) => fn());
      drawGround(root, m, gy2, sm ? 0.5 : 0.82, "#285fc5");

      liveFn = () => {
        cr.setAttribute("width", String(Math.max(0, rAt(R) - r0 + 10)));
        tap.setAttribute("d", `M${rAt(R)} ${rail}V${over}H${r1}V${rail}`);
        placeR(rAt(R), rail);
        const cl = plateL();
        const le = lEnd();
        const midC = (cl + plateR) / 2;
        coilW.setAttribute("d", `M${r1} ${rail}${coilPath()}`);
        placeL(...le);
        placeC(cl, top);
        plates.setAttribute("d", `M${cl} ${top}H${plateR}M${cl} ${bot}H${plateR}`);
        lt.textContent = `${L} mH`;
        lt.setAttribute("x", String(sm ? le[0] - 58 : le[0]));
        lt.setAttribute("y", String(sm ? le[1] + 6 : rail + 58));
        ct.textContent = `${C.toFixed(1)} µF`;
        ct.setAttribute("x", String(sm ? cl - 58 : cl - 64));
        ct.setAttribute("y", String(top + 6));
        flow.setAttribute("d", `M${rAt(R)} ${rail}V${over}H${r1}V${rail}${coilPath()}`);
        flow.setAttribute("stroke-dashoffset", (-x * C * (sm ? 14 : 22)).toFixed(1));
        rt.textContent = `${R} Ω`;
        rt.setAttribute("x", String(rAt(R)));
        rt.setAttribute("y", String(rail + (sm ? 50 : 58)));
        blade.setAttribute("d", `M${pv[0]} ${pv[1]}L${up ? cA[0] : cB[0]} ${up ? cA[1] : cB[1]}`);
        sw.setAttribute("aria-checked", String(!!up));
        const n = trail.length;
        const x1 = cl + 8;
        const sc = x1 / (SPAN / STEP);
        let d = "";
        for (let i = 0; i < n; i += 3) d += `${d ? "L" : "M"}${(x1 - (n - 1 - i) * sc).toFixed(1)} ${vMap(trail[i]).toFixed(1)}`;
        trace.setAttribute("d", `${d}L${x1} ${vMap(x).toFixed(1)}`);
        bar.setAttribute("x", String(x1));
        bar.setAttribute("width", String(Math.max(0, plateR - cl - 16)));
        num.setAttribute("x", String(midC));
        bar.setAttribute("y", String(Math.min(vMap(x), vMap(0))));
        bar.setAttribute("height", String(Math.max(2, Math.abs(vMap(x) - vMap(0)))));
        num.textContent = `${(Math.abs(x) < 0.05 ? 0 : x).toFixed(1)} V`;
        const inBar = x > 2.6;
        num.setAttribute("y", String(inBar ? vMap(x / 2) + 10 : vMap(sm ? 1.6 : 1.3)));
        num.setAttribute("fill", inBar ? INK : "#fff");
        wireRun(x * C * (sm ? 14 : 22));
      };
      liveFn();
      drawRingCurve();
    };

    // Playable subject tiles
    [...subsEl.children].forEach((el) => {
      const k = el.dataset.subKey;
      const note = el.querySelector("span");
      if (!k || !SHAPE[k] || !note) return;
      const baseText = note.textContent;
      cleanups.push(
        attachPlayable(el, SHAPE[k].at, calmRef, (v, on) => {
          setting[k] = v ?? SHAPE[k].at;
          note.textContent = on || v != null ? SHAPE[k].say(setting[k]) : baseText;
          redraw[k]?.();
        }),
      );
    });

    // Studio mosaic live SVG drawings
    const pen = (p, c = "#fff", w = 8) => svgEl("path", { fill: "none", stroke: c, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" }, p);
    const stateIdx = (k) => Math.min(5, Math.floor(k * 6));
    const wavesN = (k) => 1 + Math.round(k * 9);
    const SAY = {
      circuits: (k) => `${(k * 5).toFixed(1)} V`,
      control: (k) => `Damping ${damp(k).toFixed(2)}`,
      digital: (k) => `State ${stateIdx(k) + 1} of 6`,
      signals: (k) => (wavesN(k) === 1 ? "1 sine wave" : `${wavesN(k)} sine waves`),
    };
    const held = {};
    const studioSpecs = [
      [
        "circuits",
        "60 40 420 420",
        "xMidYMid meet",
        (s) => {
          pen(s).setAttribute("d", "M110 210V90H190l10-24 20 48 20-48 20 48 20-48 20 48 10-24H410V240M360 240H460M360 280H460M410 280V440H110V310");
          svgEl("circle", { cx: 110, cy: 260, r: 50, fill: "none", stroke: "#fff", "stroke-width": 8 }, s);
          svgEl("text", { x: 110, y: 276, "text-anchor": "middle", fill: "#fff", style: "font:700 46px var(--cw-font)" }, s).textContent = "V";
          const d = pen(s, SUN, 15);
          d.setAttribute("stroke-dasharray", "0 40");
          d.setAttribute("d", "M110 210V90H190M330 90H410V236M410 284V440H110V310");
          return (t, k) => {
            const u = t % 6;
            const q = k ?? (u < 3 ? 1 - Math.exp(-u * 1.8) : Math.exp(-(u - 3) * 1.8));
            d.setAttribute("stroke-dashoffset", String(-200 * q));
          };
        },
      ],
      [
        "control",
        "0 0 900 290",
        "none",
        (s) => {
          const p = pen(s);
          svgEl("path", { d: "M0 130H900", stroke: "#fff", "stroke-width": 4, "stroke-dasharray": "2 14", "stroke-linecap": "round", opacity: 0.5 }, s);
          return (t, k) => {
            const z = k == null ? 0.12 + 0.55 * (0.5 - 0.5 * Math.cos(t * 0.8)) : damp(k);
            const w = Math.sqrt(1 - z * z);
            p.setAttribute(
              "d",
              curveD(
                (xx) => {
                  const q = ((xx - 300) / 600) * 20;
                  return q < 0 ? 250 : 250 - 120 * (1 - Math.exp(-z * q) * (Math.cos(w * q) + (z / w) * S(w * q)));
                },
                0,
                900,
                300,
              ),
            );
          };
        },
      ],
      [
        "digital",
        "0 -58 450 310",
        "xMidYMid meet",
        (s) => {
          pen(s).setAttribute("d", "M104 90H156M224 90H276M344 90C420 90 420 200 344 200M276 200H224M156 200H104M70 166V124");
          const c = [[70, 90], [190, 90], [310, 90], [310, 200], [190, 200], [70, 200]].map((pt) =>
            svgEl("circle", { cx: pt[0], cy: pt[1], r: 34, stroke: "#fff", "stroke-width": 8 }, s),
          );
          return (t, k) => c.forEach((e, i) => e.setAttribute("fill", i === (k == null ? Math.floor(t * 1.3) % 6 : stateIdx(k)) ? "#ffe08a" : "#17706f"));
        },
      ],
      [
        "signals",
        "0 -62 450 300",
        "xMidYMid slice",
        (s) => {
          const b = pen(s, INK, 4);
          const p = pen(s, "#fff", 9);
          b.setAttribute("opacity", 0.45);
          b.setAttribute("d", "M0 70H112V210H225V70H337V210H450");
          return (t, k) => {
            const n = k == null ? 1 + (Math.floor(t / 1.3) % 6) : wavesN(k);
            p.setAttribute(
              "d",
              curveD(
                (xx) => {
                  let y = 0;
                  for (let j = 0; j < n; j++) y += S(((2 * j + 1) * 4 * PI * xx) / 450) / (2 * j + 1);
                  return 140 - ((70 * 4) / PI) * y;
                },
                0,
                450,
                320,
              ),
            );
          };
        },
      ],
    ];
    const studioUpdaters = studioSpecs.map(([k, vb, par, fn], idx) => {
      const tile = studiosEl.children[idx];
      if (!tile) return () => {};
      tile.querySelector("svg")?.remove();
      const s = svgEl("svg", { viewBox: vb, "aria-hidden": "true", preserveAspectRatio: par }, tile);
      const u = fn(s);
      const note = tile.querySelector("small");
      let now = 2.2;
      u(now, null);
      cleanups.push(
        attachPlayable(tile, 0.5, calmRef, (v, on) => {
          held[k] = on ? v : null;
          if (note) note.textContent = on ? SAY[k](v) : "";
          u(now, held[k]);
        }),
      );
      return (t) => {
        now = t;
        u(t, held[k]);
      };
    });

    if (calmRef.current) still();
    else seed();
    build();
    updateSay();

    const ro = new ResizeObserver(() => {
      if (page.clientWidth !== W || Math.abs(page.scrollHeight - H) > 1) build();
    });
    ro.observe(page);
    document.fonts?.ready?.then(build);

    let last = performance.now();
    let owed = 0;
    let studioT = 2.2;
    let studioSeen = true;
    const io = new IntersectionObserver(([entry]) => {
      studioSeen = entry.isIntersecting;
    });
    io.observe(studiosEl);

    let raf = 0;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!calmRef.current && !document.hidden) {
        owed += dt;
        let moved = false;
        while (owed > STEP) {
          if (since > hold()) flip();
          advance();
          owed -= STEP;
          moved = true;
        }
        if (moved) liveFn?.();
        if (studioSeen) {
          studioT += dt;
          studioUpdaters.forEach((fn) => fn(studioT));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      calmMq.removeEventListener?.("change", onCalm);
      cleanups.forEach((fn) => fn());
    };
  }, []);

  const answerRing = (said) => {
    setRingOk(said === ringQ.rings);
    setRingDone(true);
  };
  const nextRing = () => {
    setRingDone(false);
    setRingQ(makeRingQuestion(false));
  };

  const openSubject = (key, name) => {
    const first = LESSONS.find((l) => l.area === name);
    if (first) onNavigate?.({ view: "learn", tab: "explore", focus: first.id });
    else onNavigate?.({ view: "learn", tab: "explore" });
  };

  return (
    <main className="cw-home" ref={pageRef}>
      <section className="cw-hero" data-subject="circuits">
        <div className="cw-pic" ref={picRef} />
        <div className="cw-tell cw-in">
          <h1 className="cw-hero-title">Electrical engineering you can touch.</h1>
          <p className="cw-say" ref={sayRef} aria-live="polite">
            At 40 Ω it swings up to 7.6 V before it settles at 5. Drag the resistor, the coil or the capacitor.
          </p>
          <div className="cw-go">
            <button
              type="button"
              className="cw-btn white"
              onClick={() => onNavigate?.({ view: "learn", tab: "explore", focus: continueLesson?.id })}
            >
              Continue: {continueLesson?.title || "Charging and ringing"}
            </button>
            <button
              type="button"
              className="cw-btn sun"
              onClick={() => ringRef.current?.scrollIntoView({ behavior: "smooth" })}
            >
              Practise
            </button>
            <button
              type="button"
              className="cw-btn deep"
              onClick={() => onNavigate?.({ view: "solve" })}
            >
              Your own numbers
            </button>
          </div>
        </div>
      </section>

      <section className="cw-ring" id="cw-ring" ref={ringRef} data-subject="power">
        <div className="cw-in">
          <h2>Will it ring?</h2>
          <div>
            <div className="cw-vals">
              <div><b>{ringQ.R} Ω</b><span>resistor</span></div>
              <div><b>{fmtUnit(ringQ.L, "H")}</b><span>coil</span></div>
              <div><b>{fmtUnit(ringQ.C, "F")}</b><span>capacitor</span></div>
            </div>
            <div className="cw-ring-acts">
              {!ringDone ? (
                <>
                  <button type="button" className="cw-btn big" onClick={() => answerRing(true)}>It rings</button>
                  <button type="button" className="cw-btn big" onClick={() => answerRing(false)}>It just settles</button>
                </>
              ) : (
                <button type="button" className="cw-btn big" onClick={nextRing}>Another one</button>
              )}
            </div>
            <p className="cw-ans" aria-live="polite">
              {ringDone
                ? `${ringOk ? "Yes." : "Not this time."} The line is at 2√(L/C) = ${Math.round(ringQ.edge).toLocaleString("en")} Ω. ${ringQ.R.toLocaleString("en")} Ω is ${ringQ.rings ? "below it, so it rings" : "above it, so it just settles"}.`
                : "Same circuit, new numbers. Your answer draws the curve."}
            </p>
          </div>
          <div className="cw-plot" ref={plotRef} />
        </div>
        <div className="cw-under" />
      </section>

      <section className="cw-head cw-in">
        <h2>Pick a subject.</h2>
      </section>
      <nav className="cw-subs" ref={subsRef} aria-label="Subjects">
        {SUBJECT_NAMES.map(([key, name]) => {
          const c = subjectCounts[name] || 0;
          return (
            <button
              key={key}
              type="button"
              className="cw-sub"
              data-subject={key}
              data-sub-key={key}
              onClick={() => openSubject(key, name)}
            >
              <b>{name}</b>
              <span>{c} {c === 1 ? "lesson" : "lessons"}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="cw-sub all"
          onClick={() => onNavigate?.({ view: "learn", tab: "explore" })}
        >
          <b>All {LESSONS.length} lessons</b>
          <span>One after another</span>
        </button>
      </nav>

      <section className="cw-head cw-in">
        <h2>Build something.</h2>
      </section>
      <nav className="cw-studios" ref={studiosRef} aria-label="Studios">
        <button type="button" className="cw-studio-tile" data-subject="circuits" onClick={() => onNavigate?.({ view: "studio", tab: "circuits" })}>
          <b>Circuit</b><small />
        </button>
        <button type="button" className="cw-studio-tile" data-subject="control" onClick={() => onNavigate?.({ view: "studio", tab: "control" })}>
          <b>Control</b><small />
        </button>
        <button type="button" className="cw-studio-tile" data-subject="electronics" onClick={() => onNavigate?.({ view: "studio", tab: "digital" })}>
          <b>Digital</b><small />
        </button>
        <button type="button" className="cw-studio-tile" data-subject="signals" onClick={() => onNavigate?.({ view: "studio", tab: "signals" })}>
          <b>Signals</b><small />
        </button>
      </nav>

      <footer className="cw-end" ref={endRef}>
        <div className="cw-in">
          <p>One wire, from the battery to ground.</p>
          <button type="button" className="cw-link" onClick={() => onNavigate?.({ view: "learn", tab: "revision" })}>
            The map
          </button>
          <button type="button" className="cw-link" onClick={() => onNavigate?.({ view: "solve", focus: "practice" })}>
            All {practiceCount} kinds of question
          </button>
          <button type="button" className="cw-link cw-setup-link" onClick={() => onNavigate?.({ view: "settings" })}>
            Setup &amp; engine check
          </button>
        </div>
      </footer>

      <svg id="cw-wire" ref={wireRef} aria-label="A battery, a switch, a resistor you can drag, a coil and a capacitor" role="group" />
    </main>
  );
}
