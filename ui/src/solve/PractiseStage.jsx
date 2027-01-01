import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForms } from "./useForms.js";
import { useAgain } from "./again.js";
import "./practise-bc.css";

/* Faithful React port of design-system/references/pages/practise/c.html.
   Full-bleed blue header + 4-column animated canvas mosaic (slip, surge, boost_ccm, eigen),
   full-screen interactive question mode with side-by-side wrong-answer split canvas,
   and Every question list wired to all real ARC practice kinds. */

const TAU = Math.PI * 2;
const SLOW = 40;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const near = (a, b, t) => Math.abs(a - b) <= t * Math.abs(b) + 1e-15;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 3) => String(+v.toPrecision(d)).replace("-", "\u2212");
const fracHtml = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
const rootHtml = (a) => `<span class="rt">√<span>${a}</span></span>`;

const PRE = { p: 1e-12, n: 1e-9, u: 1e-6, "µ": 1e-6, "μ": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
const PLAIN = ["rpm", "%", ""];

function fmtVal(v, unit = "", sig = 3) {
  const sign = v < 0 ? "\u2212" : "";
  let a = Math.abs(v);
  let p = "";
  if (!PLAIN.includes(unit) && a > 0) {
    for (const [q, m] of [["G", 1e9], ["M", 1e6], ["k", 1e3], ["", 1], ["m", 1e-3], ["µ", 1e-6], ["n", 1e-9], ["p", 1e-12]]) {
      if (a >= m * 0.9995 || q === "p") {
        a /= m;
        p = q;
        break;
      }
    }
  }
  const n = PLAIN.includes(unit) ? Math.max(sig, 4) : sig;
  const t = a >= 10 ** n ? String(Math.round(a)) : String(+a.toPrecision(n));
  return sign + t + (unit === "%" ? "%" : unit || p ? `\u00a0${p}${unit}` : "");
}

function parseAns(raw, unit = "", boxPre = "") {
  let s = String(raw).trim().replace(/[−–]/g, "-").replace(/\s+/g, "").replace(/ohms?/i, "Ω");
  if (!s) return { err: "Type a number first." };
  s = /^[+-]?\d{1,3}(,\d{3})+(?!\d)/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  const between = s.match(/^([+-]?\d+)([pnuµμmkKMGR])(\d+)(.*)$/);
  if (between) s = between[1] + "." + between[3] + (between[2] === "R" ? "" : between[2]) + between[4];
  const m = s.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(.*)$/);
  if (!m) return { err: "That is not a number yet. Try 4.7k or 0.25." };
  const n = parseFloat(m[1]);
  const tail = m[2];
  const same = (a) => a.toLowerCase() === unit.toLowerCase();
  if (tail === "") return { v: n * (PRE[boxPre] || 1) };
  if (same(tail) || (unit === "Ω" && tail === "R") || (unit === "rpm" && /^r\/min$/i.test(tail))) return { v: n };
  if (PRE[tail[0]] && (tail.length === 1 || same(tail.slice(1)))) return { v: n * PRE[tail[0]] };
  return { err: unit ? `This one is in ${boxPre}${unit}.` : "This one is a plain number." };
}

const LAM = [];
for (let a = 0; a <= 5; a++) {
  for (let d = 0; d <= 5; d++) {
    for (let b = 1; b <= 3; b++) {
      for (let c = 1; c <= 3; c++) {
        const s = Math.sqrt((a - d) ** 2 + 4 * b * c);
        const hi = (a + d + s) / 2;
        const lo = (a + d - s) / 2;
        if (Number.isInteger(hi) && Number.isInteger(s) && hi >= 3 && hi <= 7 && Math.abs(lo) < hi) {
          LAM.push({ a, b, c, d });
        }
      }
    }
  }
}

const QUESTIONS = {
  slip: {
    label: "Induction motor speed",
    hook: "How fast does it turn?",
    area: "machines",
    unit: "rpm",
    tol: 0.003,
    apart: 0.012,
    tip: "Be exact here: slip is small.",
    nudge: "Find the speed of the field, then take the slip off.",
    gen: () => ({ P: pick([2, 4, 6, 8]), f: pick([50, 60]), s: pick([2, 3, 4, 5, 6]) }),
    ans: (g) => ((120 * g.f) / g.P) * (1 - g.s / 100),
    slips: (g) => {
      const n = (120 * g.f) / g.P;
      const s = g.s / 100;
      return [
        [n, "That is the speed of the field. The rotor has to fall behind it, or nothing pulls it."],
        [n * s, "That is how far it falls behind. Take it off the field's speed."],
        [n * (1 + s), "You added the slip. The rotor is slower than the field, not faster."],
      ];
    },
    steps: (g) => {
      const n = (120 * g.f) / g.P;
      return [
        ["First, how fast the field goes round.", `${fracHtml("120 f", "P")} = ${fracHtml(`120 × ${g.f}`, g.P)} = ${n} rpm`],
        ["The slip is how far the rotor falls behind.", `${g.s}% of ${n} = ${num((n * g.s) / 100, 4)} rpm`],
        ["Take it off.", `${n} − ${num((n * g.s) / 100, 4)} = <b>${num(n * (1 - g.s / 100), 5)} rpm</b>`],
      ];
    },
    mean: (g, v) => {
      const n = (120 * g.f) / g.P;
      const d = n - v;
      return Math.abs(d) < 0.5
        ? "Yours keeps up with the field. A rotor that keeps up feels no pull."
        : d < 0
          ? "Yours runs ahead of the field. Then it would be a generator."
          : v <= 0
            ? "Yours stands still or goes backwards."
            : `Yours falls ${num(d, 3)} turns behind each minute. That is a slip of ${num((100 * d) / n, 2)}%.`;
    },
  },
  surge: {
    label: "A surge meets a new line",
    hook: "How much gets through?",
    area: "power",
    unit: "V",
    pre: "k",
    drag: "Drag the level, or type.",
    nudge: "What goes on is 2 Z₂ over Z₁ + Z₂ of the surge.",
    gen: () => {
      const L = pick([300, 350, 400, 450, 500]);
      const C = pick([40, 50, 60, 75]);
      const up = Math.random() < 0.4;
      return { V: pick([100, 150, 200, 300, 500]) * 1e3, a: up ? C : L, b: up ? L : C };
    },
    ans: (g) => (2 * g.b * g.V) / (g.a + g.b),
    slips: (g) => {
      const s = g.a + g.b;
      const r = (g.V * (g.b - g.a)) / s;
      return [
        [r, "That is what bounces back. Add it to the surge to get what goes on."],
        [(g.V * g.b) / s, "The 2 is missing. The wave that bounces back adds its part too."],
      ];
    },
    steps: (g) => {
      const k = (2 * g.b) / (g.a + g.b);
      return [
        ["At the joint the voltage and current must match on both sides.", fracHtml("2 Z₂", "Z₁ + Z₂")],
        ["Z₂ is what the surge goes into.", `${fracHtml(`2 × ${g.b}`, `${g.a} + ${g.b}`)} = ${num(k)}`],
        ["Take that share of the surge.", `${g.V / 1e3} kV × ${num(k)} = <b>${fmtVal(k * g.V, "V")}</b>`],
      ];
    },
    mean: (g, v) => {
      if (v > 2 * g.V * 1.001) return "Yours is more than double. Even an open end only doubles a surge.";
      if (v < 0) return "Yours has turned negative. What goes on keeps its sign.";
      const i = (2 * g.V - v) / g.a;
      const o = v / g.b;
      return `With yours, ${fmtVal(i, "A")} reaches the joint and ${fmtVal(o, "A")} leaves it. They have to match.`;
    },
  },
  boost_ccm: {
    label: "Boost converter",
    hook: "How high does it lift?",
    area: "pe",
    unit: "V",
    drag: "Drag the lower block, or type.",
    nudge: "The two blocks must have the same area.",
    gen: () => ({ V: pick([5, 9, 12, 15, 24, 48]), D: pick([0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.75]) }),
    ans: (g) => g.V / (1 - g.D),
    slips: (g) => [
      [g.V * g.D, "That is a buck converter, which steps down. A boost steps up."],
      [g.V * (1 - g.D), "Divide by 1 − D. Multiplying brings the voltage down."],
    ],
    steps: (g) => [
      ["Switch on: the coil sees the input. That is the upper block.", `${g.V} V × ${num(g.D)} = ${num(g.V * g.D)}`],
      ["Switch off: the two blocks must cancel over a cycle.", `(V<sub>out</sub> − ${g.V}) × ${num(1 - g.D)} = ${num(g.V * g.D)}`],
      ["Solve for the output.", `V<sub>out</sub> = ${fracHtml(`${g.V} V`, `1 − ${num(g.D)}`)} = <b>${fmtVal(g.V / (1 - g.D), "V")}</b>`],
    ],
    mean: (g, v) => {
      const u = g.V * g.D;
      const d = (v - g.V) * (1 - g.D);
      return v <= g.V * 1.0001
        ? "At or below the input, nothing pulls the coil current back down."
        : `Your blocks are ${num(u)} up and ${num(d)} down. The coil current would ${d > u ? "sink" : "climb"} each cycle.`;
    },
  },
  eigen: {
    label: "Largest eigenvalue",
    hook: "How far does it stretch?",
    area: "maths",
    unit: "",
    tail: "times",
    tip: "Turn the arrow until both point the same way.",
    nudge: "Solve λ² − (a + d) λ + (ad − bc) = 0 and take the larger one.",
    gen: () => pick(LAM),
    ans: (g) => (g.a + g.d + Math.sqrt((g.a - g.d) ** 2 + 4 * g.b * g.c)) / 2,
    slips: (g) => {
      const s = Math.sqrt((g.a - g.d) ** 2 + 4 * g.b * g.c);
      const t = g.a + g.d;
      return [
        [(t - s) / 2, "That is the smaller eigenvalue."],
        [t, "That is the sum of both eigenvalues."],
      ];
    },
    steps: (g) => {
      const t = g.a + g.d;
      const D = g.a * g.d - g.b * g.c;
      const s = Math.sqrt(t * t - 4 * D);
      const sg = (v) => (v < 0 ? ` − ${-v}` : v > 0 ? ` + ${v}` : "");
      return [
        ["The arrow keeps its line when this is zero.", `(${g.a} − λ)(${g.d} − λ) − ${g.b} × ${g.c} = 0`],
        ["Multiply it out.", `λ² − ${t}λ${sg(D)} = 0`],
        ["Keep the larger root.", `λ = ${fracHtml(`${t} + ${rootHtml(num(t * t - 4 * D, 4))}`, "2")} = <b>${num((t + s) / 2)}</b>`],
      ];
    },
    mean: (g, v) => {
      const a = QUESTIONS.eigen.ans(g);
      return v < 0
        ? "A negative one would flip the arrow round."
        : `Along this line yours stops ${v > a ? "outside" : "inside"} the ellipse.`;
    },
  },
};

const ORDER = ["slip", "surge", "boost_ccm", "eigen"];
const POST = {
  slip: { P: 2, f: 50, s: 5 },
  surge: { V: 2e5, a: 60, b: 400 },
  boost_ccm: { V: 12, D: 0.5 },
  eigen: { a: 2, b: 1, c: 1, d: 2 },
};
const THEMES = {
  machines: { bg: "#2f7340", deep: "#235a31", pale: "#cfe8c9", fg: "#ffffff", ink: "#1b2430", bg2: "" },
  power: { bg: "#e3a822", deep: "#cf9410", pale: "#fdeebd", fg: "#1b2430", ink: "#1b2430", bg2: "" },
  pe: { bg: "#a4522a", deep: "#843f1e", pale: "#ffd9bd", fg: "#ffffff", ink: "#4a1f0a", bg2: "" },
  maths: { bg: "#6353a3", deep: "#4d4087", pale: "#ddd5ff", fg: "#ffffff", ink: "#1b2430", bg2: "#5a4a98" },
};
const AREA_COLOR = {
  Circuits: "#285fc5",
  Electronics: "#17706f",
  Signals: "#dc6d34",
  Control: "#b93832",
  Machines: "#2f7340",
  "Power systems": "#d39c1c",
  "Power electronics": "#8a5a3c",
  Measurements: "#59697c",
  Maths: "#6c5ba8",
  Communication: "#a13c66",
  "Machine learning": "#56671f",
};

const txt = (c, s, x, y, size, col, al = "center", wt = 700) => {
  c.font = `${wt} ${size}px Geist, sans-serif`;
  c.textAlign = al;
  c.fillStyle = col;
  c.fillText(s, x, y);
};
const arrow = (c, x1, y1, x2, y2, wd, col) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const L = Math.hypot(x2 - x1, y2 - y1);
  const h = Math.min(wd * 2.6, L * 0.6);
  c.strokeStyle = c.fillStyle = col;
  c.lineWidth = wd;
  c.lineCap = "butt";
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2 - Math.cos(a) * h * 0.8, y2 - Math.sin(a) * h * 0.8);
  c.stroke();
  c.beginPath();
  c.moveTo(x2, y2);
  c.lineTo(x2 - h * Math.cos(a - 0.48), y2 - h * Math.sin(a - 0.48));
  c.lineTo(x2 - h * Math.cos(a + 0.48), y2 - h * Math.sin(a + 0.48));
  c.fill();
};

const PIC = {
  slip: {
    round: true,
    note: `Shown ${SLOW} times slower. The ring is the field.`,
    draw(c, w, h, t, g, v, o) {
      const R = Math.min(w, h) / 2 - (o.poster ? 24 : 18);
      const n = (120 * g.f) / g.P;
      const th = (TAU * n * t) / 60 / SLOW - Math.PI / 2;
      const tr = v === null ? -Math.PI / 2 : (TAU * clamp(v, -4 * n, 4 * n) * t) / 60 / SLOW - Math.PI / 2;
      const k = o.k;
      c.save();
      c.translate(w / 2, h / 2);
      for (let i = 0; i < g.P; i++) {
        c.beginPath();
        c.arc(0, 0, R, th + ((i - 0.5) * TAU) / g.P, th + ((i + 0.5) * TAU) / g.P);
        c.arc(0, 0, R * 0.8, th + ((i + 0.5) * TAU) / g.P, th + ((i - 0.5) * TAU) / g.P, true);
        c.closePath();
        c.fillStyle = i % 2 ? k.deep : k.pale;
        c.fill();
      }
      if (g.P === 2 || !o.poster) {
        c.save();
        c.rotate(th);
        c.fillStyle = k.ink;
        c.beginPath();
        c.moveTo(R * 0.8, 0);
        c.lineTo(R * 0.92, -R * 0.055);
        c.lineTo(R * 0.92, R * 0.055);
        c.fill();
        c.restore();
      }
      const r = R * 0.74;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fillStyle = "#fff";
      c.fill();
      if (v !== null) {
        let lag = (th - tr) % TAU;
        if (lag < 0) lag += TAU;
        if (v > n * 1.0005) lag -= TAU;
        if (Math.abs(lag) > 0.004 && Math.abs(lag) < TAU - 0.004) {
          c.beginPath();
          c.moveTo(0, 0);
          c.arc(0, 0, r, tr, tr + lag, lag < 0);
          c.closePath();
          c.fillStyle = k.pale;
          c.fill();
        }
      }
      if (v === null) txt(c, "?", 0, r * 0.62, r * 0.42, k.ink);
      c.rotate(tr);
      for (let i = 0; i < 12; i++) {
        c.rotate(TAU / 12);
        c.beginPath();
        c.arc(r * 0.88, 0, r * 0.055, 0, TAU);
        c.fillStyle = k.deep;
        c.fill();
      }
      c.lineWidth = r * 0.12;
      c.strokeStyle = k.ink;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(r * 0.7, 0);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r * 0.14, 0, TAU);
      c.fillStyle = k.ink;
      c.fill();
      c.restore();
    },
  },
  surge: {
    note: "",
    geo(w, h, g, tight) {
      return { y0: h * 0.74, s: (h * 0.6) / (tight ? Math.max(g.V, QUESTIONS.surge.ans(g)) * 1.12 : 2.15 * g.V), x: w / 2 };
    },
    draw(c, w, h, t, g, v, o) {
      const k = o.k;
      const { y0, s, x } = this.geo(w, h, g, o.split || o.done || o.poster);
      const T = 6.2;
      const p = o.still && !o.poster ? 3.6 : t % T;
      const sp = w / 2 / 1.6;
      const vz = (z) => (z > 200 ? 1 : 0.55);
      const f1 = Math.min(p * sp * vz(g.a) * (vz(g.a) < 1 ? 1.8 : 1), x);
      const hit = p - x / (sp * vz(g.a) * (vz(g.a) < 1 ? 1.8 : 1));
      const Y = (u) => y0 - clamp(u * s, -h * 0.2, h * 0.64);
      const wire = (x1, x2, z) => {
        c.fillStyle = k.ink;
        if (z > 200) {
          c.fillRect(x1, y0, x2 - x1, 5);
          const m = Math.max(1, Math.round((x2 - x1) / 150));
          for (let i = 0; i < m; i++) {
            const q = x1 + ((i + 0.5) * (x2 - x1)) / m;
            c.lineWidth = 4;
            c.strokeStyle = k.ink;
            c.beginPath();
            c.moveTo(q - 13, h * 0.93);
            c.lineTo(q, y0 + 5);
            c.lineTo(q + 13, h * 0.93);
            c.moveTo(q - 7, y0 + (h * 0.93 - y0) * 0.55);
            c.lineTo(q + 7, y0 + (h * 0.93 - y0) * 0.55);
            c.stroke();
          }
        } else {
          const ch = Math.max(16, h * 0.05);
          c.fillRect(x1, y0, x2 - x1, ch);
          c.fillStyle = k.bg;
          c.fillRect(x1, y0 + ch / 2 - 1.5, x2 - x1, 3);
        }
      };
      c.fillStyle = "#fff";
      c.fillRect(0, Y(g.V), f1, y0 - Y(g.V));
      if (hit > 0 && v !== null) {
        const back = x - Math.min(x, hit * sp * vz(g.a));
        const fwd = x + Math.min(w - x, hit * sp * vz(g.b));
        c.fillStyle = k.bg;
        c.fillRect(back, 0, x - back, y0);
        c.fillStyle = "#fff";
        c.fillRect(back, Math.min(Y(v), y0), x - back, Math.abs(y0 - Y(v)));
        c.fillStyle = k.ink;
        c.fillRect(x, Math.min(Y(v), y0), fwd - x, Math.abs(y0 - Y(v)));
      }
      wire(0, x, g.a);
      wire(x, w, g.b);
      if (o.poster) return;
      const fs = w < 420 ? 15 : 18;
      c.setLineDash([8, 7]);
      c.lineWidth = 2.5;
      c.strokeStyle = k.ink;
      c.beginPath();
      c.moveTo(0, Y(g.V));
      c.lineTo(w, Y(g.V));
      c.stroke();
      c.setLineDash([]);
      txt(c, `the surge, ${g.V / 1e3} kV`, 14, Y(g.V) - 9, fs - 2, k.ink, "left", 600);
      if (v === null) {
        txt(c, "?", x + (w - x) / 2, y0 - 24, Math.min(110, h * 0.2), k.ink);
      } else {
        c.fillStyle = k.ink;
        c.fillRect(x, Y(v) - 2, w - x, 4);
      }
    },
    drag(w, h, g, px, py) {
      const { y0, s } = this.geo(w, h, g);
      return +clamp((y0 - py) / s, 0, 2.15 * g.V).toPrecision(3);
    },
  },
  boost_ccm: {
    N: 3,
    note: "",
    geo(w, h, g) {
      const a = g.V / (1 - g.D);
      return { y0: h * 0.4, s: Math.min((h * 0.3) / g.V, (h * 0.31) / (a - g.V)), m: w < 420 ? 16 : 34 };
    },
    draw(c, w, h, t, g, v, o) {
      const k = o.k;
      const { y0, s, m } = this.geo(w, h, g);
      const cw = (w - 2 * m) / this.N;
      const X = (u) => m + u * cw;
      const up = g.V * s;
      const lim = h * 0.36;
      const dn = v === null ? null : clamp((v - g.V) * s, -lim, lim);
      for (let i = 0; i < this.N; i++) {
        c.fillStyle = k.pale;
        c.fillRect(X(i), y0 - up, g.D * cw - 2, up);
        if (dn !== null) {
          c.fillStyle = k.ink;
          c.fillRect(X(i + g.D), Math.min(y0, y0 + dn), (1 - g.D) * cw - 2, Math.abs(dn));
        } else if (!o.poster) {
          c.setLineDash([8, 7]);
          c.lineWidth = 3;
          c.strokeStyle = "#fff";
          c.strokeRect(X(i + g.D) + 2, y0 + 3, (1 - g.D) * cw - 6, h * 0.2);
          c.setLineDash([]);
          if (!i) txt(c, "?", X(i + (1 + g.D) / 2), y0 + h * 0.15, Math.min(72, h * 0.13), "#fff");
        }
      }
      c.fillStyle = "#fff";
      c.fillRect(m, y0 - 2, w - 2 * m, 4);
      const e = v === null ? null : [g.V * g.D, -(v - g.V) * (1 - g.D)];
      if (e) {
        const yb = h * 0.87;
        const a = (h * 0.075) / (g.V * g.D);
        const pts = [[0, 0]];
        let q = 0;
        for (let i = 0; i < this.N; i++) {
          q += e[0];
          pts.push([i + g.D, q]);
          q += e[1];
          pts.push([i + 1, q]);
        }
        const Y = (val) => clamp(yb - val * a, h * 0.745, h * 0.965);
        const pos = o.still && !o.poster ? this.N : Math.min(this.N, ((t % 4.4) / 3.4) * this.N);
        c.beginPath();
        let last = pts[0];
        for (let i = 0; i < pts.length; i++) {
          const [u, val] = pts[i];
          if (u > pos) {
            const [u0, q0] = pts[i - 1];
            const r = (pos - u0) / (u - u0);
            last = [pos, q0 + r * (val - q0)];
            c.lineTo(X(pos), Y(last[1]));
            break;
          }
          if (i) c.lineTo(X(u), Y(val));
          else c.moveTo(X(u), Y(val));
          last = [u, val];
        }
        c.lineWidth = 6;
        c.lineJoin = "round";
        c.strokeStyle = "#fff";
        c.stroke();
        c.beginPath();
        c.arc(X(last[0]), Y(last[1]), 10, 0, TAU);
        c.fillStyle = "#fff";
        c.fill();
      }
    },
    drag(w, h, g, px, py) {
      const { y0, s } = this.geo(w, h, g);
      return +clamp(g.V + (py - y0) / s, 0, g.V + (h * 0.36) / s).toPrecision(3);
    },
  },
  eigen: {
    round: true,
    note: "Yellow goes in. White comes out.",
    draw(c, w, h, t, g, v, o) {
      const L = (g.a + g.d + Math.sqrt((g.a - g.d) ** 2 + 4 * g.b * g.c)) / 2;
      const k = o.k;
      const reach = Math.ceil(L) + 1;
      const R = Math.min(w, h) / 2 - 14;
      const u = R / reach;
      const eg = Math.atan2(L - g.a, g.b);
      const X = (x) => w / 2 + x * u;
      const Y = (y) => h / 2 - y * u;
      const map = (a) => [g.a * Math.cos(a) + g.b * Math.sin(a), g.c * Math.cos(a) + g.d * Math.sin(a)];
      for (let r = reach; r >= 1; r--) {
        c.beginPath();
        c.arc(w / 2, h / 2, r * u, 0, TAU);
        c.fillStyle = r % 2 ? k.bg2 : k.deep;
        c.fill();
      }
      c.beginPath();
      for (let i = 0; i <= 120; i++) {
        const [x, y] = map((i * TAU) / 120);
        if (i) c.lineTo(X(x), Y(y));
        else c.moveTo(X(x), Y(y));
      }
      c.closePath();
      c.fillStyle = `${k.pale}38`;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = k.pale;
      c.stroke();
      const wd = Math.max(6, R * 0.045);
      if (o.split || o.done) {
        const e = clamp(v, -reach - 0.6, reach + 0.6);
        arrow(c, X(0), Y(0), X(e * Math.cos(eg)), Y(e * Math.sin(eg)), wd * 1.25, "#fff");
        arrow(c, X(0), Y(0), X(Math.cos(eg)), Y(Math.sin(eg)), wd * 0.8, "#ffc93c");
        return;
      }
      const a = o.poster || o.phi === null || o.phi === undefined ? (o.still ? 0.15 : t * 0.45) : o.phi;
      const [x, y] = map(a);
      arrow(c, X(0), Y(0), X(x), Y(y), wd * 1.25, "#fff");
      arrow(c, X(0), Y(0), X(Math.cos(a)), Y(Math.sin(a)), wd * 0.9, "#ffc93c");
    },
  },
};

function fitCanvas(cv) {
  const d = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  const c = cv.getContext("2d");
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  return [c, w, h];
}

export function PractiseStage({ headerPills = null, onPickKind = null, runsPanel = null }) {
  const { forms } = useForms();
  const again = useAgain();
  const missed = again.map((id) => (forms || []).find((f) => f.id === id && f.practice)).filter(Boolean);
  const [activeKey, setActiveKey] = useState(null);
  const [qState, setQState] = useState(null);
  const [inputVal, setInputVal] = useState("");
  const [seenStep, setSeenStep] = useState(0);
  const posterRefs = useRef({});
  const qCanvasRef = useRef(null);
  const phiRef = useRef(null);
  const qStateRef = useRef(null);
  qStateRef.current = qState;

  const activeQ = activeKey ? QUESTIONS[activeKey] : null;
  const activeBg = activeQ ? THEMES[activeQ.area].bg : "#285fc5";
  const activeFg = activeQ ? THEMES[activeQ.area].fg : "#ffffff";

  useEffect(() => {
    const shell = document.querySelector(".product-shell");
    if (!shell) return undefined;
    shell.style.setProperty("--bc-topbar-bg", activeBg);
    shell.style.setProperty("--bc-topbar-on", activeFg);
    return () => {
      shell.style.removeProperty("--bc-topbar-bg");
      shell.style.removeProperty("--bc-topbar-on");
    };
  }, [activeBg, activeFg]);

  const openQ = useCallback((k) => {
    const q = QUESTIONS[k];
    if (!q) return;
    phiRef.current = null;
    setActiveKey(k);
    setInputVal("");
    setSeenStep(0);
    setQState({ k, g: q.gen(), val: null, status: "ask", say: "", step: 0 });
  }, []);

  // Animate the 4 poster canvases OR the single active question canvas
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;

    const frame = (now) => {
      const t = still ? 2.6 : (now - t0) / 1000;
      if (!activeKey && !runsPanel) {
        for (const k of ORDER) {
          const cv = posterRefs.current[k];
          if (!cv) continue;
          const [c, w, h] = fitCanvas(cv);
          if (w && h) {
            const q = QUESTIONS[k];
            PIC[k].draw(c, w, h, t + 1.2, POST[k], q.ans(POST[k]), { poster: true, still, k: THEMES[q.area] });
          }
        }
      } else if (activeKey && qCanvasRef.current && qStateRef.current) {
        const s = qStateRef.current;
        const q = QUESTIONS[s.k];
        const P = PIC[s.k];
        const T = THEMES[q.area];
        const [c, W, H] = fitCanvas(qCanvasRef.current);
        if (W && H) {
          const a = q.ans(s.g);
          const stepsLen = q.steps(s.g).length;
          const told = s.status === "ok" || s.step >= stepsLen;
          const u = (val) => fmtVal(+val.toPrecision(q.tol ? 5 : 3), q.unit) + (q.tail ? ` ${q.tail}` : "");
          const drawOne = (x, y, w, h, val, label, dark) => {
            c.save();
            c.beginPath();
            c.rect(x, y, w, h);
            c.clip();
            if (dark) {
              c.fillStyle = T.deep;
              c.fillRect(x, y, w, h);
            }
            txt(c, label, x + w / 2, y + 36, w < 300 ? 16 : 24, T.fg);
            c.translate(x, y + 50);
            const kTheme = dark ? { ...T, bg: T.deep, deep: s.k === "slip" ? "#1a4726" : s.k === "eigen" ? "#3d3270" : T.deep } : T;
            P.draw(c, w, h - 60, t, s.g, val, { split: true, still, phi: phiRef.current, k: kTheme });
            c.restore();
          };
          if (s.status === "wrong" && s.val !== null) {
            if (P.round) {
              const half = W / 2;
              drawOne(0, 0, half, H, s.val, `Yours ${u(s.val)}`, true);
              drawOne(half, 0, half, H, a, told ? `Right ${u(a)}` : "Right", false);
            } else {
              const half = H / 2;
              drawOne(0, 0, W, half, s.val, `Yours ${u(s.val)}`, true);
              drawOne(0, half, W, half, a, told ? `Right ${u(a)}` : "Right", false);
            }
          } else {
            const v = told ? a : s.val;
            c.save();
            c.translate(0, 28);
            P.draw(c, W, H - 72, t, s.g, v, { done: told, still, phi: phiRef.current, k: T });
            c.restore();
            if (P.note) txt(c, P.note, W / 2, H - 14, W < 420 ? 14.5 : 16, T.fg, "center", 500);
          }
        }
      }
      if (!still) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [activeKey, runsPanel, qState]);

  const practiceAreas = useMemo(() => {
    const list = (forms || []).filter((f) => f.practice);
    const byArea = new Map();
    for (const f of list) {
      const area = f.subject || f.area || "Circuits";
      if (!byArea.has(area)) byArea.set(area, []);
      byArea.get(area).push(f);
    }
    return [...byArea.entries()];
  }, [forms]);

  const [eqQuery, setEqQuery] = useState("");
  const [eqSubject, setEqSubject] = useState(null);

  const openKind = useCallback(
    (id) => {
      if (QUESTIONS[id]) openQ(id);
      else onPickKind?.(id);
    },
    [openQ, onPickKind],
  );

  if (activeKey && activeQ && qState) {
    const steps = activeQ.steps(qState.g);
    const told = qState.status === "ok" || qState.step >= steps.length;
    const unitLabel = `${activeQ.pre || ""}${activeQ.unit || activeQ.tail || ""}`;

    const handleSubmit = (e) => {
      e.preventDefault();
      const parsed = parseAns(inputVal, activeQ.unit, activeQ.pre);
      if (parsed.err) {
        setQState((prev) => ({ ...prev, say: parsed.err, status: "bad" }));
        return;
      }
      const a = activeQ.ans(qState.g);
      const tol = activeQ.tol || 0.02;
      if (near(parsed.v, a, tol)) {
        setQState((prev) => ({ ...prev, val: parsed.v, status: "ok", say: "" }));
        return;
      }
      let msg = `${Math.abs(parsed.v) > Math.abs(a) ? "Too big" : "Too small"}. ${activeQ.nudge}`;
      for (const [sv, hint] of activeQ.slips(qState.g)) {
        if (near(parsed.v, sv, Math.min(0.012, tol))) {
          msg = hint;
          break;
        }
      }
      setQState((prev) => ({ ...prev, val: parsed.v, status: "wrong", say: msg }));
    };

    const g = qState.g;
    const box = (
      <span className="bc-pr-box">
        <input
          value={inputVal}
          onChange={(e) => {
            const val = e.target.value;
            setInputVal(val);
            const p = parseAns(val, activeQ.unit, activeQ.pre);
            setQState((prev) => ({ ...prev, val: p.err ? null : p.v, status: "ask", say: "" }));
          }}
          placeholder="?"
          aria-label={`Your answer${unitLabel ? ` in ${unitLabel}` : ""}`}
          autoComplete="off"
          spellCheck={false}
        />
        <i>{unitLabel}</i>
      </span>
    );

    const handleCanvasPointer = (e) => {
      if (told) return;
      const r = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (activeKey === "eigen") {
        phiRef.current = Math.atan2(r.height / 2 - y, x - r.width / 2);
        return;
      }
      if (!PIC[activeKey].drag) return;
      const v = PIC[activeKey].drag(r.width, r.height - 72, qState.g, x, y - 28);
      const t = activeQ.pre ? num(v / 1e3) : num(v);
      setInputVal(t.replace("\u2212", "-"));
      setQState((prev) => ({ ...prev, val: v, status: "ask", say: "" }));
    };

    return (
      <div className="bc-pr">
        <section className={`bc-pr-q t-${activeQ.area}`}>
          <form className="bc-pr-say" onSubmit={handleSubmit} noValidate>
            <button type="button" className="bc-pr-back" onClick={() => setActiveKey(null)}>
              All pictures
            </button>
            <div className="bc-pr-line">
              {activeKey === "slip" ? (
                <>A <b>{g.P}-pole</b> motor on <b>{g.f}&nbsp;Hz</b> slips by <b>{g.s}%</b>. It turns at {box}</>
              ) : activeKey === "surge" ? (
                <>A <b>{g.V / 1e3}&nbsp;kV</b> surge runs from a <b>{g.a}&nbsp;Ω</b> {g.a > 200 ? "line" : "cable"} into a <b>{g.b}&nbsp;Ω</b> {g.b > 200 ? "line" : "cable"}. What goes on is {box}</>
              ) : activeKey === "boost_ccm" ? (
                <>A boost converter runs from <b>{g.V}&nbsp;V</b>. Its switch is on for <b>{Math.round(g.D * 100)}%</b> of the time. Out come {box}</>
              ) : (
                <>Multiply by <span className="bc-pr-mx"><span>{g.a}</span><span>{g.b}</span><span>{g.c}</span><span>{g.d}</span></span> and one arrow keeps its line, but grows the most. It grows by {box}</>
              )}
            </div>
            <p className="bc-pr-tip">{[activeQ.drag || activeQ.tip, activeQ.tol ? "" : "Within 2% is right."].filter(Boolean).join(" ")}</p>
            <div className="bc-pr-btns">
              {qState.status !== "ok" ? <button type="submit" className="bc-pr-btn main">Check</button> : null}
              {qState.step === 0 ? (
                <button
                  type="button"
                  className="bc-pr-btn"
                  onClick={() => {
                    setQState((prev) => ({ ...prev, step: 1 }));
                    setSeenStep(0);
                  }}
                >
                  Show a step
                </button>
              ) : null}
              <button
                type="button"
                className={`bc-pr-btn${qState.status === "ok" ? " main" : ""}`}
                onClick={() => openQ(activeKey)}
              >
                New numbers
              </button>
            </div>
            <div className="bc-pr-res" role="status">
              {qState.status === "ok" ? (
                <>
                  <p className="yes">
                    Yes, {fmtVal(+activeQ.ans(g).toPrecision(activeQ.tol ? 5 : 3), activeQ.unit)}
                    {activeQ.tail ? ` ${activeQ.tail}` : ""}.
                  </p>
                  <p>Take new numbers when you are ready.</p>
                </>
              ) : qState.status === "wrong" ? (
                <>
                  <p className="h">{qState.say}</p>
                  <p>{activeQ.mean(g, qState.val)}</p>
                </>
              ) : qState.status === "bad" ? (
                <p className="h">{qState.say}</p>
              ) : null}
            </div>
            {qState.step > 0 ? (
              <div className="bc-pr-step">
                <p>{steps[seenStep][0]}</p>
                <div className="f" dangerouslySetInnerHTML={{ __html: steps[seenStep][1] }} />
                <nav aria-label="Steps">
                  {seenStep > 0 ? (
                    <button type="button" onClick={() => setSeenStep((s) => s - 1)}>Back</button>
                  ) : null}
                  <span>Step {seenStep + 1} of {steps.length}</span>
                  {seenStep < steps.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSeenStep((s) => s + 1);
                        setQState((prev) => ({ ...prev, step: Math.max(prev.step, seenStep + 2) }));
                      }}
                    >
                      Next step
                    </button>
                  ) : null}
                </nav>
              </div>
            ) : null}
          </form>
          <div className={`bc-pr-pic${activeQ.drag || activeKey === "eigen" ? " grab" : ""}`}>
            <canvas
              ref={qCanvasRef}
              role="img"
              aria-label={activeQ.label}
              onPointerDown={(e) => {
                if (!activeQ.drag && activeKey !== "eigen") return;
                e.currentTarget.setPointerCapture(e.pointerId);
                handleCanvasPointer(e);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) handleCanvasPointer(e);
              }}
            />
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bc-pr">
      <section className="bc-pr-pick">
        <div className="bc-pr-head">
          <h1>Practise</h1>
          <p>Pick a picture. New numbers every time.</p>
          <div className="bc-pr-pills">
            {headerPills}
            {!runsPanel && onPickKind ? (
              <button type="button" className="bc-pr-pill" onClick={() => onPickKind("mix")}>Surprise me</button>
            ) : null}
          </div>
        </div>
        {runsPanel ? (
          runsPanel
        ) : (
          <div className="bc-pr-row">
            {ORDER.map((k) => {
              const q = QUESTIONS[k];
              return (
                <button
                  key={k}
                  type="button"
                  className={`bc-pr-card t-${q.area}`}
                  onClick={() => openQ(k)}
                >
                  <canvas ref={(el) => { posterRefs.current[k] = el; }} aria-hidden="true" />
                  <span>
                    <small>{q.label}</small>
                    {q.hook}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {!runsPanel && onPickKind && missed.length ? (
        <section className="sv-subject is-again" data-subject="control" aria-label="To try again">
          <h2>To try again</h2>
          <div>
            {missed.map((f) => <button key={f.id} type="button" onClick={() => onPickKind(f.id)}>{f.title}</button>)}
            <p>These went wrong last time. One leaves the list when you get a new question right first time. {missed.length > 1 ? <button type="button" className="rv-link" onClick={() => onPickKind("again")}>Mix them</button> : null}</p>
          </div>
        </section>
      ) : null}

      {!runsPanel && practiceAreas.length > 0 ? (
        <EveryQuestion
          areas={practiceAreas}
          query={eqQuery}
          setQuery={setEqQuery}
          subject={eqSubject}
          setSubject={setEqSubject}
          onOpen={openKind}
        />
      ) : null}
    </div>
  );
}

/* ---- Every question: control band + touching Big colour subject mosaic ---- */

const AREA_TONE = {
  Circuits: { bg: "#285fc5", fg: "#ffffff" },
  Electronics: { bg: "#17706f", fg: "#ffffff" },
  Signals: { bg: "#dc6d34", fg: "#141920", light: true },
  Control: { bg: "#b93832", fg: "#ffffff" },
  Machines: { bg: "#2f7340", fg: "#ffffff" },
  "Power systems": { bg: "#d39c1c", fg: "#141920", light: true },
  "Power electronics": { bg: "#8a5a3c", fg: "#ffffff" },
  Measurements: { bg: "#59697c", fg: "#ffffff" },
  Maths: { bg: "#6c5ba8", fg: "#ffffff" },
  Electromagnetics: { bg: "#a13c66", fg: "#ffffff" },
  Communication: { bg: "#a13c66", fg: "#ffffff" },
  "Machine learning": { bg: "#56671f", fg: "#ffffff" },
};
const AREA_ORDER = Object.keys(AREA_TONE);
const FALLBACK_TONES = [
  { bg: "#285fc5", fg: "#ffffff" },
  { bg: "#17706f", fg: "#ffffff" },
  { bg: "#6c5ba8", fg: "#ffffff" },
];
const toneFor = (area, i) => AREA_TONE[area] || FALLBACK_TONES[i % FALLBACK_TONES.length];
const toneVars = (t) => ({ "--bg": t.bg, "--fg": t.fg, "--dot": t.bg });
const pad2 = (n) => String(n).padStart(2, "0");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function EveryQuestion({ areas, query, setQuery, subject, setSubject, onOpen }) {
  const inputRef = useRef(null);
  
  const ordered = useMemo(() => {
    const rank = (a) => {
      const i = AREA_ORDER.indexOf(a);
      return i < 0 ? AREA_ORDER.length : i;
    };
    return [...areas].sort((x, y) => rank(x[0]) - rank(y[0]));
  }, [areas]);

  const total = useMemo(() => ordered.reduce((n, [, list]) => n + list.length, 0), [ordered]);
  const q = query.trim().toLowerCase();
  const words = q ? q.split(/\s+/) : [];

  // Text filter first (drives the pill counts), then the subject pill.
  const textMatched = useMemo(
    () =>
      ordered.map(([area, list], i) => [
        area,
        words.length
          ? list.filter((f) => {
              const hay = `${f.title} ${area} ${f.topic || ""} ${String(f.id).replace(/_/g, " ")}`.toLowerCase();
              return words.every((w) => hay.includes(w));
            })
          : list,
        i,
      ]),
    [ordered, q],
  );
  const textTotal = textMatched.reduce((n, [, list]) => n + list.length, 0);
  const shown = textMatched.filter(([area, list]) => list.length > 0 && (!subject || subject === area));
  const shownTotal = shown.reduce((n, [, list]) => n + list.length, 0);
  const pool = shown.flatMap(([area, list]) => list.map((f) => ({ ...f, area })));

  const pickRandom = () => {
    if (!pool.length) return;
    onOpen(pick(pool).id);
  };
  const reset = () => {
    setQuery("");
    setSubject(null);
    inputRef.current?.focus();
  };

  const n = shown.length;
  const spanClass = (idx) => {
    // Fill the last row so no bare seam shows: depends on column count per breakpoint.
    const cls = [];
    const r3 = n % 3;
    if (idx === n - 1 && r3 === 1) cls.push("s3-all");
    if (r3 === 2 && idx >= n - 2) cls.push("s3-half");
    if (n % 2 === 1 && idx === n - 1) cls.push("s2-all");
    return cls.join(" ");
  };

  return (
    <section className="bc-pr-all" aria-labelledby="bc-pr-every-title">
      <div className="bc-pr-band">
        <div className="bc-pr-band-top">
          <div className="bc-pr-band-title">
            <h2 id="bc-pr-every-title">Every question</h2>
            <p>
              {plural(total, "question type", "question types")} across {plural(ordered.length, "subject", "subjects")}
            </p>
          </div>
          <div className="bc-pr-band-tools">
            <div className={`bc-pr-filter${query ? " has-value" : ""}`}>
              <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                <circle cx="8.5" cy="8.5" r="5.5" />
                <path d="M12.8 12.8 17 17" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query) {
                    e.preventDefault();
                    setQuery("");
                  }
                }}
                placeholder="Filter questions (e.g. motor, rectifier, RLC)..."
                aria-label="Filter questions"
                autoComplete="off"
                spellCheck="false"
              />
              {query ? (
                <button type="button" className="bc-pr-filter-clear" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Clear filter">
                  ×
                </button>
              ) : null}
            </div>
            <button type="button" className="bc-pr-pick-random" onClick={pickRandom} disabled={!pool.length}>
              <span aria-hidden="true" className="bc-pr-dice">⚄</span>
              Pick one for me
            </button>
          </div>
        </div>
        <div className="bc-pr-subjects" role="group" aria-label="Filter by subject">
          <button
            type="button"
            className={`bc-pr-subj${!subject ? " is-on" : ""}`}
            aria-pressed={!subject}
            onClick={() => setSubject(null)}
          >
            All <b>{textTotal}</b>
          </button>
          {textMatched.map(([area, list, i]) => {
            const t = toneFor(area, i);
            const on = subject === area;
            return (
              <button
                key={area}
                type="button"
                className={`bc-pr-subj${on ? " is-on" : ""}${list.length ? "" : " is-empty"}`}
                style={toneVars(t)}
                aria-pressed={on}
                disabled={!list.length && !on}
                onClick={() => setSubject(on ? null : area)}
              >
                <i aria-hidden="true" />
                {area} <b>{list.length}</b>
              </button>
            );
          })}
        </div>
        <p className="bc-pr-sr" aria-live="polite">
          {q || subject ? `Showing ${plural(shownTotal, "question", "questions")}` : ""}
        </p>
      </div>

      {n ? (
        <div className="bc-pr-mosaic">
          {shown.map(([area, list, i], idx) => {
            const t = toneFor(area, i);
            return (
              <article
                key={area}
                className={`bc-pr-block${t.light ? " is-light" : ""} ${spanClass(idx)}`}
                style={toneVars(t)}
                aria-labelledby={`bc-pr-block-${i}`}
              >
                <header className="bc-pr-block-head">
                  <h3 id={`bc-pr-block-${i}`}>{area}</h3>
                  <span className="bc-pr-block-meta">
                    <span className="bc-pr-block-count" title={plural(list.length, "question", "questions")}>
                      {list.length}
                    </span>
                    <span className="bc-pr-block-num" aria-hidden="true">{pad2(i + 1)}</span>
                  </span>
                </header>
                <ul className="bc-pr-chips">
                  {list.map((f) => {
                    const live = Boolean(QUESTIONS[f.id]);
                    return (
                      <li key={f.id}>
                        <button
                          type="button"
                          className={`bc-pr-chip${live ? " is-live" : ""}`}
                          onClick={() => onOpen(f.id)}
                          aria-label={live ? `${f.title}, live animated problem` : undefined}
                        >
                          {live ? <i className="bc-pr-chip-live" aria-hidden="true">Live</i> : null}
                          <span>{f.title}</span>
                          <span className="bc-pr-chip-go" aria-hidden="true">↗</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bc-pr-empty">
          <p className="bc-pr-empty-big">Nothing matches{q ? ` “${query.trim()}”` : ""}{subject ? ` in ${subject}` : ""}.</p>
          <p>Try a shorter word, like “motor”, “filter” or “power”.</p>
          <button type="button" onClick={reset}>Reset filter</button>
        </div>
      )}
    </section>
  );
}
